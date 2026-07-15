package paradigm

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// CreateParadigmRequest is the user-authored paradigm input. Ownership,
// visibility, origin, edit state, and source metadata are server controlled.
type CreateParadigmRequest struct {
	TargetKind    models.ParadigmTargetKind `json:"target_kind" binding:"required"`
	Title         string                    `json:"title" binding:"required"`
	Summary       string                    `json:"summary"`
	BodyMarkdown  string                    `json:"body_markdown"`
	Engine        *string                   `json:"engine"`
	Applicability string                    `json:"applicability"`
}

// UpdateParadigmRequest is an intentionally narrow patch. Pointer fields keep
// omitted values distinct from explicit empty-string updates.
type UpdateParadigmRequest struct {
	Title         *string `json:"title"`
	Summary       *string `json:"summary"`
	BodyMarkdown  *string `json:"body_markdown"`
	Applicability *string `json:"applicability"`
}

// FreezeVersionRequest freezes the current body and attaches an optional
// human-readable label.
type FreezeVersionRequest struct {
	Label string `json:"label"`
}

// CreateLinkRequest creates one polymorphic asset link. Empty link_origin is
// interpreted as manual by the service.
type CreateLinkRequest struct {
	AssetKind  models.ParadigmAssetKind  `json:"asset_kind" binding:"required"`
	AssetID    string                    `json:"asset_id" binding:"required,uuid"`
	LinkOrigin models.ParadigmLinkOrigin `json:"link_origin"`
}

// ParadigmListFilter contains the two S1 list filters. Empty values mean no
// filter.
type ParadigmListFilter struct {
	TargetKind models.ParadigmTargetKind
	Origin     models.ParadigmOrigin
}

// ErrorResponse is the API's standard compact error envelope.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

// ParadigmResponse is the wire representation of a paradigm identity row.
// SourceMeta is emitted as JSON rather than as an encoded JSON string.
type ParadigmResponse struct {
	ID                 string                    `json:"id"`
	OwnerID            string                    `json:"owner_id"`
	Visibility         models.ParadigmVisibility `json:"visibility"`
	TargetKind         models.ParadigmTargetKind `json:"target_kind"`
	Origin             models.ParadigmOrigin     `json:"origin"`
	Title              string                    `json:"title"`
	Summary            string                    `json:"summary"`
	BodyMarkdown       string                    `json:"body_markdown"`
	Engine             *string                   `json:"engine"`
	Applicability      string                    `json:"applicability"`
	UserEdited         bool                      `json:"user_edited"`
	ForkedFrom         *string                   `json:"forked_from"`
	PublishedVersionID *string                   `json:"published_version_id"`
	SourceMeta         json.RawMessage           `json:"source_meta"`
	CreatedAt          string                    `json:"created_at"`
	UpdatedAt          string                    `json:"updated_at"`
}

// ParadigmVersionResponse is the wire representation of a frozen version.
type ParadigmVersionResponse struct {
	ID           string `json:"id"`
	ParadigmID   string `json:"paradigm_id"`
	VersionNo    int    `json:"version_no"`
	BodyMarkdown string `json:"body_markdown"`
	Label        string `json:"label"`
	CreatedBy    string `json:"created_by"`
	CreatedAt    string `json:"created_at"`
}

// ParadigmAssetLinkResponse is the wire representation of a bi-link.
type ParadigmAssetLinkResponse struct {
	ID         string                    `json:"id"`
	ParadigmID string                    `json:"paradigm_id"`
	AssetKind  models.ParadigmAssetKind  `json:"asset_kind"`
	AssetID    string                    `json:"asset_id"`
	LinkOrigin models.ParadigmLinkOrigin `json:"link_origin"`
	CreatedBy  string                    `json:"created_by"`
	CreatedAt  string                    `json:"created_at"`
}

type ListParadigmsResponse struct {
	Paradigms []ParadigmResponse `json:"paradigms"`
	Total     int                `json:"total"`
}

// ParadigmExtractionResponse exposes the latest extraction lifecycle state for
// one asset. Error is absent unless the persisted job recorded one.
type ParadigmExtractionResponse struct {
	Status models.ParadigmExtractionJobStatus `json:"status"`
	Error  string                             `json:"error,omitempty"`
}

// ListParadigmsByAssetResponse keeps the existing list payload and adds the
// latest extraction state. Extraction is intentionally not omitempty: assets
// without a job (including S2-excluded codesets) must encode it as null.
type ListParadigmsByAssetResponse struct {
	Paradigms  []ParadigmResponse          `json:"paradigms"`
	Total      int                         `json:"total"`
	Extraction *ParadigmExtractionResponse `json:"extraction"`
}

type ListParadigmVersionsResponse struct {
	Versions []ParadigmVersionResponse `json:"versions"`
	Total    int                       `json:"total"`
}

type ListParadigmLinksResponse struct {
	Links []ParadigmAssetLinkResponse `json:"links"`
	Total int                         `json:"total"`
}

func toParadigmResponse(row *models.Paradigm) ParadigmResponse {
	meta := json.RawMessage(row.SourceMeta)
	if !json.Valid(meta) {
		meta = json.RawMessage("{}")
	}
	return ParadigmResponse{
		ID:                 row.ID.String(),
		OwnerID:            row.OwnerID.String(),
		Visibility:         row.Visibility,
		TargetKind:         row.TargetKind,
		Origin:             row.Origin,
		Title:              row.Title,
		Summary:            row.Summary,
		BodyMarkdown:       row.BodyMarkdown,
		Engine:             row.Engine,
		Applicability:      row.Applicability,
		UserEdited:         row.UserEdited,
		ForkedFrom:         uuidStringPointer(row.ForkedFrom),
		PublishedVersionID: uuidStringPointer(row.PublishedVersionID),
		SourceMeta:         meta,
		CreatedAt:          formatTime(row.CreatedAt),
		UpdatedAt:          formatTime(row.UpdatedAt),
	}
}

func toParadigmResponses(rows []models.Paradigm) []ParadigmResponse {
	out := make([]ParadigmResponse, 0, len(rows))
	for i := range rows {
		out = append(out, toParadigmResponse(&rows[i]))
	}
	return out
}

func toParadigmVersionResponse(row *models.ParadigmVersion) ParadigmVersionResponse {
	return ParadigmVersionResponse{
		ID:           row.ID.String(),
		ParadigmID:   row.ParadigmID.String(),
		VersionNo:    row.VersionNo,
		BodyMarkdown: row.BodyMarkdown,
		Label:        row.Label,
		CreatedBy:    row.CreatedBy.String(),
		CreatedAt:    formatTime(row.CreatedAt),
	}
}

func toParadigmVersionResponses(rows []models.ParadigmVersion) []ParadigmVersionResponse {
	out := make([]ParadigmVersionResponse, 0, len(rows))
	for i := range rows {
		out = append(out, toParadigmVersionResponse(&rows[i]))
	}
	return out
}

func toParadigmAssetLinkResponse(row *models.ParadigmAssetLink) ParadigmAssetLinkResponse {
	return ParadigmAssetLinkResponse{
		ID:         row.ID.String(),
		ParadigmID: row.ParadigmID.String(),
		AssetKind:  row.AssetKind,
		AssetID:    row.AssetID.String(),
		LinkOrigin: row.LinkOrigin,
		CreatedBy:  row.CreatedBy.String(),
		CreatedAt:  formatTime(row.CreatedAt),
	}
}

func toParadigmAssetLinkResponses(rows []models.ParadigmAssetLink) []ParadigmAssetLinkResponse {
	out := make([]ParadigmAssetLinkResponse, 0, len(rows))
	for i := range rows {
		out = append(out, toParadigmAssetLinkResponse(&rows[i]))
	}
	return out
}

func toParadigmExtractionResponse(row *models.ParadigmExtractionJob) *ParadigmExtractionResponse {
	if row == nil {
		return nil
	}
	return &ParadigmExtractionResponse{
		Status: row.Status,
		Error:  row.Error,
	}
}

func uuidStringPointer(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	value := id.String()
	return &value
}

func formatTime(value time.Time) string {
	if value.IsZero() {
		return ""
	}
	return value.UTC().Format(time.RFC3339)
}
