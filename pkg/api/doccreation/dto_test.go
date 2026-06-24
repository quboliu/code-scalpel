package doccreation

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestToDiagramAssetResponsePreservesDiagramFields(t *testing.T) {
	id := uuid.New()
	publishedVersionID := uuid.New()
	forkedFromID := uuid.New()
	createdAt := time.Date(2026, 6, 24, 9, 10, 11, 0, time.UTC)
	updatedAt := time.Date(2026, 6, 24, 9, 12, 13, 0, time.UTC)

	resp := toDiagramAssetResponse(&models.DiagramSet{
		ID:                    id,
		Name:                  "保存后的图",
		Engine:                "mermaid",
		Source:                "flowchart TD\nA-->B",
		Description:           "从 Workbench Doc 保存",
		Thumbnail:             "diagram-thumbnails/example.svg",
		ThumbnailStatus:       models.ThumbnailReady,
		Author:                "AI",
		SourceKind:            models.DiagramSourceAIGenerated,
		Visibility:            models.VisibilityPublic,
		LatestVersionNo:       3,
		PublishedVersionID:    &publishedVersionID,
		HasUnpublishedChanges: true,
		ForkedFromID:          &forkedFromID,
		Tags: []models.DiagramTag{{
			Namespace: models.DiagramTagUser,
			Tag:       "architecture",
			Weight:    0.75,
			Locked:    true,
		}},
		CreatedAt: createdAt,
		UpdatedAt: updatedAt,
	})

	if resp.ID != id.String() || resp.Name != "保存后的图" || resp.Engine != "mermaid" {
		t.Fatalf("basic diagram fields not preserved: %+v", resp)
	}
	expectedThumbnail := "/diagrams/" + id.String() + "/thumbnail?v=1782292333"
	if resp.Thumbnail != expectedThumbnail {
		t.Fatalf("thumbnail = %q, want %q", resp.Thumbnail, expectedThumbnail)
	}
	if resp.SourceKind != string(models.DiagramSourceAIGenerated) || resp.Visibility != string(models.VisibilityPublic) {
		t.Fatalf("provenance fields not preserved: %+v", resp)
	}
	if resp.PublishedVersionID == nil || *resp.PublishedVersionID != publishedVersionID.String() {
		t.Fatalf("published version id = %v, want %s", resp.PublishedVersionID, publishedVersionID)
	}
	if resp.ForkedFromID == nil || *resp.ForkedFromID != forkedFromID.String() {
		t.Fatalf("forked_from_id = %v, want %s", resp.ForkedFromID, forkedFromID)
	}
	if len(resp.Tags) != 1 || resp.Tags[0].Namespace != string(models.DiagramTagUser) || resp.Tags[0].Tag != "architecture" || resp.Tags[0].Weight != 0.75 || !resp.Tags[0].Locked {
		t.Fatalf("tags not preserved: %+v", resp.Tags)
	}
	if resp.CreatedAt != "2026-06-24T09:10:11Z" || resp.UpdatedAt != "2026-06-24T09:12:13Z" {
		t.Fatalf("timestamps = %s / %s", resp.CreatedAt, resp.UpdatedAt)
	}
}

func TestToDiagramAssetResponseOmitsThumbnailUntilReady(t *testing.T) {
	resp := toDiagramAssetResponse(&models.DiagramSet{
		ID:              uuid.New(),
		Thumbnail:       "diagram-thumbnails/example.svg",
		ThumbnailStatus: models.ThumbnailPending,
		Tags:            []models.DiagramTag{},
	})

	body, err := json.Marshal(resp)
	if err != nil {
		t.Fatalf("Marshal response: %v", err)
	}
	if resp.Thumbnail != "" {
		t.Fatalf("thumbnail = %q, want empty before ready", resp.Thumbnail)
	}
	if string(body) == "" || jsonContainsKey(body, "thumbnail") {
		t.Fatalf("thumbnail key should be omitted while pending: %s", string(body))
	}
}

func TestToDiagramAssetVersionResponsePreservesJSONFallbacks(t *testing.T) {
	versionID := uuid.New()
	diagramID := uuid.New()
	createdBy := uuid.New()
	contentJSON := `{"source":"workbench_doc"}`
	createdAt := time.Date(2026, 6, 24, 10, 0, 0, 0, time.UTC)

	resp := toDiagramAssetVersionResponse(models.DiagramSetVersion{
		ID:                versionID,
		DiagramSetID:      diagramID,
		VersionNo:         4,
		Title:             "保存后的图",
		SystemPrompt:      "system",
		InstructionPrompt: "instruction",
		ContentSchema:     "",
		TemplateBody:      "flowchart TD\nA-->B",
		ContentJSON:       &contentJSON,
		ThemeConfig:       "",
		ValidationRules:   "",
		IsDefault:         true,
		CreatedBy:         &createdBy,
		CreatedAt:         createdAt,
	})

	if resp.ID != versionID.String() || resp.DiagramSetID != diagramID.String() || resp.VersionNo != 4 {
		t.Fatalf("identity fields not preserved: %+v", resp)
	}
	if string(resp.ContentSchema) != "{}" || string(resp.ThemeConfig) != "{}" || string(resp.ValidationRules) != "{}" {
		t.Fatalf("JSON fallbacks not preserved: schema=%s theme=%s validation=%s", resp.ContentSchema, resp.ThemeConfig, resp.ValidationRules)
	}
	if string(resp.ContentJSON) != contentJSON {
		t.Fatalf("content_json = %s, want %s", resp.ContentJSON, contentJSON)
	}
	if resp.CreatedBy == nil || *resp.CreatedBy != createdBy.String() {
		t.Fatalf("created_by = %v, want %s", resp.CreatedBy, createdBy)
	}
	if resp.CreatedAt != "2026-06-24T10:00:00Z" {
		t.Fatalf("created_at = %s", resp.CreatedAt)
	}
}

func jsonContainsKey(body []byte, key string) bool {
	var decoded map[string]any
	if err := json.Unmarshal(body, &decoded); err != nil {
		return false
	}
	_, ok := decoded[key]
	return ok
}
