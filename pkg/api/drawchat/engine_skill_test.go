package drawchat

import (
	"database/sql"
	"regexp"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools"
)

// newMockedDB 创建 sqlmock + gorm.DB（postgres 方言），仅用于单元测试。
func newMockedDB(t *testing.T) (*gorm.DB, sqlmock.Sqlmock, *sql.DB) {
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

// TestEngineCheatsheetForRun_DBHit 验证：DB 有引擎 skill 时，返回 DB 中的 prompt（表优先）。
func TestEngineCheatsheetForRun_DBHit(t *testing.T) {
	db, mock, sqlDB := newMockedDB(t)
	defer sqlDB.Close()

	wantPrompt := "## Mermaid 来自 DB 的 prompt 内容\n这是机械 how-to。"

	// 期望 GORM 查询 skills 表，返回一行数据
	cols := []string{"id", "slug", "name", "description", "namespace", "category",
		"target_type", "execution_mode", "allowed_tools", "steps", "prompt",
		"config", "output_format", "model_provider", "model_name", "visibility",
		"status", "icon", "color", "created_at", "updated_at",
		"diagram_set_id", "diagram_set_version_id", "owner_id", "project_id"}
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows(cols).
			AddRow(
				"00000000-0000-0000-0000-000000000001", // id
				"draw-engine-mermaid",                  // slug
				"Mermaid 引擎 Skill",                     // name
				"",                                     // description
				models.SkillNamespaceDraw,              // namespace
				models.SkillCategoryGeneration,         // category
				models.SkillTargetDraw,                 // target_type
				models.SkillModeFreeform,               // execution_mode
				"[]",                                   // allowed_tools
				"[]",                                   // steps
				wantPrompt,                             // prompt
				`{"engine":"mermaid"}`,                 // config
				models.SkillOutputReport,               // output_format
				"", "",                                 // model_provider, model_name
				models.SkillVisibilityPublic, // visibility
				models.SkillStatusActive,     // status
				"", "",                       // icon, color
				nil, nil, // created_at, updated_at
				nil, nil, nil, nil, // diagram_set_id, diagram_set_version_id, owner_id, project_id
			))

	svc := &Service{db: db, repo: NewGormRepository(db)}
	got := svc.engineCheatsheetForRun("mermaid")
	if got != wantPrompt {
		t.Errorf("表优先：want %q, got %q", wantPrompt, got)
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Errorf("sqlmock 期望未满足: %v", err)
	}
}

// TestEngineCheatsheetForRun_DBMiss 验证：DB 查无结果时，fallback 到硬编码 EngineCheatsheet。
func TestEngineCheatsheetForRun_DBMiss(t *testing.T) {
	db, mock, sqlDB := newMockedDB(t)
	defer sqlDB.Close()

	// 模拟查无结果
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT`)).
		WillReturnRows(sqlmock.NewRows(nil))

	svc := &Service{db: db, repo: NewGormRepository(db)}
	got := svc.engineCheatsheetForRun("mermaid")
	want := drawtools.EngineCheatsheet("mermaid")
	if got != want {
		t.Errorf("DB 无结果时应 fallback 到硬编码。\ngot  (前100字节): %q\nwant (前100字节): %q",
			truncate(got, 100), truncate(want, 100))
	}
	_ = mock.ExpectationsWereMet() // 不强要求，DB miss 不 fatal
}

// TestEngineCheatsheetForRun_NilDB 验证：DB 为 nil 时，fallback 到硬编码 EngineCheatsheet。
func TestEngineCheatsheetForRun_NilDB(t *testing.T) {
	svc := &Service{db: nil}
	for _, engine := range []string{"mermaid", "plantuml", "graphviz", "d2", "excalidraw", "drawio"} {
		got := svc.engineCheatsheetForRun(engine)
		want := drawtools.EngineCheatsheet(engine)
		if got != want {
			t.Errorf("engine=%q: nil DB 时应 fallback 到硬编码。got: %q, want: %q",
				engine, truncate(got, 60), truncate(want, 60))
		}
	}
}

// TestEngineCheatsheetForRun_UnknownEngine 验证：未知引擎名不 panic，返回空或硬编码（皆合法）。
func TestEngineCheatsheetForRun_UnknownEngine(t *testing.T) {
	svc := &Service{db: nil}
	// 不应 panic；未知引擎 fallback 返回 "" 或其他值均可（取决于 EngineCheatsheet）
	_ = svc.engineCheatsheetForRun("nonexistent-engine")
}

// TestWithDB 验证 WithDB 方法正确设置 db 与 repo 字段。
func TestWithDB(t *testing.T) {
	db, _, sqlDB := newMockedDB(t)
	defer sqlDB.Close()

	svc := NewService(nil)
	if svc.db != nil {
		t.Error("初始 db 应为 nil")
	}
	if svc.repo != nil {
		t.Error("初始 repo 应为 nil")
	}
	svc2 := svc.WithDB(db)
	if svc2.db == nil {
		t.Error("WithDB 后 db 不应为 nil")
	}
	if svc2.repo == nil {
		t.Error("WithDB 后 repo 不应为 nil")
	}
	if svc2 != svc {
		t.Error("WithDB 应返回同一指针（链式调用）")
	}
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "..."
}
