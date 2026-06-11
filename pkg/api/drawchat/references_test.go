package drawchat

import (
	"context"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/composerctx"
)

func drainEvents(ch <-chan ChatEvent) []ChatEvent {
	var evs []ChatEvent
	for e := range ch {
		evs = append(evs, e)
	}
	return evs
}

func TestResolveReferences_Empty(t *testing.T) {
	svc := &Service{db: nil}
	out := make(chan ChatEvent, 4)
	go func() {
		defer close(out)
		got := svc.resolveReferences(context.Background(), uuid.New(), nil, out)
		if got != "" {
			t.Errorf("空引用应返回空串，got %q", got)
		}
	}()
	if evs := drainEvents(out); len(evs) != 0 {
		t.Errorf("空引用不应发事件，got %d", len(evs))
	}
}

func TestResolveReferences_CodesetHandleAndInspectorEvent(t *testing.T) {
	db := setupDrawComposerDB(t)
	userID := uuid.New()
	projectID := uuid.New()
	mustExecDrawComposer(t, db,
		"INSERT INTO projects (id, owner_id, name) VALUES (?, ?, ?)",
		projectID, userID, "我的仓库")

	svc := &Service{db: db}
	out := make(chan ChatEvent, 8)
	var got string
	go func() {
		defer close(out)
		got = svc.resolveReferences(context.Background(), userID,
			[]Reference{{Kind: RefKindCodeset, ID: projectID.String(), Label: "我的仓库"}}, out)
	}()
	evs := drainEvents(out)

	if !strings.Contains(got, "project_id="+projectID.String()) ||
		!strings.Contains(got, "未 inline") {
		t.Fatalf("codeset 应注 project_id 句柄，got %q", got)
	}
	assertResolveReferenceEvent(t, evs, "ref-0", RefKindCodeset, projectID.String(), "我的仓库")
}

func TestResolveReferences_BuiltinDiagramSetInline(t *testing.T) {
	db := setupDrawComposerDB(t)
	userID := uuid.New()
	diagramID := uuid.New()
	source := "flowchart LR\nBuiltin-->Visible"
	mustExecDrawComposer(t, db,
		"INSERT INTO diagram_sets (id, name, source, owner_id, source_kind, visibility) VALUES (?, ?, ?, ?, ?, ?)",
		diagramID, "平台内置图", source, nil, models.DiagramSourceBuiltin, models.VisibilityPublic)

	svc := &Service{db: db}
	out := make(chan ChatEvent, 8)
	var got string
	go func() {
		defer close(out)
		got = svc.resolveReferences(context.Background(), userID,
			[]Reference{{Kind: RefKindDiagramSet, ID: diagramID.String(), Label: "builtin"}}, out)
	}()
	evs := drainEvents(out)

	if !strings.Contains(got, source) || !strings.Contains(got, "平台内置图") {
		t.Fatalf("builtin diagram_set 应 inline 图源码，got %q", got)
	}
	assertResolveReferenceEvent(t, evs, "ref-0", RefKindDiagramSet, diagramID.String(), "builtin")
}

func TestResolveReferences_DroppedReferenceNoEvent(t *testing.T) {
	db := setupDrawComposerDB(t)
	userID := uuid.New()
	otherDiagram := uuid.New()

	svc := &Service{db: db}
	out := make(chan ChatEvent, 8)
	var got string
	go func() {
		defer close(out)
		got = svc.resolveReferences(context.Background(), userID,
			[]Reference{{Kind: RefKindDiagramSet, ID: otherDiagram.String()}}, out)
	}()
	evs := drainEvents(out)

	if got != "" {
		t.Fatalf("不可见引用应被丢弃返回空串，got %q", got)
	}
	if len(evs) != 0 {
		t.Fatalf("被丢弃的引用不应发事件，got %+v", evs)
	}
}

func TestRenderDrawReferenceContext_AdapterShapes(t *testing.T) {
	docID := uuid.NewString()
	emptyID := uuid.NewString()
	omittedID := uuid.NewString()
	projectID := uuid.NewString()
	out := make(chan ChatEvent, 8)

	result := composerctx.Result{
		Handles: []composerctx.HandleReference{{
			Kind:    RefKindCodeset,
			ID:      projectID,
			InputID: projectID,
			Title:   "Code Scalpel",
			Name:    "project_id",
			Value:   projectID,
		}},
		InlineBlocks: []composerctx.InlineBlock{
			{
				Kind:      RefKindDocument,
				ID:        docID,
				InputID:   docID,
				Title:     "设计说明",
				Body:      "正文",
				Truncated: true,
			},
			{
				Kind:    RefKindDiagramSet,
				ID:      emptyID,
				InputID: emptyID,
				Title:   "空图",
			},
			{
				Kind:       RefKindWritingParadigm,
				ID:         omittedID,
				InputID:    omittedID,
				Title:      "长范式",
				Omitted:    true,
				OmitReason: composerctx.DropReasonBudgetExhausted,
			},
		},
	}

	refs := []Reference{
		{Kind: RefKindDocument, ID: docID, Label: "doc"},
		{Kind: RefKindCodeset, ID: projectID, Label: "repo"},
		{Kind: RefKindDiagramSet, ID: emptyID, Label: "empty"},
		{Kind: RefKindWritingParadigm, ID: omittedID, Label: "long"},
	}
	projection := composerctx.ProjectReferenceContext(result, toComposerReferences(refs))
	got := projection.Text
	emitProjectedReferenceEvents(out, refs, projection.Inputs)
	close(out)
	evs := drainEvents(out)

	docIdx := strings.Index(got, "## [document] 设计说明")
	handleIdx := strings.Index(got, "project_id="+projectID)
	emptyIdx := strings.Index(got, "[diagram_set] 空图 —— （正文为空）")
	omittedIdx := strings.Index(got, "[writing_paradigm] 长范式 —— （已达本轮引用注入总额上限，正文省略）")
	if docIdx < 0 || handleIdx < 0 || emptyIdx < 0 || omittedIdx < 0 {
		t.Fatalf("Draw Adapter 渲染缺少预期片段，got %q", got)
	}
	if docIdx >= handleIdx || handleIdx >= emptyIdx || emptyIdx >= omittedIdx {
		t.Fatalf("Draw Adapter 应按 refs 顺序渲染，got %q", got)
	}
	if !strings.Contains(got, "…（正文超长，已截断）") {
		t.Fatalf("截断标记缺失，got %q", got)
	}
	if len(evs) != 4 {
		t.Fatalf("应为 4 条成功解析引用发 inspector event，got %+v", evs)
	}
}

func TestResolveComposerCommand(t *testing.T) {
	db := setupDrawComposerDB(t)
	userID := uuid.New()
	skillID := uuid.New()
	wantPrompt := "蒸馏这篇文档的结构"
	mustExecDrawComposer(t, db,
		"INSERT INTO skills (id, slug, name, prompt, visibility, status, owner_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
		skillID, "distill", "蒸馏", wantPrompt,
		models.SkillVisibilityPublic, models.SkillStatusActive, nil)

	svc := &Service{db: db}
	got := svc.resolveComposerCommand(userID, &CommandInvocation{SkillSlug: "distill"})
	if got == nil || got.Prompt != wantPrompt {
		t.Fatalf("命令 skill prompt：want %q, got %+v", wantPrompt, got)
	}
}

func TestResolveComposerCommand_NilDBOrEmptySlug(t *testing.T) {
	svc := &Service{db: nil}
	if got := svc.resolveComposerCommand(uuid.New(), &CommandInvocation{SkillSlug: "x"}); got != nil {
		t.Fatalf("nil DB 应返回 nil，got %+v", got)
	}
	db := setupDrawComposerDB(t)
	svc2 := &Service{db: db}
	if got := svc2.resolveComposerCommand(uuid.New(), &CommandInvocation{SkillSlug: "  "}); got != nil {
		t.Fatalf("空 slug 应返回 nil，got %+v", got)
	}
}

func setupDrawComposerDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	for _, stmt := range []string{
		`CREATE TABLE projects (id text primary key, owner_id text, name text, deleted_at datetime)`,
		`CREATE TABLE diagram_sets (id text primary key, name text, source text, owner_id text, source_kind text, visibility text default 'private', published_version_id text)`,
		`CREATE TABLE skills (id text primary key, slug text, name text, prompt text, visibility text, status text, owner_id text, forked_from_id text)`,
	} {
		mustExecDrawComposer(t, db, stmt)
	}
	return db
}

func mustExecDrawComposer(t *testing.T, db *gorm.DB, query string, args ...any) {
	t.Helper()
	if err := db.Exec(query, args...).Error; err != nil {
		t.Fatalf("exec %q: %v", query, err)
	}
}

func assertResolveReferenceEvent(t *testing.T, evs []ChatEvent, id, kind, refID, label string) {
	t.Helper()
	if len(evs) != 1 {
		t.Fatalf("应发 1 个 agent.tool_use 事件，got %+v", evs)
	}
	if evs[0].Type != "agent.tool_use" {
		t.Fatalf("事件类型 mismatch: %+v", evs[0])
	}
	data, ok := evs[0].Data.(map[string]any)
	if !ok {
		t.Fatalf("事件 data 类型 mismatch: %#v", evs[0].Data)
	}
	if data["id"] != id || data["name"] != "resolve_reference" {
		t.Fatalf("事件 data mismatch: %#v", data)
	}
	args, ok := data["args"].(map[string]string)
	if !ok {
		t.Fatalf("事件 args 类型 mismatch: %#v", data["args"])
	}
	if args["kind"] != kind || args["id"] != refID || args["label"] != label {
		t.Fatalf("事件 args mismatch: %#v", args)
	}
}
