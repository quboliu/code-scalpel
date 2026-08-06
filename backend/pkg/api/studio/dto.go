// Package studio exposes the owner-scoped cross-type creative asset list.
package studio

import (
	"time"

	"github.com/google/uuid"
)

const (
	AssetTypeAll     AssetType = "all"
	AssetTypeDiagram AssetType = "diagram"
	AssetTypeDoc     AssetType = "doc"

	AssetStatusAll       AssetStatus = "all"
	AssetStatusDraft     AssetStatus = "draft"
	AssetStatusPublished AssetStatus = "published"
)

// AssetType selects which creative asset type Studio should list.
type AssetType string

// AssetStatus selects published state derived from the type-specific publish pointer.
type AssetStatus string

// ErrorResponse is the standard error envelope used by Studio handlers.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

// ListAssetsFilter is the normalized query for GET /studio/assets.
type ListAssetsFilter struct {
	Type   AssetType
	Status AssetStatus
	Query  string
	// LabelID, when non-nil, restricts results to assets carrying that label
	// (owner-scoped). uuid.Nil means "no label filter".
	LabelID  uuid.UUID
	Page     int
	PageSize int
}

// Asset is the service-layer cross-type row before JSON formatting.
type Asset struct {
	Kind                  AssetType
	ID                    string
	Title                 string
	Engine                string
	Status                AssetStatus
	HasUnpublishedChanges bool
	LabelIDs              []string
	UpdatedAt             time.Time
	CreatedAt             time.Time
}

// ListAssetsResult is the service-layer paginated result.
type ListAssetsResult struct {
	Items    []Asset
	Total    int64
	Page     int
	PageSize int
}

// AssetResponse is one Studio list item.
type AssetResponse struct {
	Kind                  string   `json:"kind"`
	ID                    string   `json:"id"`
	Title                 string   `json:"title"`
	Engine                string   `json:"engine,omitempty"`
	Status                string   `json:"status"`
	HasUnpublishedChanges bool     `json:"has_unpublished_changes"`
	LabelIDs              []string `json:"label_ids"`
	UpdatedAt             string   `json:"updated_at"`
	CreatedAt             string   `json:"created_at"`
}

// ListAssetsResponse paginates Studio assets.
type ListAssetsResponse struct {
	Items    []AssetResponse `json:"items"`
	Total    int64           `json:"total"`
	Page     int             `json:"page"`
	PageSize int             `json:"page_size"`
}

func toAssetResponse(item Asset) AssetResponse {
	labelIDs := item.LabelIDs
	if labelIDs == nil {
		labelIDs = []string{}
	}
	return AssetResponse{
		Kind:                  string(item.Kind),
		ID:                    item.ID,
		Title:                 item.Title,
		Engine:                item.Engine,
		Status:                string(item.Status),
		HasUnpublishedChanges: item.HasUnpublishedChanges,
		LabelIDs:              labelIDs,
		UpdatedAt:             item.UpdatedAt.UTC().Format(time.RFC3339),
		CreatedAt:             item.CreatedAt.UTC().Format(time.RFC3339),
	}
}
