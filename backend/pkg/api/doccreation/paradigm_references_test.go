package doccreation

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
)

func TestPlanParadigmReferencesPersistUpdateAndClear(t *testing.T) {
	db := newDocCreationTestDB(t)
	ownerID := uuid.New()
	paradigmID := seedDocParadigmReference(t, db, ownerID, "章法", "当前正文")
	svc := NewService(NewGormRepository(db)).
		WithParadigmReferenceResolver(paradigmreference.NewResolver(db))

	refs := []paradigmreference.Reference{{
		Kind: paradigmreference.ReferenceKindParadigm,
		ID:   paradigmID.String(),
	}}
	plan, err := svc.CreatePlan(ownerID, CreatePlanRequest{
		Goal:               "写一份说明",
		PlanJSON:           json.RawMessage(`{"keep":"create"}`),
		ParadigmReferences: refs,
	})
	if err != nil {
		t.Fatalf("CreatePlan: %v", err)
	}
	assertStoredPlanParadigmReferences(t, plan.PlanJSON, refs)
	if !strings.Contains(plan.PlanJSON, `"keep":"create"`) {
		t.Fatalf("create plan_json sibling lost: %s", plan.PlanJSON)
	}

	replacement := json.RawMessage(`{"keep":"update"}`)
	plan, err = svc.UpdatePlan(ownerID, plan.ID, UpdatePlanRequest{PlanJSON: &replacement})
	if err != nil {
		t.Fatalf("UpdatePlan omitted refs: %v", err)
	}
	assertStoredPlanParadigmReferences(t, plan.PlanJSON, refs)
	if !strings.Contains(plan.PlanJSON, `"keep":"update"`) {
		t.Fatalf("update plan_json sibling lost: %s", plan.PlanJSON)
	}

	empty := []paradigmreference.Reference{}
	plan, err = svc.UpdatePlan(ownerID, plan.ID, UpdatePlanRequest{ParadigmReferences: &empty})
	if err != nil {
		t.Fatalf("UpdatePlan clear refs: %v", err)
	}
	assertStoredPlanParadigmReferences(t, plan.PlanJSON, empty)
}

func TestPlanParadigmReferencesRejectInvalidAndForeignReferences(t *testing.T) {
	db := newDocCreationTestDB(t)
	ownerID := uuid.New()
	otherID := uuid.New()
	foreignID := seedDocParadigmReference(t, db, otherID, "别人的章法", "secret")
	svc := NewService(NewGormRepository(db)).
		WithParadigmReferenceResolver(paradigmreference.NewResolver(db))

	_, err := svc.CreatePlan(ownerID, CreatePlanRequest{
		Goal: "非法资产参照",
		ParadigmReferences: []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindAsset,
			ID:   uuid.NewString(),
		}},
	})
	if !errors.Is(err, paradigmreference.ErrInvalidReference) {
		t.Fatalf("missing asset_kind err = %v, want ErrInvalidReference", err)
	}

	_, err = svc.CreatePlan(ownerID, CreatePlanRequest{
		Goal: "越权范式参照",
		ParadigmReferences: []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindParadigm,
			ID:   foreignID.String(),
		}},
	})
	if !errors.Is(err, paradigmreference.ErrReferenceNotFound) {
		t.Fatalf("foreign paradigm err = %v, want ErrReferenceNotFound", err)
	}
}

func TestPlanParadigmReferencesPreserveLargeIntegerSiblings(t *testing.T) {
	db := newDocCreationTestDB(t)
	ownerID := uuid.New()
	paradigmID := seedDocParadigmReference(t, db, ownerID, "保真章法", "正文")
	svc := NewService(NewGormRepository(db)).
		WithParadigmReferenceResolver(paradigmreference.NewResolver(db))
	refs := []paradigmreference.Reference{{
		Kind: paradigmreference.ReferenceKindParadigm,
		ID:   paradigmID.String(),
	}}

	plan, err := svc.CreatePlan(ownerID, CreatePlanRequest{
		Goal:               "保留 plan_json 数值",
		PlanJSON:           json.RawMessage(`{"big":9007199254740993,"nested":{"n":9007199254740995}}`),
		ParadigmReferences: refs,
	})
	if err != nil {
		t.Fatalf("CreatePlan: %v", err)
	}
	assertLargeIntegerPlanJSONSiblings(t, plan.PlanJSON)

	empty := []paradigmreference.Reference{}
	plan, err = svc.UpdatePlan(ownerID, plan.ID, UpdatePlanRequest{ParadigmReferences: &empty})
	if err != nil {
		t.Fatalf("UpdatePlan: %v", err)
	}
	assertLargeIntegerPlanJSONSiblings(t, plan.PlanJSON)
}

func TestGeneratePlanRevalidatesPersistedParadigmReferencesBeforeRunner(t *testing.T) {
	db := newDocCreationTestDB(t)
	ownerID := uuid.New()
	paradigmID := seedDocParadigmReference(t, db, ownerID, "会转权的章法", "正文")
	runner := &fakeDocAgentRunner{result: &DocAgentResult{PreviewMarkdown: "不会被调用"}}
	svc := NewService(NewGormRepository(db)).
		WithParadigmReferenceResolver(paradigmreference.NewResolver(db)).
		WithDocAgentRunner(runner)
	plan, err := svc.CreatePlan(ownerID, CreatePlanRequest{
		Goal: "生成",
		ParadigmReferences: []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindParadigm,
			ID:   paradigmID.String(),
		}},
	})
	if err != nil {
		t.Fatalf("CreatePlan: %v", err)
	}
	if err := db.Exec("UPDATE paradigms SET owner_id = ? WHERE id = ?", uuid.New(), paradigmID).Error; err != nil {
		t.Fatalf("transfer paradigm: %v", err)
	}

	_, _, _, _, err = svc.GeneratePlan(context.Background(), ownerID, plan.ID)
	if !errors.Is(err, paradigmreference.ErrReferenceNotFound) {
		t.Fatalf("GeneratePlan err = %v, want ErrReferenceNotFound", err)
	}
	if len(runner.requests) != 0 {
		t.Fatalf("runner calls = %d, want 0", len(runner.requests))
	}
}

func TestGeneratePlanInjectsGuidanceAndReturnsResolvedMetadata(t *testing.T) {
	db := newDocCreationTestDB(t)
	ownerID := uuid.New()
	paradigmID := seedDocParadigmReference(t, db, ownerID, "契约章法", "证据先行，契约优先。")
	if err := db.Exec(`INSERT INTO paradigm_versions (id, paradigm_id, version_no, body_markdown) VALUES (?, ?, 4, ?)`, uuid.New(), paradigmID, "冻结正文").Error; err != nil {
		t.Fatalf("seed version: %v", err)
	}
	runner := &fakeDocAgentRunner{result: &DocAgentResult{
		SessionID:       uuid.New(),
		PreviewMarkdown: "# 生成结果\n\n正文",
	}}
	svc := NewService(NewGormRepository(db)).
		WithParadigmReferenceResolver(paradigmreference.NewResolver(db)).
		WithDocAgentRunner(runner)
	plan, err := svc.CreatePlan(ownerID, CreatePlanRequest{
		Goal: "生成文档",
		ParadigmReferences: []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindParadigm,
			ID:   paradigmID.String(),
		}},
	})
	if err != nil {
		t.Fatalf("CreatePlan: %v", err)
	}

	_, _, _, proposal, err := svc.GeneratePlan(context.Background(), ownerID, plan.ID)
	if err != nil {
		t.Fatalf("GeneratePlan: %v", err)
	}
	if len(runner.requests) != 1 {
		t.Fatalf("runner requests = %d, want 1", len(runner.requests))
	}
	request := runner.requests[0]
	if !strings.Contains(request.ParadigmReferenceContext.PromptSection, "参照章法") ||
		!strings.Contains(request.ParadigmReferenceContext.PromptSection, "证据先行") {
		t.Fatalf("reference prompt = %q", request.ParadigmReferenceContext.PromptSection)
	}
	input := docAgentInput(request)
	goal, _ := input["goal"].(string)
	if !strings.Contains(goal, "参照章法") || !strings.Contains(goal, "指导性而非强制") {
		t.Fatalf("agent goal missing paradigm guidance: %q", goal)
	}

	var patch struct {
		ResolvedReferences []paradigmreference.ResolvedReference `json:"resolved_references"`
	}
	if err := json.Unmarshal([]byte(proposal.PatchJSON), &patch); err != nil {
		t.Fatalf("proposal patch: %v", err)
	}
	if len(patch.ResolvedReferences) != 1 ||
		patch.ResolvedReferences[0].ParadigmID != paradigmID ||
		patch.ResolvedReferences[0].LatestVersionNo != 4 ||
		patch.ResolvedReferences[0].ViaAsset != nil {
		t.Fatalf("resolved_references = %+v", patch.ResolvedReferences)
	}
}

func TestGeneratePlanRejectsPlanEditedWhileAgentRuns(t *testing.T) {
	db := newDocCreationTestDB(t)
	ownerID := uuid.New()
	firstID := seedDocParadigmReference(t, db, ownerID, "原章法", "原正文")
	secondID := seedDocParadigmReference(t, db, ownerID, "新章法", "新正文")
	runner := &fakeDocAgentRunner{result: &DocAgentResult{PreviewMarkdown: "过期生成结果"}}
	svc := NewService(NewGormRepository(db)).
		WithParadigmReferenceResolver(paradigmreference.NewResolver(db)).
		WithDocAgentRunner(runner)
	plan, err := svc.CreatePlan(ownerID, CreatePlanRequest{
		Goal: "原目标",
		ParadigmReferences: []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindParadigm,
			ID:   firstID.String(),
		}},
	})
	if err != nil {
		t.Fatalf("CreatePlan: %v", err)
	}

	var updateErr error
	runner.beforeRun = func(DocAgentRequest) {
		newGoal := "Agent 运行期间的新目标"
		newReferences := []paradigmreference.Reference{{
			Kind: paradigmreference.ReferenceKindParadigm,
			ID:   secondID.String(),
		}}
		_, updateErr = svc.UpdatePlan(ownerID, plan.ID, UpdatePlanRequest{
			Goal:               &newGoal,
			ParadigmReferences: &newReferences,
		})
	}

	_, _, _, _, err = svc.GeneratePlan(context.Background(), ownerID, plan.ID)
	if updateErr != nil {
		t.Fatalf("UpdatePlan during runner: %v", updateErr)
	}
	if !errors.Is(err, ErrPlanChangedDuringGeneration) {
		t.Fatalf("GeneratePlan err = %v, want ErrPlanChangedDuringGeneration", err)
	}
	var proposalCount int64
	if err := db.Model(&models.DocumentChangeProposal{}).Count(&proposalCount).Error; err != nil {
		t.Fatalf("count proposals: %v", err)
	}
	if proposalCount != 0 {
		t.Fatalf("proposal count = %d, want 0", proposalCount)
	}
}

func assertStoredPlanParadigmReferences(t *testing.T, raw string, want []paradigmreference.Reference) {
	t.Helper()
	var payload struct {
		ParadigmReferences []paradigmreference.Reference `json:"paradigm_references"`
	}
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		t.Fatalf("plan_json: %v", err)
	}
	if len(payload.ParadigmReferences) != len(want) {
		t.Fatalf("stored refs = %+v, want %+v", payload.ParadigmReferences, want)
	}
	for i := range want {
		if payload.ParadigmReferences[i] != want[i] {
			t.Fatalf("stored ref[%d] = %+v, want %+v", i, payload.ParadigmReferences[i], want[i])
		}
	}
}

func assertLargeIntegerPlanJSONSiblings(t *testing.T, raw string) {
	t.Helper()
	var payload map[string]json.RawMessage
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		t.Fatalf("plan_json: %v", err)
	}
	if string(payload["big"]) != "9007199254740993" {
		t.Fatalf("big integer changed: %s", payload["big"])
	}
	var nested map[string]json.RawMessage
	if err := json.Unmarshal(payload["nested"], &nested); err != nil {
		t.Fatalf("nested plan_json: %v", err)
	}
	if string(nested["n"]) != "9007199254740995" {
		t.Fatalf("nested integer changed: %s", nested["n"])
	}
}

func seedDocParadigmReference(t *testing.T, db *gorm.DB, ownerID uuid.UUID, title, body string) uuid.UUID {
	t.Helper()
	id := uuid.New()
	if err := db.Exec(`INSERT INTO paradigms (id, owner_id, origin, title, body_markdown, updated_at) VALUES (?, ?, 'user', ?, ?, CURRENT_TIMESTAMP)`, id, ownerID, title, body).Error; err != nil {
		t.Fatalf("seed paradigm: %v", err)
	}
	return id
}
