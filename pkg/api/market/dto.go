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

const (
	// AssetActionView opens the full-page asset surface.
	AssetActionView AssetAction = "view"
	// AssetActionFork creates a user-owned derivative asset.
	AssetActionFork AssetAction = "fork"
	// AssetActionReference attaches the asset as a reusable reference.
	AssetActionReference AssetAction = "reference"
	// AssetActionInstall installs the asset into a local workspace or account.
	AssetActionInstall AssetAction = "install"
	// AssetActionRun executes the asset as a runnable unit.
	AssetActionRun AssetAction = "run"
	// AssetActionBorrow borrows the asset into another authoring context.
	AssetActionBorrow AssetAction = "borrow"
	// AssetActionReport reports the asset for moderation.
	AssetActionReport AssetAction = "report"
)

// AssetAction is an operation the Market UI may expose for a listed asset.
type AssetAction string

const (
	// AssetCapabilityVersioned marks assets backed by immutable published snapshots.
	AssetCapabilityVersioned AssetCapability = "versioned"
	// AssetCapabilityPublishable marks assets that may be published into Market.
	AssetCapabilityPublishable AssetCapability = "publishable"
	// AssetCapabilityRunnable marks assets that can be executed directly.
	AssetCapabilityRunnable AssetCapability = "runnable"
	// AssetCapabilityReferenceable marks assets that can be reused by reference.
	AssetCapabilityReferenceable AssetCapability = "referenceable"
	// AssetCapabilityInstallable marks assets that can be installed.
	AssetCapabilityInstallable AssetCapability = "installable"
	// AssetCapabilityHasPublishedSnapshot marks assets currently backed by a public snapshot.
	AssetCapabilityHasPublishedSnapshot AssetCapability = "has_published_snapshot"
)

// AssetCapability describes a durable Market asset trait, separate from the current user action list.
type AssetCapability string

// ErrorResponse is the standard error envelope used by Market handlers.
type ErrorResponse struct {
	Error string `json:"error"`
}

// AssetSort selects the ordering of Market assets.
type AssetSort string

const (
	// AssetSortUpdated orders by updated_at descending (default, "newest").
	AssetSortUpdated AssetSort = "updated_at"
	// AssetSortCreated orders by created_at ascending ("earliest" by creation).
	AssetSortCreated AssetSort = "created_at"
	// AssetSortName orders by title ascending (alphabetical).
	AssetSortName AssetSort = "name"
)

// ListAssetsFilter is the normalized query for GET /market/assets.
type ListAssetsFilter struct {
	Type     AssetType
	Query    string
	Engine   string    // optional engine filter (diagram / diagram_paradigm)
	Tag      string    // optional tag / category / language facet filter
	Sort     AssetSort // ordering; defaults to updated_at desc
	Page     int
	PageSize int
}

// Asset is the service-layer cross-type community row before JSON formatting.
//
// 富预览（task 202606022000）：在原 id/title/engine/owner/时间之上补 description /
// thumbnail / tags / visibility / icon / category / language 等字段，让前端
// Quick-look 弹窗与类型卡有足够素材渲染，无需逐条二次 fetch。
type Asset struct {
	Kind        AssetType
	ID          string
	Title       string
	Engine      string // diagram / diagram_paradigm
	OwnerID     string
	Description string   // 描述（diagram/doc/codeset/skill/paradigm 通用）
	Summary     string   // 短摘要（diagram 专属，回落 description 首行）
	Thumbnail   string   // diagram 相对 URL：/diagrams/<id>/thumbnail?v=<ts>
	Source      string   // diagram DSL 源码（前端 GraphRenderer 兜底渲染用）
	SourceKind  string   // diagram: builtin / user / ai_generated
	Tags        []string // diagram / doc tag 列表
	Visibility  string   // codeset / skill / paradigm 可见性
	Icon        string   // skill lucide 图标名
	Color       string   // skill tailwind 色键
	Category    string   // skill 分类
	Namespace   string   // skill 命名空间
	Language    string   // codeset 语言
	UpdatedAt   time.Time
	CreatedAt   time.Time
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
	Kind         string            `json:"kind"`
	ID           string            `json:"id"`
	Title        string            `json:"title"`
	Engine       string            `json:"engine,omitempty"`
	OwnerID      string            `json:"owner_id"`
	Actions      []AssetAction     `json:"actions"`
	Capabilities []AssetCapability `json:"capabilities"`
	Description  string            `json:"description,omitempty"`
	Summary      string            `json:"summary,omitempty"`
	Thumbnail    string            `json:"thumbnail,omitempty"`
	Source       string            `json:"source,omitempty"`
	SourceKind   string            `json:"source_kind,omitempty"`
	Tags         []string          `json:"tags,omitempty"`
	Visibility   string            `json:"visibility,omitempty"`
	Icon         string            `json:"icon,omitempty"`
	Color        string            `json:"color,omitempty"`
	Category     string            `json:"category,omitempty"`
	Namespace    string            `json:"namespace,omitempty"`
	Language     string            `json:"language,omitempty"`
	UpdatedAt    string            `json:"updated_at"`
	CreatedAt    string            `json:"created_at"`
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
		Kind:         string(item.Kind),
		ID:           item.ID,
		Title:        item.Title,
		Engine:       item.Engine,
		OwnerID:      item.OwnerID,
		Actions:      marketAssetActions(item.Kind),
		Capabilities: marketAssetCapabilities(item.Kind),
		Description:  item.Description,
		Summary:      item.Summary,
		Thumbnail:    item.Thumbnail,
		Source:       item.Source,
		SourceKind:   item.SourceKind,
		Tags:         item.Tags,
		Visibility:   item.Visibility,
		Icon:         item.Icon,
		Color:        item.Color,
		Category:     item.Category,
		Namespace:    item.Namespace,
		Language:     item.Language,
		UpdatedAt:    item.UpdatedAt.UTC().Format(time.RFC3339),
		CreatedAt:    item.CreatedAt.UTC().Format(time.RFC3339),
	}
}

func marketAssetActions(kind AssetType) []AssetAction {
	switch kind {
	case AssetTypeDiagram, AssetTypeDoc:
		return []AssetAction{AssetActionView, AssetActionFork}
	case AssetTypeDiagramParadigm:
		return []AssetAction{AssetActionView, AssetActionFork, AssetActionBorrow, AssetActionReference}
	default:
		return []AssetAction{AssetActionView}
	}
}

func marketAssetCapabilities(kind AssetType) []AssetCapability {
	switch kind {
	case AssetTypeDiagram, AssetTypeDoc:
		return []AssetCapability{AssetCapabilityVersioned, AssetCapabilityHasPublishedSnapshot}
	case AssetTypeDiagramParadigm:
		return []AssetCapability{AssetCapabilityVersioned, AssetCapabilityReferenceable, AssetCapabilityHasPublishedSnapshot}
	default:
		return []AssetCapability{}
	}
}
