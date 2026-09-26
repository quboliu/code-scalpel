package doccreation

import (
	"encoding/json"
	"errors"
	"reflect"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/composerctx"
)

func TestApplyComposerContextToPlanReq(t *testing.T) {
	db := setupDocComposerDB(t)
	svc := &Service{repo: NewGormRepository(db), composerResolver: composerctx.NewResolver(db)}
	userID := uuid.New()
	p1 := uuid.New()
	p2 := uuid.New()
	d1 := uuid.New()

	insertDocComposerProject(t, db, p1, userID, "显式项目")
	insertDocComposerProject(t, db, p2, userID, "引用项目")
	insertDocComposerDiagramSet(t, db, d1, userID, "图集", "graph TD;A-->B")

	req := CreatePlanRequest{
		SourceProjectIDs: []string{p1.String()},
		PlanJSON:         json.RawMessage(`{"diagram_set_ids":["` + d1.String() + `"],"keep":"me"}`),
		References: []Reference{
			{Kind: RefKindCodeset, ID: p1.String()},
			{Kind: RefKindCodeset, ID: p2.String()},
			{Kind: RefKindDiagramSet, ID: d1.String()},
			{Kind: "diagram_paradigm", ID: uuid.NewString()}, // 已收编 kind，统一按 unsupported 丢弃
		},
	}

	command, err := svc.applyComposerContextToPlanReq(userID, &req)
	if err != nil {
		t.Fatalf("applyComposerContextToPlanReq err: %v", err)
	}
	if command != nil {
		t.Fatalf("unexpected command result: %+v", command)
	}
	if !reflect.DeepEqual(req.SourceProjectIDs, []string{p1.String(), p2.String()}) {
		t.Fatalf("source_project_ids = %v, want [%s %s]", req.SourceProjectIDs, p1, p2)
	}
	got := diagramSetIDsFromPlanJSON(string(req.PlanJSON))
	if !reflect.DeepEqual(got, []string{d1.String()}) {
		t.Fatalf("plan_json.diagram_set_ids = %v, want [%s]", got, d1)
	}
	var payload map[string]any
	if err := json.Unmarshal(req.PlanJSON, &payload); err != nil {
		t.Fatalf("plan_json not valid json: %v", err)
	}
	if payload["keep"] != "me" {
		t.Fatalf("plan_json lost sibling key: %v", payload)
	}
}

func TestApplyComposerContextToPlanReq_CommandPrompt(t *testing.T) {
	db := setupDocComposerDB(t)
	svc := &Service{repo: NewGormRepository(db), composerResolver: composerctx.NewResolver(db)}
	userID := uuid.New()
	skillID := uuid.New()
	wantPrompt := "你是蒸馏助手"
	mustExecDocComposer(t, db,
		"INSERT INTO skills (id, slug, name, prompt, visibility, status, owner_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
		skillID, "distill", "蒸馏", wantPrompt,
		models.SkillVisibilityPublic, models.SkillStatusActive, nil)

	req := CreatePlanRequest{Command: &CommandInvocation{SkillSlug: "distill"}}
	command, err := svc.applyComposerContextToPlanReq(userID, &req)
	if err != nil {
		t.Fatalf("applyComposerContextToPlanReq err: %v", err)
	}
	if command == nil || command.Prompt != wantPrompt {
		t.Fatalf("command = %+v, want prompt %q", command, wantPrompt)
	}
}

func TestDocComposerContextAdaptersPreservePayload(t *testing.T) {
	ref := toComposerReference(Reference{
		Kind:  RefKindCodeset,
		ID:    "project-id",
		Label: "核心项目",
	})
	if ref.Kind != RefKindCodeset || ref.ID != "project-id" || ref.Label != "核心项目" {
		t.Fatalf("reference adapter = %+v", ref)
	}

	command := toComposerCommandInvocation(&CommandInvocation{
		SkillSlug: "distill",
		Builtin:   "clear",
	})
	if command == nil || command.SkillSlug != "distill" || command.Builtin != "clear" {
		t.Fatalf("command adapter = %+v", command)
	}
	if got := toComposerCommandInvocation(nil); got != nil {
		t.Fatalf("nil command adapter = %+v, want nil", got)
	}
}

func TestApplyComposerContextToPlanReq_DroppedSupportedReferenceErrors(t *testing.T) {
	db := setupDocComposerDB(t)
	svc := &Service{repo: NewGormRepository(db), composerResolver: composerctx.NewResolver(db)}
	userID := uuid.New()

	req := CreatePlanRequest{
		References: []Reference{{Kind: RefKindCodeset, ID: "not-a-uuid"}},
	}
	if _, err := svc.applyComposerContextToPlanReq(userID, &req); !errors.Is(err, ErrInvalidRequest) {
		t.Fatalf("invalid codeset id err = %v, want ErrInvalidRequest", err)
	}

	req = CreatePlanRequest{
		References: []Reference{{Kind: RefKindDiagramSet, ID: uuid.NewString()}},
	}
	if _, err := svc.applyComposerContextToPlanReq(userID, &req); !errors.Is(err, ErrDiagramSetNotFound) {
		t.Fatalf("missing diagram_set err = %v, want ErrDiagramSetNotFound", err)
	}
}

func TestFindVisibleDiagramSetSummaryUsesPublishedSnapshotForOutsider(t *testing.T) {
	db := setupDocComposerDB(t)
	ownerID := uuid.New()
	outsiderID := uuid.New()
	diagramID := uuid.New()
	publishedID := uuid.New()
	mustExecDocComposer(t, db, "INSERT INTO diagram_sets (id, name, source, owner_id, source_kind, visibility, published_version_id) VALUES (?, ?, ?, ?, ?, ?, ?)", diagramID, "Flow", "draft-v2-secret", ownerID, models.DiagramSourceUser, models.VisibilityPublic, publishedID)
	mustExecDocComposer(t, db, "INSERT INTO diagram_set_versions (id, diagram_set_id, template_body) VALUES (?, ?, ?)", publishedID, diagramID, "published-v1")

	repo := NewGormRepository(db)
	outsider, err := repo.FindVisibleDiagramSetSummary(t.Context(), diagramID, outsiderID)
	if err != nil || outsider.Source != "published-v1" {
		t.Fatalf("outsider summary = %#v, err=%v; want published v1", outsider, err)
	}
	owner, err := repo.FindVisibleDiagramSetSummary(t.Context(), diagramID, ownerID)
	if err != nil || owner.Source != "draft-v2-secret" {
		t.Fatalf("owner summary = %#v, err=%v; want current draft", owner, err)
	}
}

func TestBuildGoalWithCommandPrompt(t *testing.T) {
	t.Run("空 prompt 原样返回 goal", func(t *testing.T) {
		if got := buildGoalWithCommandPrompt("写一篇文章", "  "); got != "写一篇文章" {
			t.Fatalf("got %q, want unchanged goal", got)
		}
	})
	t.Run("非空 prompt 拌入且含创作目标", func(t *testing.T) {
		got := buildGoalWithCommandPrompt("写一篇文章", "你是蒸馏助手")
		if !strings.Contains(got, "你是蒸馏助手") || !strings.Contains(got, "写一篇文章") {
			t.Fatalf("goal missing prompt or goal: %q", got)
		}
		if !strings.Contains(got, "命令指令") {
			t.Fatalf("goal missing command marker: %q", got)
		}
	})
}

func setupDocComposerDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	for _, stmt := range []string{
		`CREATE TABLE projects (id text primary key, owner_id text, name text, deleted_at datetime)`,
		`CREATE TABLE diagram_sets (id text primary key, name text, engine text, source text, owner_id text, source_kind text, visibility text default 'private', published_version_id text)`,
		`CREATE TABLE diagram_set_versions (id text primary key, diagram_set_id text, template_body text, ir text)`,
		`CREATE TABLE document_templates (id text primary key, name text, visibility text, owner_id text, default_version_id text, published_version_id text, forked_from_id text, status text)`,
		`CREATE TABLE document_template_versions (id text primary key, template_id text, body_markdown text, version_no integer, status text)`,
		`CREATE TABLE skills (id text primary key, slug text, name text, prompt text, visibility text, status text, owner_id text, forked_from_id text)`,
	} {
		mustExecDocComposer(t, db, stmt)
	}
	return db
}

func insertDocComposerProject(t *testing.T, db *gorm.DB, id, userID uuid.UUID, name string) {
	t.Helper()
	mustExecDocComposer(t, db, "INSERT INTO projects (id, owner_id, name) VALUES (?, ?, ?)", id, userID, name)
}

func insertDocComposerDiagramSet(t *testing.T, db *gorm.DB, id, userID uuid.UUID, name, source string) {
	t.Helper()
	mustExecDocComposer(t, db,
		"INSERT INTO diagram_sets (id, name, source, owner_id, source_kind, visibility) VALUES (?, ?, ?, ?, ?, ?)",
		id, name, source, userID, models.DiagramSourceUser, models.VisibilityPrivate)
}

func mustExecDocComposer(t *testing.T, db *gorm.DB, query string, args ...any) {
	t.Helper()
	if err := db.Exec(query, args...).Error; err != nil {
		t.Fatalf("exec %q: %v", query, err)
	}
}
