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
	TargetKind models.ParadigmTargetKind `json:"target_kind" binding:"required"`
	// Origin is deliberately narrow at the public boundary: system is reserved
	// for the extraction pipeline. Empty retains the hand-authored default.
	Origin        models.ParadigmOrigin            `json:"origin"`
	Title         string                           `json:"title" binding:"required"`
	Summary       string                           `json:"summary"`
	BodyMarkdown  string                           `json:"body_markdown"`
	Engine        *string                          `json:"engine"`
	Applicability string                           `json:"applicability"`
	AssetLinks    []CreateParadigmAssetLinkRequest `json:"asset_links"`
	// SourceParadigmIDs is provenance supplied by the fusion draft response.
	// It is retained only for origin=fusion and is never accepted as arbitrary
	// source_meta from the client.
	SourceParadigmIDs []string `json:"source_paradigm_ids"`
}

// CreateParadigmAssetLinkRequest is the bulk-link shape accepted as part of
// paradigm creation. The standalone link endpoint keeps its own asset_id name
// for backwards compatibility; the S5 creation contract uses id.
type CreateParadigmAssetLinkRequest struct {
	AssetKind  models.ParadigmAssetKind  `json:"asset_kind" binding:"required"`
	ID         string                    `json:"id" binding:"required,uuid"`
	LinkOrigin models.ParadigmLinkOrigin `json:"link_origin"`
}

// DraftAssetReference identifies one owner-scoped source asset for a hand
// authored draft. Explicit asset_kind avoids probing every asset table.
type DraftAssetReference struct {
	AssetKind models.ParadigmAssetKind `json:"asset_kind" binding:"required"`
	ID        string                   `json:"id" binding:"required,uuid"`
}

type CreateParadigmDraftRequest struct {
	TargetKind      models.ParadigmTargetKind `json:"target_kind" binding:"required"`
	SourceAssetRefs []DraftAssetReference     `json:"source_asset_refs"`
	Intent          string                    `json:"intent"`
	Engine          *string                   `json:"engine"`
}

type CreateFusionDraftRequest struct {
	ParadigmIDs []string `json:"paradigm_ids" binding:"required"`
}

// ParadigmDraftResponse is deliberately persistence-free. Engine is included
// only for diagram drafts so callers can carry the inherited hard dimension
// into the subsequent Create request.
type ParadigmDraftResponse struct {
	Title         string  `json:"title"`
	Summary       string  `json:"summary"`
	BodyMarkdown  string  `json:"body_markdown"`
	Applicability string  `json:"applicability"`
	Engine        *string `json:"engine,omitempty"`
}

type FusionParadigmDraftResponse struct {
	ParadigmDraftResponse
	SourceParadigmIDs   []string              `json:"source_paradigm_ids"`
	InheritedAssetLinks []DraftAssetReference `json:"inherited_asset_links"`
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
