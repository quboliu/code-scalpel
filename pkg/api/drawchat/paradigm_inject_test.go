package drawchat

// paradigm_inject_test.go 验证 drawchat 图范式注入逻辑：
//   - 同引擎 paradigm_version_id → 注入 BodyMarkdown
//   - 引擎不一致 → 不注入
//   - 无图范式（paradigmService=nil / 空 ID）→ 行为不变（不回归）
//
// task 202606012100-phase-c-aggregation（Slice 3）

import (
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
	"reflect"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramparadigm"
)

// ---------- 测试数据库（含图范式表） ----------

func newParadigmTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	// UUID 生成回调（SQLite 无 gen_random_uuid）
	db.Callback().Create().Before("gorm:create").Register("drawchat_generate_uuid", func(tx *gorm.DB) {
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

// seedParadigmWithVersion 创建一个图范式 + 版本并返回版本 ID。
func seedParadigmWithVersion(t *testing.T, db *gorm.DB, engine, body string, ownerID uuid.UUID) uuid.UUID {
	t.Helper()
	tmpl := models.DiagramTemplate{
		ID:         uuid.New(),
		Slug:       "test-" + engine + "-" + uuid.New().String()[:8],
		Name:       "测试范式 " + engine,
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
		BodyMarkdown:  body,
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
	return ver.ID
}

// ---------- 测试 ----------
//
// 旧 bespoke 单发路（provider.Complete）已退役（ADR 0016 Step 5），图范式注入逻辑
// 现由 buildDrawSystemPrompt 组装、runUnified 消费。这些测试直接断言 buildDrawSystemPrompt
// 的输出（纯函数，无需 fake provider / 跑整条 Run）。

// TestDrawchat_ParadigmInjected_SameEngine 同引擎 paradigm_version_id → systemPrompt 含范式内容。
func TestDrawchat_ParadigmInjected_SameEngine(t *testing.T) {
	db := newParadigmTestDB(t)
	userID := uuid.New()
	body := "# Mermaid 范式\n## ① 画到什么程度\n核心流程\n## ④ 能力边界\n不支持 3D"
	versionID := seedParadigmWithVersion(t, db, "mermaid", body, userID)

	ps := diagramparadigm.NewService(diagramparadigm.NewGormRepository(db))
	svc := NewService(nil).WithParadigmService(ps)

	sp := svc.buildDrawSystemPrompt(userID, Request{
		Engine:            "mermaid",
		Message:           "画一个流程图",
		ParadigmVersionID: versionID.String(),
	})
	if !strings.Contains(sp, "按以下图范式作画") {
		t.Errorf("systemPrompt should contain paradigm injection header, got:\n%s", sp)
	}
	if !strings.Contains(sp, "核心流程") {
		t.Errorf("systemPrompt should contain paradigm body content, got:\n%s", sp)
	}
	if !strings.Contains(sp, "防漂移约束") {
		t.Errorf("systemPrompt should contain anti-drift constraint, got:\n%s", sp)
	}
}

// TestDrawchat_ParadigmNotInjected_CrossEngine 跨引擎 → systemPrompt 不含范式（防漂移）。
func TestDrawchat_ParadigmNotInjected_CrossEngine(t *testing.T) {
	db := newParadigmTestDB(t)
	userID := uuid.New()
	// 创建 graphviz 范式
	versionID := seedParadigmWithVersion(t, db, "graphviz", "# Graphviz 范式内容", userID)

	ps := diagramparadigm.NewService(diagramparadigm.NewGormRepository(db))
	svc := NewService(nil).WithParadigmService(ps)

	sp := svc.buildDrawSystemPrompt(userID, Request{
		Engine:            "mermaid", // 引擎不一致
		Message:           "画一个流程图",
		ParadigmVersionID: versionID.String(),
	})
	if strings.Contains(sp, "按以下图范式作画") {
		t.Errorf("cross-engine: systemPrompt should NOT contain paradigm injection, got:\n%s", sp)
	}
}

// TestDrawchat_NoParadigm_NoChange 无图范式（nil paradigmService）时行为不变。
func TestDrawchat_NoParadigm_NoChange(t *testing.T) {
	// 不注入 paradigmService
	svc := NewService(nil)

	sp := svc.buildDrawSystemPrompt(uuid.New(), Request{
		Engine:  "mermaid",
		Message: "画一个流程图",
	})
	if strings.Contains(sp, "按以下图范式作画") {
		t.Errorf("no paradigm service: systemPrompt should NOT contain paradigm injection, got:\n%s", sp)
	}
}
