package doccreation

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestToDocumentItemResponsePreservesDocumentFields(t *testing.T) {
	docID := uuid.New()
	collectionID := uuid.New()
	ownerID := uuid.New()
	parentID := uuid.New()
	publishedRevisionID := uuid.New()
	sourceSpaceItemID := uuid.New()
	createdBy := uuid.New()
	createdAt := time.Date(2026, 6, 24, 13, 0, 0, 0, time.UTC)
	updatedAt := time.Date(2026, 6, 24, 13, 1, 0, 0, time.UTC)

	resp := toDocumentItemResponse(&models.Document{
		ID:                    docID,
		CollectionID:          collectionID,
		OwnerID:               ownerID,
		Visibility:            models.DocumentVisibilityPublic,
		ParentID:              &parentID,
		Title:                 "架构说明",
		Icon:                  "📄",
		Tags:                  `["architecture","workbench"]`,
		Content:               `{"type":"doc"}`,
		Markdown:              "# 架构说明",
		Framework:             "背景-方案-结论",
		Attachments:           `{"summary":"摘要"}`,
		SortOrder:             12,
		WordCount:             345,
		IsArchived:            true,
		IsPinned:              true,
		PublishedRevisionID:   &publishedRevisionID,
		HasUnpublishedChanges: true,
		CreatedBy:             createdBy,
		CreatedAt:             createdAt,
		UpdatedAt:             updatedAt,
		SourceSpaceItemID:     &sourceSpaceItemID,
	})

	if resp.ID != docID.String() || resp.CollectionID != collectionID.String() || resp.OwnerID != ownerID.String() {
		t.Fatalf("identity fields not preserved: %+v", resp)
	}
	if resp.Visibility != models.DocumentVisibilityPublic || resp.Title != "架构说明" || resp.Icon != "📄" {
		t.Fatalf("basic fields not preserved: %+v", resp)
	}
	if resp.ParentID == nil || *resp.ParentID != parentID.String() {
		t.Fatalf("parent id = %v, want %s", resp.ParentID, parentID)
	}
	if string(resp.Tags) != `["architecture","workbench"]` || string(resp.Content) != `{"type":"doc"}` || string(resp.Attachments) != `{"summary":"摘要"}` {
		t.Fatalf("JSON fields not preserved: tags=%s content=%s attachments=%s", resp.Tags, resp.Content, resp.Attachments)
	}
	if resp.Markdown != "# 架构说明" || resp.Framework != "背景-方案-结论" {
		t.Fatalf("body fields not preserved: %+v", resp)
	}
	if resp.SortOrder != 12 || resp.WordCount != 345 || !resp.IsArchived || !resp.IsPinned {
		t.Fatalf("list fields not preserved: %+v", resp)
	}
	if resp.PublishedRevisionID == nil || *resp.PublishedRevisionID != publishedRevisionID.String() || !resp.HasUnpublishedChanges {
		t.Fatalf("publish fields not preserved: %+v", resp)
	}
	if resp.SourceSpaceItemID == nil || *resp.SourceSpaceItemID != sourceSpaceItemID.String() {
		t.Fatalf("source space item id = %v, want %s", resp.SourceSpaceItemID, sourceSpaceItemID)
	}
	if resp.CreatedBy != createdBy.String() || resp.CreatedAt != "2026-06-24T13:00:00Z" || resp.UpdatedAt != "2026-06-24T13:01:00Z" {
		t.Fatalf("audit fields not preserved: %+v", resp)
	}
}

func TestToDocumentItemResponseDefaultsJSONAndUnpublishedState(t *testing.T) {
	resp := toDocumentItemResponse(&models.Document{
		ID:           uuid.New(),
		CollectionID: uuid.New(),
		OwnerID:      uuid.New(),
		Tags:         "",
		Content:      "",
		Attachments:  "",
		CreatedBy:    uuid.New(),
	})

	if string(resp.Tags) != "[]" || string(resp.Content) != "{}" || string(resp.Attachments) != "{}" {
		t.Fatalf("JSON fallbacks not preserved: tags=%s content=%s attachments=%s", resp.Tags, resp.Content, resp.Attachments)
	}
	if !resp.HasUnpublishedChanges {
		t.Fatalf("new unpublished document should report has_unpublished_changes")
	}
}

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

func TestToPublishedSpaceItemResponsePreservesSpaceFields(t *testing.T) {
	itemID := uuid.New()
	projectID := uuid.New()
	parentID := uuid.New()
	revisionID := uuid.New()
	sessionID := uuid.New()
	jobID := uuid.New()
	groupID := uuid.New()
	createdAt := time.Date(2026, 6, 24, 11, 0, 0, 0, time.UTC)
	updatedAt := time.Date(2026, 6, 24, 11, 1, 0, 0, time.UTC)

	resp := toPublishedSpaceItemResponse(&models.ProjectSpaceItem{
		ID:                itemID,
		ProjectID:         projectID,
		ParentID:          &parentID,
		Path:              "/docs/report.md",
		Name:              "report.md",
		ItemType:          models.SpaceItemTypeFile,
		FileKind:          models.SpaceFileKindMarkdown,
		MimeType:          "text/markdown",
		Extension:         ".md",
		StorageBackend:    models.SpaceStorageInline,
		CurrentRevisionID: &revisionID,
		SourceKind:        models.SpaceSourceGenerated,
		SourceSessionID:   &sessionID,
		SourceJobID:       &jobID,
		SourceCommitHash:  "abc123",
		ProfileRole:       models.SpaceProfileRoleProject,
		ProfileGroupID:    &groupID,
		Locale:            "zh",
		Visibility:        models.SpaceVisibilityPrivate,
		Metadata:          `{"source":"workbench_doc"}`,
		CreatedAt:         createdAt,
		UpdatedAt:         updatedAt,
	})

	if resp.ID != itemID.String() || resp.ProjectID != projectID.String() || resp.Path != "/docs/report.md" {
		t.Fatalf("basic space item fields not preserved: %+v", resp)
	}
	if resp.ParentID == nil || *resp.ParentID != parentID.String() {
		t.Fatalf("parent id = %v, want %s", resp.ParentID, parentID)
	}
	if resp.CurrentRevisionID == nil || *resp.CurrentRevisionID != revisionID.String() {
		t.Fatalf("current revision id = %v, want %s", resp.CurrentRevisionID, revisionID)
	}
	if resp.SourceSessionID == nil || *resp.SourceSessionID != sessionID.String() || resp.SourceJobID == nil || *resp.SourceJobID != jobID.String() {
		t.Fatalf("source ids not preserved: session=%v job=%v", resp.SourceSessionID, resp.SourceJobID)
	}
	if resp.ProfileGroupID == nil || *resp.ProfileGroupID != groupID.String() {
		t.Fatalf("profile group id = %v, want %s", resp.ProfileGroupID, groupID)
	}
	if string(resp.Metadata) != `{"source":"workbench_doc"}` {
		t.Fatalf("metadata = %s", resp.Metadata)
	}
	if resp.CreatedAt != "2026-06-24T11:00:00Z" || resp.UpdatedAt != "2026-06-24T11:01:00Z" {
		t.Fatalf("timestamps = %s / %s", resp.CreatedAt, resp.UpdatedAt)
	}
}

func TestToPublishedSpaceItemResponseDefaultsEmptyMetadata(t *testing.T) {
	resp := toPublishedSpaceItemResponse(&models.ProjectSpaceItem{
		ID:        uuid.New(),
		ProjectID: uuid.New(),
		Metadata:  "",
	})

	if string(resp.Metadata) != "{}" {
		t.Fatalf("metadata = %s, want {}", resp.Metadata)
	}
}

func TestToPublishedSpaceRevisionResponsePreservesRevisionFields(t *testing.T) {
	revisionID := uuid.New()
	itemID := uuid.New()
	projectID := uuid.New()
	createdBy := uuid.New()
	createdAt := time.Date(2026, 6, 24, 12, 0, 0, 0, time.UTC)

	resp := toPublishedSpaceRevisionResponse(&models.ProjectSpaceRevision{
		ID:             revisionID,
		ItemID:         itemID,
		ProjectID:      projectID,
		VersionNo:      7,
		ContentMeta:    "",
		SizeBytes:      1234,
		ChecksumSHA256: "checksum",
		Encoding:       "utf-8",
		ChangeSummary:  "从 Workbench Doc 发布",
		CreatedBy:      createdBy,
		CreatedAt:      createdAt,
	})

	if resp.ID != revisionID.String() || resp.ItemID != itemID.String() || resp.ProjectID != projectID.String() || resp.VersionNo != 7 {
		t.Fatalf("identity fields not preserved: %+v", resp)
	}
	if string(resp.ContentMeta) != "{}" {
		t.Fatalf("content_meta = %s, want {}", resp.ContentMeta)
	}
	if resp.SizeBytes != 1234 || resp.ChecksumSHA256 != "checksum" || resp.Encoding != "utf-8" {
		t.Fatalf("content fields not preserved: %+v", resp)
	}
	if resp.ChangeSummary != "从 Workbench Doc 发布" || resp.CreatedBy != createdBy.String() || resp.CreatedAt != "2026-06-24T12:00:00Z" {
		t.Fatalf("audit fields not preserved: %+v", resp)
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
