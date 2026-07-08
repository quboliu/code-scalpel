package market

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

// Handler binds Market service methods to gin routes.
type Handler struct {
	service *Service
}

// NewHandler creates a Market handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes installs /market routes under the given group.
// 社区浏览需登录（authMiddleware）；资产可见性已由服务层的 public 谓词保证。
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	g := rg.Group("/market")
	g.Use(authMiddleware)
	{
		g.GET("/assets", h.ListAssets)
	}
}

// ListAssets handles GET /market/assets.
//
// Query params:
//
//	type       = all | codeset | diagram | doc | skill | diagram_paradigm  (default: all)
//	q          = title substring search
//	engine     = engine filter (diagram / diagram_paradigm)
//	tag        = facet filter (diagram/doc tag, skill category, codeset language)
//	sort       = updated_at | created_at | name (default: updated_at)
//	page       = page number (default: 1)
//	page_size  = items per page (default: 30, max: 100)
func (h *Handler) ListAssets(c *gin.Context) {
	assetType, ok := parseAssetType(c.DefaultQuery("type", string(AssetTypeAll)))
	if !ok {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid type. Use all, codeset, diagram, doc, skill, or diagram_paradigm."})
		return
	}

	result, err := h.service.ListAssets(ListAssetsFilter{
		Type:     assetType,
		Query:    c.Query("q"),
		Engine:   c.Query("engine"),
		Tag:      c.Query("tag"),
		Sort:     parseAssetSort(c.Query("sort")),
		Page:     parsePositiveQueryInt(c.Query("page"), 1),
		PageSize: parsePositiveQueryInt(c.Query("page_size"), 30),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list market assets"})
		return
	}

	items := make([]AssetResponse, len(result.Items))
	for i := range result.Items {
		items[i] = h.service.ToAssetResponse(result.Items[i])
	}
	c.JSON(http.StatusOK, ListAssetsResponse{
		Items:    items,
		Total:    result.Total,
		Page:     result.Page,
		PageSize: result.PageSize,
	})
}

func parseAssetType(raw string) (AssetType, bool) {
	switch AssetType(strings.TrimSpace(raw)) {
	case "", AssetTypeAll:
		return AssetTypeAll, true
	case AssetTypeCodeset:
		return AssetTypeCodeset, true
	case AssetTypeDiagram:
		return AssetTypeDiagram, true
	case AssetTypeDoc:
		return AssetTypeDoc, true
	case AssetTypeSkill:
		return AssetTypeSkill, true
	case AssetTypeDiagramParadigm:
		return AssetTypeDiagramParadigm, true
	default:
		return "", false
	}
}

func parseAssetSort(raw string) AssetSort {
	switch AssetSort(strings.TrimSpace(raw)) {
	case AssetSortCreated:
		return AssetSortCreated
	case AssetSortName:
		return AssetSortName
	default:
		return AssetSortUpdated
	}
}

func parsePositiveQueryInt(raw string, fallback int) int {
	if raw == "" {
		return fallback
	}
	var value int
	if n, _ := parseInt(raw); n > 0 {
		return n
	}
	_ = value
	return fallback
}

func parseInt(s string) (int, bool) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, false
	}
	n := 0
	for _, ch := range s {
		if ch < '0' || ch > '9' {
			return 0, false
		}
		n = n*10 + int(ch-'0')
	}
	return n, true
}
