package doccreation

import (
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestCreateAndUsePresetFromPlan(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	userID := uuid.New()
	plan := models.DocCreationPlan{
		ID:               uuid.New(),
		UserID:           userID,
		Status:           models.DocCreationPlanStatusDraft,
		Goal:             "生成标准设计",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeAuto,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "append_section",
		PlanJSON:         `{"ui_mode":"live","trace_level":"visible"}`,
	}
	if err := db.Create(&plan).Error; err != nil {
		t.Fatalf("create plan: %v", err)
	}

	preset, err := svc.CreatePreset(userID, CreatePresetRequest{
		FromPlanID: stringPtr(plan.ID.String()),
		Name:       "标准设计 preset",
		Tags:       []string{"design"},
	})
	if err != nil {
		t.Fatalf("CreatePreset: %v", err)
	}
	if preset.Goal != plan.Goal || preset.ApplyMode != models.DocumentApplyModeAuto || preset.OperationIntent != "append_section" {
		t.Fatalf("preset did not copy plan fields: %+v", preset)
	}

	presets, total, err := svc.ListPresets(userID)
	if err != nil {
		t.Fatalf("ListPresets: %v", err)
	}
	if total != 1 || presets[0].ID != preset.ID {
		t.Fatalf("ListPresets = total %d presets %+v, want preset %s", total, presets, preset.ID)
	}

	usedPreset, newPlan, err := svc.UsePreset(userID, preset.ID, UsePresetRequest{})
	if err != nil {
		t.Fatalf("UsePreset: %v", err)
	}
	if usedPreset.LastUsedAt == nil {
		t.Fatalf("expected last_used_at to be set")
	}
	if newPlan.ID == plan.ID || newPlan.Goal != plan.Goal || newPlan.Status != models.DocCreationPlanStatusDraft {
		t.Fatalf("unexpected plan from preset: %+v", newPlan)
	}
}

func TestPresetOwnerOnly(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	ownerID := uuid.New()
	otherID := uuid.New()
	preset := models.DocCreationPreset{
		ID:               uuid.New(),
		UserID:           ownerID,
		Name:             "私有 preset",
		Goal:             "生成标准设计",
		OutputLanguage:   "zh",
		SourceProjectIDs: "[]",
		ApplyMode:        models.DocumentApplyModeConfirm,
		WebPolicy:        models.DocCreationWebPolicyOff,
		OperationIntent:  "create",
		PlanJSON:         "{}",
		Tags:             "[]",
	}
	if err := db.Create(&preset).Error; err != nil {
		t.Fatalf("create preset: %v", err)
	}

	presets, total, err := svc.ListPresets(otherID)
	if err != nil {
		t.Fatalf("ListPresets other: %v", err)
	}
	if total != 0 || len(presets) != 0 {
		t.Fatalf("other user saw presets: total=%d presets=%+v", total, presets)
	}
	_, _, err = svc.UsePreset(otherID, preset.ID, UsePresetRequest{})
	if !errors.Is(err, ErrPresetNotFound) {
		t.Fatalf("UsePreset other err = %v, want ErrPresetNotFound", err)
	}
}
