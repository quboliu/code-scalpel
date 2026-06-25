package doccreation

import (
	"encoding/json"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type SaveProposalDiagramAssetRequest struct {
	DiagramIndex int      `json:"diagram_index"`
	Name         string   `json:"name"`
	Description  string   `json:"description"`
	Tags         []string `json:"tags"`
}

type ProposalDiagramBlockResponse struct {
	Index        int    `json:"index"`
	Title        string `json:"title"`
	Engine       string `json:"engine"`
	Source       string `json:"source"`
	DiagramSetID string `json:"diagram_set_id,omitempty"`
}

type DiagramAssetResponse struct {
	ID                    string                    `json:"id"`
	Name                  string                    `json:"name"`
	Engine                string                    `json:"engine"`
	Source                string                    `json:"source"`
	Description           string                    `json:"description,omitempty"`
	Thumbnail             string                    `json:"thumbnail,omitempty"`
	ThumbnailStatus       string                    `json:"thumbnail_status,omitempty"`
	Author                string                    `json:"author,omitempty"`
	SourceKind            string                    `json:"source_kind"`
	Visibility            string                    `json:"visibility"`
	LatestVersionNo       int                       `json:"latest_version_no"`
	PublishedVersionID    *string                   `json:"published_version_id"`
	HasUnpublishedChanges bool                      `json:"has_unpublished_changes"`
	CanEdit               bool                      `json:"can_edit"`
	ForkedFromID          *string                   `json:"forked_from_id,omitempty"`
	Tags                  []DiagramAssetTagResponse `json:"tags"`
	CreatedAt             string                    `json:"created_at"`
	UpdatedAt             string                    `json:"updated_at"`
}

type DiagramAssetTagResponse struct {
	Namespace string  `json:"namespace"`
	Tag       string  `json:"tag"`
	Weight    float32 `json:"weight"`
	Locked    bool    `json:"locked"`
}

type DiagramAssetVersionResponse struct {
	ID                string          `json:"id"`
	DiagramSetID      string          `json:"diagram_set_id"`
	VersionNo         int             `json:"version_no"`
	Title             string          `json:"title,omitempty"`
	SystemPrompt      string          `json:"system_prompt"`
	InstructionPrompt string          `json:"instruction_prompt"`
	ContentSchema     json.RawMessage `json:"content_schema"`
	TemplateBody      string          `json:"template_body"`
	ContentJSON       json.RawMessage `json:"content_json,omitempty"`
	ThemeConfig       json.RawMessage `json:"theme_config"`
	ValidationRules   json.RawMessage `json:"validation_rules"`
	IsDefault         bool            `json:"is_default"`
	CreatedBy         *string         `json:"created_by,omitempty"`
	CreatedAt         string          `json:"created_at"`
}

type SaveProposalDiagramAssetResponse struct {
	Proposal          DocumentChangeProposalResponse `json:"proposal"`
	DiagramSet        DiagramAssetResponse           `json:"diagram_set"`
	DiagramSetVersion DiagramAssetVersionResponse    `json:"diagram_set_version"`
	DiagramBlock      ProposalDiagramBlockResponse   `json:"diagram_block"`
}

func toDiagramAssetResponse(d *models.DiagramSet) DiagramAssetResponse {
	tags := make([]DiagramAssetTagResponse, 0, len(d.Tags))
	for _, tag := range d.Tags {
		tags = append(tags, DiagramAssetTagResponse{
			Namespace: string(tag.Namespace),
			Tag:       tag.Tag,
			Weight:    tag.Weight,
			Locked:    tag.Locked,
		})
	}

	thumbnailURL := ""
	if d.ThumbnailStatus == models.ThumbnailReady && d.Thumbnail != "" {
		thumbnailURL = fmt.Sprintf("/diagrams/%s/thumbnail?v=%d", d.ID.String(), d.UpdatedAt.Unix())
	}

	var publishedVersionID *string
	if d.PublishedVersionID != nil {
		value := d.PublishedVersionID.String()
		publishedVersionID = &value
	}
	var forkedFromID *string
	if d.ForkedFromID != nil {
		value := d.ForkedFromID.String()
		forkedFromID = &value
	}

	return DiagramAssetResponse{
		ID:                    d.ID.String(),
		Name:                  d.Name,
		Engine:                d.Engine,
		Source:                d.Source,
		Description:           d.Description,
		Thumbnail:             thumbnailURL,
		ThumbnailStatus:       string(d.ThumbnailStatus),
		Author:                d.Author,
		SourceKind:            string(d.SourceKind),
		Visibility:            string(d.Visibility),
		LatestVersionNo:       d.LatestVersionNo,
		PublishedVersionID:    publishedVersionID,
		HasUnpublishedChanges: d.HasUnpublishedChanges,
		ForkedFromID:          forkedFromID,
		Tags:                  tags,
		CreatedAt:             formatTime(d.CreatedAt),
		UpdatedAt:             formatTime(d.UpdatedAt),
	}
}

func toDiagramAssetVersionResponse(v models.DiagramSetVersion) DiagramAssetVersionResponse {
	resp := DiagramAssetVersionResponse{
		ID:                v.ID.String(),
		DiagramSetID:      v.DiagramSetID.String(),
		VersionNo:         v.VersionNo,
		Title:             v.Title,
		SystemPrompt:      v.SystemPrompt,
		InstructionPrompt: v.InstructionPrompt,
		ContentSchema:     rawOrDefault(v.ContentSchema, "{}"),
		TemplateBody:      v.TemplateBody,
		ThemeConfig:       rawOrDefault(v.ThemeConfig, "{}"),
		ValidationRules:   rawOrDefault(v.ValidationRules, "{}"),
		IsDefault:         v.IsDefault,
		CreatedAt:         formatTime(v.CreatedAt),
	}
	if v.ContentJSON != nil {
		resp.ContentJSON = json.RawMessage(*v.ContentJSON)
	}
	if v.CreatedBy != nil {
		value := v.CreatedBy.String()
		resp.CreatedBy = &value
	}
	return resp
}
