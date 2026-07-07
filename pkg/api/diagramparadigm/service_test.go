package diagramparadigm

import (
	"context"
	"errors"
	"reflect"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

// ---------- 测试数据库初始化 ----------
// SQLite 内存数据库：用原始 SQL 建表，避免 gen_random_uuid() 函数不兼容。

func newTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	// 在 Create callback 前注入 UUID 生成（SQLite 无 gen_random_uuid）
	db.Callback().Create().Before("gorm:create").Register("diagramparadigm_generate_uuid", func(tx *gorm.DB) {
		if tx.Statement.ReflectValue.IsValid() && tx.Statement.ReflectValue.Kind() == reflect.Struct {
			idField := tx.Statement.ReflectValue.FieldByName("ID")
			if idField.IsValid() && idField.Type() == reflect.TypeOf(uuid.UUID{}) {
				if idField.Interface().(uuid.UUID) == uuid.Nil {
					idField.Set(reflect.ValueOf(uuid.New()))
				}
			}
		}
	})
	for _, stmt := range []string{
		`CREATE TABLE diagram_templates (
			id text primary key,
			slug text not null unique,
			name text not null,
			description text,
			engine text not null,
			owner_id text,
			visibility text not null default 'public',
			default_version_id text,
			published_version_id text,
			forked_from_id text,
			status text not null default 'active',
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE diagram_template_versions (
			id text primary key,
			template_id text not null,
			version_no integer not null,
			body_markdown text not null default '',
			schema_version integer not null default 0,
			paradigm_json text not null default '{}',
			sample_context text not null default '{}',
			status text not null default 'active',
			created_by text,
			created_at datetime,
			updated_at datetime,
			UNIQUE(template_id, version_no)
		)`,
		`CREATE TABLE diagram_sets (
			id text primary key,
			name text not null,
			engine text not null,
			source text not null default '',
			description text,
			thumbnail text,
			thumbnail_status text not null default 'pending',
			author text,
			source_kind text not null default 'user',
			summary text,
			slug text unique,
			status text not null default 'active',
			owner_id text,
			category_id text,
			latest_version_no integer not null default 1,
			published_version_id text,
			visibility text not null default 'private',
			forked_from_id text,
			bound_diagram_template_version_id text,
			bound_paradigm_body_snapshot text,
			bound_paradigm_snapshot_engine text,
			bound_paradigm_snapshot_version_no integer,
			ir text,
			created_at datetime,
			updated_at datetime
		)`,
		`CREATE TABLE skills (
			id text primary key,
			slug text not null unique,
			name text not null,
			description text,
			namespace text not null default 'code',
			category text not null default 'analysis',
			target_type text not null default 'codeset',
			execution_mode text not null default 'strategy',
			allowed_tools text not null default '[]',
			steps text not null default '[]',
			prompt text,
			config text not null default '{}',
			output_format text not null default 'markdown_report',
			diagram_set_id text,
			diagram_set_version_id text,
			model_provider text,
			model_name text,
			visibility text not null default 'public',
			owner_id text,
			forked_from_id text,
			project_id text,
			status text not null default 'active',
			icon text,
			color text,
			created_at datetime,
			updated_at datetime
		)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			t.Fatalf("create table: %v\nSQL: %s", err, stmt)
		}
	}
	return db
}

// ---------- fake LLM ----------

type fakeLLM struct {
	content   string
	err       error
	available bool
	requests  []generationruntime.CompletionRequest
}

func (f *fakeLLM) Name() string { return "fake-llm" }

func (f *fakeLLM) Available() bool { return f.available }

func (f *fakeLLM) Complete(_ context.Context, req generationruntime.CompletionRequest) (*generationruntime.CompletionResult, error) {
	f.requests = append(f.requests, req)
	if f.err != nil {
		return nil, f.err
	}
	return &generationruntime.CompletionResult{
		Provider: "fake-llm",
		Model:    req.Model,
		Content:  f.content,
	}, nil
}

// ---------- seed helpers ----------

func seedDiagramSet(t *testing.T, db *gorm.DB, engine, source string, ownerID uuid.UUID) models.DiagramSet {
	t.Helper()
	d := models.DiagramSet{
		ID:         uuid.New(),
		Name:       "测试图 " + engine,
		Engine:     engine,
		Source:     source,
		SourceKind: models.DiagramSourceUser,
		Status:     "active",
		OwnerID:    ownerID,
	}
	if err := db.Create(&d).Error; err != nil {
		t.Fatalf("seed diagram set: %v", err)
	}
	return d
}

func seedDiagramTemplate(t *testing.T, db *gorm.DB, engine string, ownerID uuid.UUID) (models.DiagramTemplate, models.DiagramTemplateVersion) {
	t.Helper()
	tmpl := models.DiagramTemplate{
		ID:         uuid.New(),
		Slug:       "test-paradigm-" + engine,
		Name:       "测试图范式 " + engine,
		Engine:     engine,
		OwnerID:    ownerID,
		Visibility: models.DiagramTemplateVisibilityPrivate,
		Status:     models.DiagramTemplateStatusActive,
	}
	if err := db.Create(&tmpl).Error; err != nil {
		t.Fatalf("seed template: %v", err)
	}
	ver := models.DiagramTemplateVersion{
		ID:            uuid.New(),
		TemplateID:    tmpl.ID,
		VersionNo:     1,
		BodyMarkdown:  "# 初始版本",
		SchemaVersion: 0,
		ParadigmJSON:  "{}",
		SampleContext: "{}",
		Status:        models.DiagramTemplateStatusActive,
		CreatedBy:     &ownerID,
	}
	if err := db.Create(&ver).Error; err != nil {
		t.Fatalf("seed version: %v", err)
	}
	if err := db.Model(&tmpl).Update("default_version_id", ver.ID).Error; err != nil {
		t.Fatalf("set default version: %v", err)
	}
	tmpl.DefaultVersionID = &ver.ID
	return tmpl, ver
}

// ---------- 测试：CRUD 生命周期 ----------

func TestParadigmCRUDLifecycle(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	otherUserID := uuid.New()
	svc := NewService(NewGormRepository(db))

	// 创建
	created, err := svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:         "Mermaid 流程图范式",
		Slug:         "mermaid-flowchart",
		Description:  "用于 mermaid 流程图的画法范式",
		Engine:       "mermaid",
		BodyMarkdown: "# Mermaid 流程图范式\n## 画到什么程度（本引擎能力下）\n聚焦核心流程",
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	if created.Template.Engine != "mermaid" {
		t.Fatalf("engine = %q, want mermaid", created.Template.Engine)
	}
	if created.Template.Visibility != models.DiagramTemplateVisibilityPrivate {
		t.Fatalf("visibility = %q, want private", created.Template.Visibility)
	}
	if len(created.Versions) != 1 {
		t.Fatalf("versions = %d, want 1", len(created.Versions))
	}
	v1ID := created.Versions[0].ID
	templateID := uuid.MustParse(created.Template.ID)

	// 其他用户不可见
	_, err = svc.GetParadigm(otherUserID, templateID)
	if !errors.Is(err, ErrDiagramTemplateNotFound) {
		t.Fatalf("other user GetParadigm err = %v, want ErrDiagramTemplateNotFound", err)
	}

	// owner 可见
	detail, err := svc.GetParadigm(userID, templateID)
	if err != nil {
		t.Fatalf("GetParadigm: %v", err)
	}
	if detail.Template.Engine != "mermaid" {
		t.Fatalf("detail engine = %q, want mermaid", detail.Template.Engine)
	}

	// 新增版本 v2
	withV2, err := svc.CreateParadigmVersion(userID, templateID, CreateParadigmVersionRequest{
		BodyMarkdown: "# 修订版",
	})
	if err != nil {
		t.Fatalf("CreateParadigmVersion: %v", err)
	}
	if len(withV2.Versions) != 2 {
		t.Fatalf("versions = %d, want 2", len(withV2.Versions))
	}
	v2ID := withV2.Versions[0].ID // DESC order
	if withV2.Template.DefaultVersionID != v1ID {
		t.Fatalf("default version changed unexpectedly, want v1 %s, got %s", v1ID, withV2.Template.DefaultVersionID)
	}

	// SetDefault → v2
	defaulted, err := svc.SetParadigmDefaultVersion(userID, templateID, uuid.MustParse(v2ID))
	if err != nil {
		t.Fatalf("SetParadigmDefaultVersion: %v", err)
	}
	if defaulted.Template.DefaultVersionID != v2ID {
		t.Fatalf("default version = %s, want v2 %s", defaulted.Template.DefaultVersionID, v2ID)
	}

	// Archive
	if err := svc.ArchiveParadigm(userID, templateID); err != nil {
		t.Fatalf("ArchiveParadigm: %v", err)
	}
	_, err = svc.GetParadigm(userID, templateID)
	if !errors.Is(err, ErrDiagramTemplateNotFound) {
		t.Fatalf("after archive GetParadigm err = %v, want ErrDiagramTemplateNotFound", err)
	}

	// 其他用户的私有范式对当前用户不可见（返回 NotFound，而非 Forbidden）
	// 私有范式仅 owner 可见，他人视角即 404 以防信息泄漏（同 doccreation paradigm 行为）
	tmpl2, _ := seedDiagramTemplate(t, db, "graphviz", otherUserID)
	err = svc.ArchiveParadigm(userID, tmpl2.ID)
	if !errors.Is(err, ErrDiagramTemplateNotFound) {
		t.Fatalf("archive other user paradigm err = %v, want ErrDiagramTemplateNotFound", err)
	}
}

// TestCreateParadigmRequiresEngine 验证 engine 必填。
func TestCreateParadigmRequiresEngine(t *testing.T) {
	db := newTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()

	_, err := svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:   "无引擎范式",
		Engine: "", // engine 缺失
	})
	if !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("err = %v, want ErrInvalidRequest", err)
	}
}

// ---------- 测试：蒸馏同引擎校验 ----------

func TestDistillRejectsCrossEngineSource(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	// 目标 engine = mermaid，源图 engine = graphviz → 应 400
	srcGraphviz := seedDiagramSet(t, db, "graphviz", "digraph G { A -> B }", userID)
	svc := NewService(NewGormRepository(db))

	_, err := svc.DistillParadigm(context.Background(), userID, DistillParadigmRequest{
		Engine:           "mermaid",
		SourceDiagramIDs: []string{srcGraphviz.ID.String()},
		Goal:             "跨引擎蒸馏应被拒绝",
	})
	if !errors.Is(err, ErrEngineMismatch) {
		t.Fatalf("err = %v, want ErrEngineMismatch", err)
	}
}

func TestDistillRejectsMixedEngineSource(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	srcMermaid := seedDiagramSet(t, db, "mermaid", "graph LR; A --> B", userID)
	srcGraphviz := seedDiagramSet(t, db, "graphviz", "digraph G { A -> B }", userID)
	svc := NewService(NewGormRepository(db))

	_, err := svc.DistillParadigm(context.Background(), userID, DistillParadigmRequest{
		Engine:           "mermaid",
		SourceDiagramIDs: []string{srcMermaid.ID.String(), srcGraphviz.ID.String()},
		Goal:             "混合引擎蒸馏应被拒绝",
	})
	if !errors.Is(err, ErrEngineMismatch) {
		t.Fatalf("err = %v, want ErrEngineMismatch", err)
	}
}

// TestDistillSameEngineCreatesNewTemplate 同引擎蒸馏应创建新范式。
func TestDistillSameEngineCreatesNewTemplate(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	src1 := seedDiagramSet(t, db, "mermaid", "graph LR\n  A --> B\n  B --> C", userID)
	src2 := seedDiagramSet(t, db, "mermaid", "flowchart TD\n  A[开始] --> B[处理]", userID)

	candidateMarkdown := "# Mermaid 流程图范式\n## 画到什么程度（本引擎能力下）\n聚焦核心流程节点"
	provider := &fakeLLM{content: candidateMarkdown, available: true}
	svc := NewService(NewGormRepository(db)).WithLLM(provider, "deepseek-test")

	result, err := svc.DistillParadigm(context.Background(), userID, DistillParadigmRequest{
		Engine:           "mermaid",
		SourceDiagramIDs: []string{src1.ID.String(), src2.ID.String()},
		Goal:             "提炼 mermaid 流程图范式",
		Name:             "Mermaid 流程图范式",
	})
	if err != nil {
		t.Fatalf("DistillParadigm: %v", err)
	}
	if !result.CreatedTemplate {
		t.Fatalf("CreatedTemplate = false, want true")
	}
	if result.Template.Engine != "mermaid" {
		t.Fatalf("template engine = %q, want mermaid", result.Template.Engine)
	}
	if result.Template.Visibility != models.DiagramTemplateVisibilityPrivate {
		t.Fatalf("visibility = %q, want private", result.Template.Visibility)
	}
	if result.Template.OwnerID != userID {
		t.Fatalf("unexpected owner: %v", result.Template.OwnerID)
	}
	if result.Template.DefaultVersionID == nil || *result.Template.DefaultVersionID != result.Version.ID {
		t.Fatalf("default_version_id = %v, want %s", result.Template.DefaultVersionID, result.Version.ID)
	}
	if result.Version.VersionNo != 1 {
		t.Fatalf("version_no = %d, want 1", result.Version.VersionNo)
	}
	if result.Version.BodyMarkdown != candidateMarkdown {
		t.Fatalf("body_markdown = %q, want %q", result.Version.BodyMarkdown, candidateMarkdown)
	}
	if result.CandidateMarkdown != candidateMarkdown {
		t.Fatalf("candidate_markdown mismatch")
	}

	// 源图绑定不变（无 bound_diagram_template_version_id 字段在 DiagramSet）
	var refreshed models.DiagramSet
	if err := db.First(&refreshed, "id = ?", src1.ID).Error; err != nil {
		t.Fatalf("fetch src1: %v", err)
	}

	// LLM 被调用一次，user prompt 包含图源码
	if len(provider.requests) != 1 {
		t.Fatalf("llm calls = %d, want 1", len(provider.requests))
	}
	if !containsAll(provider.requests[0].UserPrompt, "mermaid", "graph LR", "flowchart TD") {
		t.Fatalf("user prompt missing source content:\n%s", provider.requests[0].UserPrompt)
	}
}

// TestDistillAddsVersionToExistingTemplate 同引擎蒸馏到已有范式应追加版本。
func TestDistillAddsVersionToExistingTemplate(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	src := seedDiagramSet(t, db, "mermaid", "graph LR; A --> B", userID)
	tmpl, v1 := seedDiagramTemplate(t, db, "mermaid", userID)

	provider := &fakeLLM{content: "# Mermaid v2\n## 画到什么程度（本引擎能力下）\n更新版", available: true}
	svc := NewService(NewGormRepository(db)).WithLLM(provider, "deepseek-test")
	tid := tmpl.ID.String()

	result, err := svc.DistillParadigm(context.Background(), userID, DistillParadigmRequest{
		Engine:           "mermaid",
		SourceDiagramIDs: []string{src.ID.String()},
		TargetTemplateID: &tid,
		Goal:             "升级版本",
	})
	if err != nil {
		t.Fatalf("DistillParadigm: %v", err)
	}
	if result.CreatedTemplate {
		t.Fatalf("CreatedTemplate = true, want false")
	}
	if result.Version.VersionNo != v1.VersionNo+1 {
		t.Fatalf("version_no = %d, want %d", result.Version.VersionNo, v1.VersionNo+1)
	}

	// default_version_id 不应变（不自动切到新版本）
	var refreshedTmpl models.DiagramTemplate
	if err := db.First(&refreshedTmpl, "id = ?", tmpl.ID).Error; err != nil {
		t.Fatalf("fetch template: %v", err)
	}
	if refreshedTmpl.DefaultVersionID == nil || *refreshedTmpl.DefaultVersionID != v1.ID {
		t.Fatalf("default_version_id changed unexpectedly, want old v1 %s", v1.ID)
	}
}

// TestDistillWithoutLLMUsesStub 无 LLM 时应产出 stub（不应报错）。
func TestDistillWithoutLLMUsesStub(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	src := seedDiagramSet(t, db, "d2", "x -> y", userID)
	svc := NewService(NewGormRepository(db)) // 不注入 LLM

	result, err := svc.DistillParadigm(context.Background(), userID, DistillParadigmRequest{
		Engine:           "d2",
		SourceDiagramIDs: []string{src.ID.String()},
		Goal:             "stub 测试",
	})
	if err != nil {
		t.Fatalf("DistillParadigm without LLM: %v", err)
	}
	if result.Version.BodyMarkdown == "" {
		t.Fatal("stub markdown is empty")
	}
}

// TestDistillRequiresEngine 验证 engine 必填。
func TestDistillRequiresEngine(t *testing.T) {
	db := newTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()

	_, err := svc.DistillParadigm(context.Background(), userID, DistillParadigmRequest{
		Engine:           "", // 缺失
		SourceDiagramIDs: []string{uuid.New().String()},
	})
	if !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("err = %v, want ErrInvalidRequest", err)
	}
}

// ---------- 测试：ListParadigms engine 过滤 ----------

// TestListParadigmsEngineFilter 验证 ?engine= 过滤只返回指定引擎的图范式。
func TestListParadigmsEngineFilter(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	// seed: mermaid（私有）
	_, err := svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:   "Mermaid 流程图范式",
		Engine: "mermaid",
	})
	if err != nil {
		t.Fatalf("create mermaid paradigm: %v", err)
	}
	// seed: graphviz（私有）
	_, err = svc.CreateParadigm(userID, CreateParadigmRequest{
		Name:   "Graphviz 依赖图范式",
		Engine: "graphviz",
	})
	if err != nil {
		t.Fatalf("create graphviz paradigm: %v", err)
	}
	// seed: system 可见的 d2
	d2Template := models.DiagramTemplate{
		ID:         uuid.New(),
		Slug:       "system-d2-paradigm",
		Name:       "D2 架构图范式（系统）",
		Engine:     "d2",
		OwnerID:    uuid.New(),
		Visibility: models.DiagramTemplateVisibilityPublic,
		Status:     models.DiagramTemplateStatusActive,
	}
	if err := db.Create(&d2Template).Error; err != nil {
		t.Fatalf("seed d2 system template: %v", err)
	}
	d2Version := models.DiagramTemplateVersion{
		ID:            uuid.New(),
		TemplateID:    d2Template.ID,
		VersionNo:     1,
		BodyMarkdown:  "# D2 public",
		SchemaVersion: 0,
		ParadigmJSON:  "{}",
		SampleContext: "{}",
		Status:        models.DiagramTemplateStatusActive,
	}
	if err := db.Create(&d2Version).Error; err != nil {
		t.Fatalf("seed d2 system version: %v", err)
	}
	if err := db.Model(&d2Template).Updates(map[string]any{
		"default_version_id":   d2Version.ID,
		"published_version_id": d2Version.ID,
	}).Error; err != nil {
		t.Fatalf("publish d2 system template: %v", err)
	}

	// 无过滤：应回 3 个（mermaid + graphviz + d2）
	all, total, err := svc.ListParadigms(userID, "", "")
	if err != nil {
		t.Fatalf("ListParadigms (no filter): %v", err)
	}
	if total != 3 {
		t.Fatalf("no filter total = %d, want 3", total)
	}
	_ = all

	// ?engine=mermaid：只回 mermaid 的 1 个
	mermaid, total2, err := svc.ListParadigms(userID, "mermaid", "")
	if err != nil {
		t.Fatalf("ListParadigms engine=mermaid: %v", err)
	}
	if total2 != 1 {
		t.Fatalf("engine=mermaid total = %d, want 1", total2)
	}
	if mermaid[0].Engine != "mermaid" {
		t.Fatalf("engine = %q, want mermaid", mermaid[0].Engine)
	}

	// ?engine=d2：system 可见，回 1
	d2, total3, err := svc.ListParadigms(userID, "d2", "")
	if err != nil {
		t.Fatalf("ListParadigms engine=d2: %v", err)
	}
	if total3 != 1 {
		t.Fatalf("engine=d2 total = %d, want 1", total3)
	}
	if d2[0].Engine != "d2" {
		t.Fatalf("d2 engine = %q, want d2", d2[0].Engine)
	}

	// ?engine=drawio：无记录，回 0
	none, total4, err := svc.ListParadigms(userID, "drawio", "")
	if err != nil {
		t.Fatalf("ListParadigms engine=drawio: %v", err)
	}
	if total4 != 0 {
		t.Fatalf("engine=drawio total = %d, want 0", total4)
	}
	_ = none
}

// ---------- 测试：Fork 图范式 ----------

// seedPublicTemplate 在 db 中创建一个 public 图范式（含 v1 版本）。
func seedPublicTemplate(t *testing.T, db *gorm.DB, engine string) (models.DiagramTemplate, models.DiagramTemplateVersion) {
	t.Helper()
	ownerID := uuid.New()
	tmpl := models.DiagramTemplate{
		ID:         uuid.New(),
		Slug:       "public-paradigm-" + engine + "-" + uuid.New().String()[:6],
		Name:       "Public Paradigm " + engine,
		Engine:     engine,
		OwnerID:    ownerID,
		Visibility: models.DiagramTemplateVisibilityPublic,
		Status:     models.DiagramTemplateStatusActive,
	}
	if err := db.Create(&tmpl).Error; err != nil {
		t.Fatalf("seed public template: %v", err)
	}
	ver := models.DiagramTemplateVersion{
		ID:            uuid.New(),
		TemplateID:    tmpl.ID,
		VersionNo:     1,
		BodyMarkdown:  "# " + engine + " 公共范式正文",
		SchemaVersion: 0,
		ParadigmJSON:  "{}",
		SampleContext: "{}",
		Status:        models.DiagramTemplateStatusActive,
		CreatedBy:     &ownerID,
	}
	if err := db.Create(&ver).Error; err != nil {
		t.Fatalf("seed public version: %v", err)
	}
	if err := db.Model(&tmpl).Update("default_version_id", ver.ID).Error; err != nil {
		t.Fatalf("set default version: %v", err)
	}
	tmpl.DefaultVersionID = &ver.ID
	if err := db.Model(&tmpl).Update("published_version_id", ver.ID).Error; err != nil {
		t.Fatalf("set published version: %v", err)
	}
	tmpl.PublishedVersionID = &ver.ID
	return tmpl, ver
}

// TestForkPublicParadigmSucceeds 验证 fork public 图范式：新建 owned+private+v1+血缘记录。
func TestForkPublicParadigmSucceeds(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	src, srcVer := seedPublicTemplate(t, db, "mermaid")

	detail, err := svc.ForkParadigm(userID, src.ID)
	if err != nil {
		t.Fatalf("ForkParadigm: %v", err)
	}

	// 新范式是 private + owned
	if detail.Template.Visibility != models.DiagramTemplateVisibilityPrivate {
		t.Fatalf("visibility = %q, want private", detail.Template.Visibility)
	}
	if detail.Template.OwnerID != userID.String() {
		t.Fatalf("owner_id = %q, want %s", detail.Template.OwnerID, userID)
	}

	// engine 与源相同
	if detail.Template.Engine != src.Engine {
		t.Fatalf("engine = %q, want %q", detail.Template.Engine, src.Engine)
	}

	// 只有 v1
	if len(detail.Versions) != 1 || detail.Versions[0].VersionNo != 1 {
		t.Fatalf("versions = %+v, want [v1]", detail.Versions)
	}

	// v1 body 拷贝自源默认版本
	if detail.Versions[0].BodyMarkdown != srcVer.BodyMarkdown {
		t.Fatalf("body = %q, want %q", detail.Versions[0].BodyMarkdown, srcVer.BodyMarkdown)
	}

	// 验证 DB 中的 ForkedFromID
	var stored models.DiagramTemplate
	if err := db.First(&stored, "id = ?", uuid.MustParse(detail.Template.ID)).Error; err != nil {
		t.Fatalf("reload template: %v", err)
	}
	if stored.ForkedFromID == nil || *stored.ForkedFromID != src.ID {
		t.Fatalf("forked_from_id = %v, want %s", stored.ForkedFromID, src.ID)
	}
}

func TestPublishThenDraftEditDoesNotChangePublicDiagramParadigm(t *testing.T) {
	db := newTestDB(t)
	ownerID := uuid.New()
	consumerID := uuid.New()
	svc := NewService(NewGormRepository(db))

	created, err := svc.CreateParadigm(ownerID, CreateParadigmRequest{
		Name:         "Stable Mermaid",
		Engine:       "mermaid",
		BodyMarkdown: "# published frame",
	})
	if err != nil {
		t.Fatalf("CreateParadigm: %v", err)
	}
	templateID := uuid.MustParse(created.Template.ID)
	published, err := svc.PublishParadigm(ownerID, templateID)
	if err != nil {
		t.Fatalf("PublishParadigm: %v", err)
	}
	publishedVersionID := published.Template.PublishedVersionID
	if publishedVersionID == "" {
		t.Fatal("published_version_id is empty after publish")
	}

	if _, err := svc.CreateParadigmVersion(ownerID, templateID, CreateParadigmVersionRequest{
		BodyMarkdown: "# draft frame",
		SetDefault:   true,
	}); err != nil {
		t.Fatalf("CreateParadigmVersion draft: %v", err)
	}

	ownerDetail, err := svc.GetParadigm(ownerID, templateID)
	if err != nil {
		t.Fatalf("owner GetParadigm: %v", err)
	}
	if len(ownerDetail.Versions) != 2 || ownerDetail.Template.DefaultVersionID == publishedVersionID {
		t.Fatalf("owner detail did not expose editable draft state: %+v", ownerDetail)
	}

	publicDetail, err := svc.GetParadigm(consumerID, templateID)
	if err != nil {
		t.Fatalf("consumer GetParadigm: %v", err)
	}
	if len(publicDetail.Versions) != 1 || publicDetail.Versions[0].ID != publishedVersionID {
		t.Fatalf("consumer versions = %+v, want only published %s", publicDetail.Versions, publishedVersionID)
	}
	if publicDetail.Versions[0].BodyMarkdown != "# published frame" {
		t.Fatalf("consumer body = %q, want published frame", publicDetail.Versions[0].BodyMarkdown)
	}

	forked, err := svc.ForkParadigm(consumerID, templateID)
	if err != nil {
		t.Fatalf("ForkParadigm: %v", err)
	}
	if forked.Versions[0].BodyMarkdown != "# published frame" {
		t.Fatalf("forked body = %q, want published frame", forked.Versions[0].BodyMarkdown)
	}
}

func TestPublishDiagramParadigmWithoutVersionFails(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))
	tmpl := models.DiagramTemplate{
		ID:         uuid.New(),
		Slug:       "empty-" + uuid.NewString()[:6],
		Name:       "Empty",
		Engine:     "mermaid",
		OwnerID:    userID,
		Visibility: models.DiagramTemplateVisibilityPrivate,
		Status:     models.DiagramTemplateStatusActive,
	}
	if err := db.Create(&tmpl).Error; err != nil {
		t.Fatalf("seed empty template: %v", err)
	}

	_, err := svc.PublishParadigm(userID, tmpl.ID)
	if !errors.Is(err, ErrPublishedVersionMissing) {
		t.Fatalf("PublishParadigm err = %v, want ErrPublishedVersionMissing", err)
	}
}

// TestForkPrivateParadigmReturns404 验证 fork 私有图范式→404（防信息泄漏）。
func TestForkPrivateParadigmReturns404(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	ownerID := uuid.New()
	svc := NewService(NewGormRepository(db))

	// 创建另一用户的私有图范式
	privateTmpl, _ := seedDiagramTemplate(t, db, "mermaid", ownerID)

	_, err := svc.ForkParadigm(userID, privateTmpl.ID)
	if !errors.Is(err, ErrDiagramTemplateNotFound) {
		t.Fatalf("err = %v, want ErrDiagramTemplateNotFound (404 to prevent info leak)", err)
	}
}

// TestForkIdempotent 验证同一用户对同一源只能 fork 一次。
func TestForkIdempotent(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	src, _ := seedPublicTemplate(t, db, "graphviz")

	// 第一次 fork 成功
	forked, err := svc.ForkParadigm(userID, src.ID)
	if err != nil {
		t.Fatalf("first fork: %v", err)
	}

	// 第二次应返回 ErrForkAlreadyExists
	_, err = svc.ForkParadigm(userID, src.ID)
	if !errors.Is(err, ErrForkAlreadyExists) {
		t.Fatalf("second fork err = %v, want ErrForkAlreadyExists", err)
	}
	if !strings.Contains(err.Error(), forked.Template.ID) {
		t.Fatalf("second fork err = %v, want existing fork id %s", err, forked.Template.ID)
	}
}

// TestForkSystemParadigm 验证 system 图范式也可 fork。
func TestForkSystemParadigm(t *testing.T) {
	db := newTestDB(t)
	userID := uuid.New()
	svc := NewService(NewGormRepository(db))

	systemTmpl := models.DiagramTemplate{
		ID:         uuid.New(),
		Slug:       "system-d2-archi-" + uuid.New().String()[:6],
		Name:       "D2 架构图范式（系统）",
		Engine:     "d2",
		OwnerID:    uuid.New(),
		Visibility: models.DiagramTemplateVisibilityPublic,
		Status:     models.DiagramTemplateStatusActive,
	}
	if err := db.Create(&systemTmpl).Error; err != nil {
		t.Fatalf("seed system template: %v", err)
	}
	systemVer := models.DiagramTemplateVersion{
		ID:            uuid.New(),
		TemplateID:    systemTmpl.ID,
		VersionNo:     1,
		BodyMarkdown:  "# D2 system published",
		SchemaVersion: 0,
		ParadigmJSON:  "{}",
		SampleContext: "{}",
		Status:        models.DiagramTemplateStatusActive,
	}
	if err := db.Create(&systemVer).Error; err != nil {
		t.Fatalf("seed system version: %v", err)
	}
	if err := db.Model(&systemTmpl).Updates(map[string]any{
		"default_version_id":   systemVer.ID,
		"published_version_id": systemVer.ID,
	}).Error; err != nil {
		t.Fatalf("publish system template: %v", err)
	}

	detail, err := svc.ForkParadigm(userID, systemTmpl.ID)
	if err != nil {
		t.Fatalf("fork system paradigm: %v", err)
	}
	if detail.Template.Visibility != models.DiagramTemplateVisibilityPrivate {
		t.Fatalf("visibility = %q, want private", detail.Template.Visibility)
	}
	if detail.Template.Engine != "d2" {
		t.Fatalf("engine = %q, want d2", detail.Template.Engine)
	}
}

// ---------- 辅助 ----------

func containsAll(s string, subs ...string) bool {
	for _, sub := range subs {
		found := false
		for i := 0; i+len(sub) <= len(s); i++ {
			if s[i:i+len(sub)] == sub {
				found = true
				break
			}
		}
		if !found {
			return false
		}
	}
	return true
}
