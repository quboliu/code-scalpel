package agent

import (
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/composerctx"
)

func TestComposeAskQuery_NoInjection(t *testing.T) {
	q := "这个仓库怎么跑起来？"
	if got := composeAskQuery(nil, uuid.New(), q, nil, nil); got != q {
		t.Errorf("nil DB 无注入应原样返回，want %q, got %q", q, got)
	}

	db := setupAgentComposerDB(t)
	if got := composeAskQuery(db, uuid.New(), q, nil, nil); got != q {
		t.Errorf("空引用和空命令应原样返回，want %q, got %q", q, got)
	}
}

func TestComposeAskQuery_FoldsRefAndCommandThroughComposerContext(t *testing.T) {
	db := setupAgentComposerDB(t)
	userID := uuid.New()
	projectID := uuid.New()
	skillID := uuid.New()
	wantPrompt := "请逐层审查依赖与 Seam"

	mustExecAgentComposer(t, db,
		"INSERT INTO projects (id, owner_id, name) VALUES (?, ?, ?)",
		projectID, userID, "我的仓库")
	mustExecAgentComposer(t, db,
		"INSERT INTO skills (id, slug, name, prompt, visibility, status, owner_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
		skillID, "architecture_review", "架构审查", wantPrompt,
		models.SkillVisibilityPublic, models.SkillStatusActive, nil)

	q := "帮我理一下整体架构"
	got := composeAskQuery(db, userID, q,
		[]Reference{{Kind: refKindCodeset, ID: projectID.String()}},
		&CommandInvocation{SkillSlug: "architecture_review"})

	if !strings.Contains(got, "【本轮命令指引（/architecture_review）】") ||
		!strings.Contains(got, wantPrompt) {
		t.Fatalf("应拌进命令 skill prompt，got %q", got)
	}
	if !strings.Contains(got, "project_id="+projectID.String()) ||
		!strings.Contains(got, "未 inline") {
		t.Fatalf("应拌进 codeset 句柄，got %q", got)
	}
	if !strings.Contains(got, "【用户问题】") || !strings.Contains(got, q) {
		t.Fatalf("应保留用户问题分隔块，got %q", got)
	}
}

func TestRenderReferenceContext_RendersAgentAdapterShapes(t *testing.T) {
	docID := uuid.NewString()
	emptyID := uuid.NewString()
	omittedID := uuid.NewString()
	projectID := uuid.NewString()

	result := composerctx.Result{
		Handles: []composerctx.HandleReference{{
			Kind:    refKindCodeset,
			ID:      projectID,
			InputID: projectID,
			Title:   "Code Scalpel",
			Name:    "project_id",
			Value:   projectID,
		}},
		InlineBlocks: []composerctx.InlineBlock{
			{
				Kind:      refKindDocument,
				ID:        docID,
				InputID:   docID,
				Title:     "设计说明",
				Body:      "正文",
				Truncated: true,
			},
			{
				Kind:    refKindDiagramSet,
				ID:      emptyID,
				InputID: emptyID,
				Title:   "空图",
			},
			{
				Kind:       refKindWritingParadigm,
				ID:         omittedID,
				InputID:    omittedID,
				Title:      "长范式",
				Omitted:    true,
				OmitReason: composerctx.DropReasonBudgetExhausted,
			},
		},
	}

	got := composerctx.RenderReferenceContext(result, []Reference{
		{Kind: refKindDocument, ID: docID},
		{Kind: refKindCodeset, ID: projectID},
		{Kind: refKindDiagramSet, ID: emptyID},
		{Kind: refKindWritingParadigm, ID: omittedID},
	})

	docIdx := strings.Index(got, "## [document] 设计说明")
	handleIdx := strings.Index(got, "project_id="+projectID)
	emptyIdx := strings.Index(got, "[diagram_set] 空图 —— （正文为空）")
	omittedIdx := strings.Index(got, "[writing_paradigm] 长范式 —— （已达本轮引用注入总额上限，正文省略）")
	if docIdx < 0 || handleIdx < 0 || emptyIdx < 0 || omittedIdx < 0 {
		t.Fatalf("Adapter 渲染缺少预期片段，got %q", got)
	}
	if docIdx >= handleIdx || handleIdx >= emptyIdx || emptyIdx >= omittedIdx {
		t.Fatalf("Adapter 应按 refs 顺序渲染，got %q", got)
	}
	if !strings.Contains(got, "…（正文超长，已截断）") {
		t.Fatalf("截断标记缺失，got %q", got)
	}
}

func setupAgentComposerDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	for _, stmt := range []string{
		`CREATE TABLE projects (id text primary key, owner_id text, name text, deleted_at datetime)`,
		`CREATE TABLE skills (id text primary key, slug text, name text, prompt text, visibility text, status text, owner_id text, forked_from_id text)`,
	} {
		mustExecAgentComposer(t, db, stmt)
	}
	return db
}

func mustExecAgentComposer(t *testing.T, db *gorm.DB, query string, args ...any) {
	t.Helper()
	if err := db.Exec(query, args...).Error; err != nil {
		t.Fatalf("exec %q: %v", query, err)
	}
}
