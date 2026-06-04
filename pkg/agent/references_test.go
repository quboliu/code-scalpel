package agent

import (
	"database/sql"
	"encoding/json"
	"regexp"
	"strings"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// newMockedRefDB 创建 sqlmock + gorm.DB（postgres 方言），仅供 reference resolver 单测。
// 镜像 drawchat/engine_skill_test.go 的 newMockedDB。
func newMockedRefDB(t *testing.T) (*gorm.DB, sqlmock.Sqlmock, *sql.DB) {
	t.Helper()
	sqlDB, mock, err := sqlmock.New(sqlmock.QueryMatcherOption(sqlmock.QueryMatcherRegexp))
	if err != nil {
		t.Fatalf("sqlmock.New: %v", err)
	}
	gormDB, err := gorm.Open(postgres.New(postgres.Config{Conn: sqlDB}), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("gorm.Open: %v", err)
	}
	return gormDB, mock, sqlDB
}

// TestRefClipByBudget 覆盖按 rune 截断的预算逻辑。
func TestRefClipByBudget(t *testing.T) {
	cases := []struct {
		name        string
		in          string
		perItem     int
		remaining   int
		wantLen     int
		wantClipped bool
	}{
		{"未超限", "hello", 10, 100, 5, false},
		{"超单条上限", "hello world", 5, 100, 5, true},
		{"剩余额度更小", "hello world", 100, 3, 3, true},
		{"剩余为0按单条上限", "hello", 3, 0, 3, true},
		{"中文按rune截断", "你好世界你好", 3, 100, 3, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, clipped := refClipByBudget(tc.in, tc.perItem, tc.remaining)
			if clipped != tc.wantClipped {
				t.Errorf("clipped=%v, want %v", clipped, tc.wantClipped)
			}
			if l := len([]rune(got)); l != tc.wantLen {
				t.Errorf("rune len=%d, want %d (got=%q)", l, tc.wantLen, got)
			}
		})
	}
}

// TestResolveReferenceContext_NilOrEmpty 验证 nil DB / 空引用返回空串（不 panic）。
func TestResolveReferenceContext_NilOrEmpty(t *testing.T) {
	if got := resolveReferenceContext(nil, uuid.New(), []Reference{{Kind: refKindCodeset, ID: uuid.New().String()}}); got != "" {
		t.Errorf("nil DB 应返回空串，got %q", got)
	}
	db, _, sqlDB := newMockedRefDB(t)
	defer sqlDB.Close()
	if got := resolveReferenceContext(db, uuid.New(), nil); got != "" {
		t.Errorf("空引用应返回空串，got %q", got)
	}
}

// TestResolveReferenceContext_CodesetHandle 验证 codeset 走句柄分支：owner 校验通过后
// 只注 project_id 句柄，绝不 inline。
func TestResolveReferenceContext_CodesetHandle(t *testing.T) {
	db, mock, sqlDB := newMockedRefDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	projectID := uuid.New()

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows([]string{"id", "name", "owner_id"}).
			AddRow(projectID.String(), "我的仓库", userID.String()))

	got := resolveReferenceContext(db, userID,
		[]Reference{{Kind: refKindCodeset, ID: projectID.String(), Label: "我的仓库"}})

	if !strings.Contains(got, "project_id="+projectID.String()) {
		t.Errorf("codeset 应注 project_id 句柄，got %q", got)
	}
	if !strings.Contains(got, "未 inline") {
		t.Errorf("codeset 应标注未 inline，got %q", got)
	}
}

// TestResolveReferenceContext_OwnerDrop 验证非自有引用被丢弃（DB 查无 → error → 跳过），
// 返回空串（Fork-first 严校）。
func TestResolveReferenceContext_OwnerDrop(t *testing.T) {
	db, mock, sqlDB := newMockedRefDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	otherDiagram := uuid.New()

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows([]string{"id", "name", "source", "owner_id", "source_kind"}))

	got := resolveReferenceContext(db, userID,
		[]Reference{{Kind: refKindDiagramSet, ID: otherDiagram.String()}})
	if got != "" {
		t.Errorf("非自有引用应被丢弃返回空串，got %q", got)
	}
}

// TestResolveReferenceContext_DiagramSetInline 验证 diagram_set owner 校验通过后 inline 图源码。
func TestResolveReferenceContext_DiagramSetInline(t *testing.T) {
	db, mock, sqlDB := newMockedRefDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	diagramID := uuid.New()
	source := "graph TD; A-->B;"

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows([]string{"id", "name", "source", "owner_id", "source_kind"}).
			AddRow(diagramID.String(), "流程图", source, userID.String(), string(models.DiagramSourceUser)))

	got := resolveReferenceContext(db, userID,
		[]Reference{{Kind: refKindDiagramSet, ID: diagramID.String()}})
	if !strings.Contains(got, source) {
		t.Errorf("diagram_set 应 inline 图源码，got %q", got)
	}
	if !strings.Contains(got, "流程图") {
		t.Errorf("应含图集名称，got %q", got)
	}
}

// TestResolveReferenceContext_BuiltinDiagramSetInline 验证平台 builtin 图集可被 Cody @ 后
// 水合；这与前端候选的 source_kind=builtin 放开保持一致。
func TestResolveReferenceContext_BuiltinDiagramSetInline(t *testing.T) {
	db, mock, sqlDB := newMockedRefDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	diagramID := uuid.New()
	source := "flowchart LR\nBuiltin-->Visible"

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows([]string{"id", "name", "source", "owner_id", "source_kind"}).
			AddRow(diagramID.String(), "平台内置图", source, nil, string(models.DiagramSourceBuiltin)))

	got := resolveReferenceContext(db, userID,
		[]Reference{{Kind: refKindDiagramSet, ID: diagramID.String()}})
	if !strings.Contains(got, source) {
		t.Errorf("builtin diagram_set 应 inline 图源码，got %q", got)
	}
	if !strings.Contains(got, "平台内置图") {
		t.Errorf("应含 builtin 图集名称，got %q", got)
	}
}

// TestResolveReferenceContext_WritingParadigmVersionInline 验证前端传入的
// document_template_versions.id 可水合为写作范式正文。
func TestResolveReferenceContext_WritingParadigmVersionInline(t *testing.T) {
	db, mock, sqlDB := newMockedRefDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	versionID := uuid.New()
	body := "## 结构\n先列证据，再给结论。"

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows([]string{"name", "body_markdown", "version_no"}).
			AddRow("实证写作范式", body, 3))

	got := resolveReferenceContext(db, userID,
		[]Reference{{Kind: refKindWritingParadigm, ID: versionID.String()}})
	if !strings.Contains(got, body) {
		t.Errorf("writing_paradigm version 应 inline body_markdown，got %q", got)
	}
	if !strings.Contains(got, "实证写作范式 v3") {
		t.Errorf("应含范式版本标题，got %q", got)
	}
}

// TestResolveReferenceContext_SpaceMarkdownFileInline 验证 Space markdown file
// 可作为 Cody @file 引用水合当前版本正文。
func TestResolveReferenceContext_SpaceMarkdownFileInline(t *testing.T) {
	db, mock, sqlDB := newMockedRefDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	fileID := uuid.New()
	body := "# 发布验证\n- API: 200\n- DOM: 可见"

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows([]string{"name", "project_name", "path", "content_text", "inline_data"}).
			AddRow("发布验证.md", "Demo Project", "docs/发布验证.md", body, nil))

	got := resolveReferenceContext(db, userID,
		[]Reference{{Kind: refKindFile, ID: fileID.String()}})
	if !strings.Contains(got, body) {
		t.Errorf("file 应 inline 当前 markdown 正文，got %q", got)
	}
	if !strings.Contains(got, "发布验证.md") || !strings.Contains(got, "Demo Project") {
		t.Errorf("应含文件名和项目名，got %q", got)
	}
}

// TestLoadCommandSkillPrompt 验证 arm-the-turn：按 slug + 可见性载入命令 skill 的 prompt。
func TestLoadCommandSkillPrompt(t *testing.T) {
	db, mock, sqlDB := newMockedRefDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	wantPrompt := "审查这个 codeset 的架构"

	cols := []string{"id", "slug", "name", "prompt", "visibility", "status", "owner_id"}
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows(cols).
			AddRow(uuid.New().String(), "architecture_review", "架构审查", wantPrompt,
				models.SkillVisibilitySystem, models.SkillStatusActive, nil))

	got := loadCommandSkillPrompt(db, userID, "architecture_review")
	if got != wantPrompt {
		t.Errorf("命令 skill prompt：want %q, got %q", wantPrompt, got)
	}
}

// TestLoadCommandSkillPrompt_NilDBOrEmptySlug 验证 nil DB / 空 slug 返回空串（不 panic）。
func TestLoadCommandSkillPrompt_NilDBOrEmptySlug(t *testing.T) {
	if got := loadCommandSkillPrompt(nil, uuid.New(), "x"); got != "" {
		t.Errorf("nil DB 应返回空串，got %q", got)
	}
	db, _, sqlDB := newMockedRefDB(t)
	defer sqlDB.Close()
	if got := loadCommandSkillPrompt(db, uuid.New(), "  "); got != "" {
		t.Errorf("空 slug 应返回空串，got %q", got)
	}
}

// TestComposeAskQuery_NoInjection 验证无引用 / 无命令时原样返回 query。
func TestComposeAskQuery_NoInjection(t *testing.T) {
	db, _, sqlDB := newMockedRefDB(t)
	defer sqlDB.Close()
	q := "这个仓库怎么跑起来？"
	if got := composeAskQuery(db, uuid.New(), q, nil, nil); got != q {
		t.Errorf("无注入应原样返回，want %q, got %q", q, got)
	}
}

// TestComposeAskQuery_FoldsRefAndCommand 验证 @ 引用上下文 + / 命令 prompt 拌进本轮，
// 且原始 user query 以「用户问题」分隔块保留。
func TestComposeAskQuery_FoldsRefAndCommand(t *testing.T) {
	db, mock, sqlDB := newMockedRefDB(t)
	defer sqlDB.Close()

	userID := uuid.New()
	projectID := uuid.New()
	wantPrompt := "请逐层审查依赖与边界"

	// 第一次查询：command skill prompt（loadCommandSkillPrompt）。
	cols := []string{"id", "slug", "name", "prompt", "visibility", "status", "owner_id"}
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows(cols).
			AddRow(uuid.New().String(), "architecture_review", "架构审查", wantPrompt,
				models.SkillVisibilitySystem, models.SkillStatusActive, nil))
	// 第二次查询：codeset owner 校验（resolveReferenceContext）。
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows([]string{"id", "name", "owner_id"}).
			AddRow(projectID.String(), "我的仓库", userID.String()))

	q := "帮我理一下整体架构"
	got := composeAskQuery(db, userID, q,
		[]Reference{{Kind: refKindCodeset, ID: projectID.String()}},
		&CommandInvocation{SkillSlug: "architecture_review"})

	if !strings.Contains(got, wantPrompt) {
		t.Errorf("应拌进命令 skill prompt，got %q", got)
	}
	if !strings.Contains(got, "project_id="+projectID.String()) {
		t.Errorf("应拌进 codeset 句柄，got %q", got)
	}
	if !strings.Contains(got, "【用户问题】") || !strings.Contains(got, q) {
		t.Errorf("应保留用户问题分隔块，got %q", got)
	}
}

func TestDisplayTextAndMetadataFromComposedQuery(t *testing.T) {
	in := strings.Join([]string{
		"【本轮命令指引（/architecture_review）】\n请审查边界",
		"【本轮引用的资源（@）】\n\n## [document] PostgreSQL 和 MySQL 的锁分别介绍和对比\n正文不应显示\n- [codeset] Demo（project_id=abc）—— 大资源，未 inline",
		"【用户问题】\n适合谁看",
	}, "\n\n")

	display, metadata := displayTextAndMetadataFromComposedQuery(in)
	if display != "适合谁看" {
		t.Fatalf("display text mismatch: %q", display)
	}
	if strings.Contains(display, "正文不应显示") || strings.Contains(display, "本轮引用") {
		t.Fatalf("display text should not include hydrated context: %q", display)
	}

	var meta displayMessageMetadata
	if err := json.Unmarshal([]byte(metadata), &meta); err != nil {
		t.Fatalf("metadata json: %v", err)
	}
	if meta.Command == nil || meta.Command.SkillSlug != "architecture_review" {
		t.Fatalf("command metadata mismatch: %+v", meta.Command)
	}
	if len(meta.References) != 2 {
		t.Fatalf("references count mismatch: %+v", meta.References)
	}
	if meta.References[0].Kind != "document" ||
		meta.References[0].Label != "PostgreSQL 和 MySQL 的锁分别介绍和对比" {
		t.Fatalf("document reference mismatch: %+v", meta.References[0])
	}
	if meta.References[1].Kind != "codeset" || meta.References[1].Label != "Demo" {
		t.Fatalf("codeset reference mismatch: %+v", meta.References[1])
	}
}

func TestDisplayTextAndMetadataFromComposedQuery_PlainTextUnchanged(t *testing.T) {
	in := "用户自己写了【用户问题】这几个字"
	display, metadata := displayTextAndMetadataFromComposedQuery(in)
	if display != in || metadata != "{}" {
		t.Fatalf("plain text should stay unchanged, got display=%q metadata=%q", display, metadata)
	}
}
