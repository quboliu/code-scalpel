// Package market exposes the community-wide public asset browser (Market).
// It aggregates published/public assets across all users for all supported
// asset types: codeset, diagram, document, skill.
//
// TODO(market): fork/reference + paradigm 类型 待 Phase A 合并后补
package market

import "time"

const (
	// AssetTypeAll matches any kind.
	AssetTypeAll AssetType = "all"
	// AssetTypeCodeset matches public code projects.
	AssetTypeCodeset AssetType = "codeset"
	// AssetTypeDiagram matches published diagram sets.
	AssetTypeDiagram AssetType = "diagram"
	// AssetTypeDoc matches published documents.
	AssetTypeDoc AssetType = "doc"
	// AssetTypeSkill matches public / system skills.
	AssetTypeSkill AssetType = "skill"
	// AssetTypeDiagramParadigm matches public diagram paradigms.
	// ADR 0014 §一 Slice 4 Market + fork。
	AssetTypeDiagramParadigm AssetType = "diagram_paradigm"
)

// AssetType selects which creative asset type Market should list.
type AssetType string

// ErrorResponse is the standard error envelope used by Market handlers.
type ErrorResponse struct {
	Error string `json:"error"`
}

// ListAssetsFilter is the normalized query for GET /market/assets.
type ListAssetsFilter struct {
	Type     AssetType
	Query    string
	Page     int
	PageSize int
}

// Asset is the service-layer cross-type community row before JSON formatting.
type Asset struct {
	Kind      AssetType
	ID        string
	Title     string
	Engine    string // diagram only
	OwnerID   string
	UpdatedAt time.Time
	CreatedAt time.Time
}

// ListAssetsResult is the service-layer paginated result.
type ListAssetsResult struct {
	Items    []Asset
	Total    int64
	Page     int
	PageSize int
}

// AssetResponse is one Market list item returned by the API.
type AssetResponse struct {
	Kind      string `json:"kind"`
	ID        string `json:"id"`
	Title     string `json:"title"`
	Engine    string `json:"engine,omitempty"`
	OwnerID   string `json:"owner_id"`
	UpdatedAt string `json:"updated_at"`
	CreatedAt string `json:"created_at"`
}

// ListAssetsResponse paginates Market assets.
type ListAssetsResponse struct {
	Items    []AssetResponse `json:"items"`
	Total    int64           `json:"total"`
	Page     int             `json:"page"`
	PageSize int             `json:"page_size"`
}

func toAssetResponse(item Asset) AssetResponse {
	return AssetResponse{
		Kind:      string(item.Kind),
		ID:        item.ID,
		Title:     item.Title,
		Engine:    item.Engine,
		OwnerID:   item.OwnerID,
		UpdatedAt: item.UpdatedAt.UTC().Format(time.RFC3339),
		CreatedAt: item.CreatedAt.UTC().Format(time.RFC3339),
	}
}
