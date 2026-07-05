package graph

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// GetGraphSchema handles graph schema introspection for the explorer.
func (h *Handler) GetGraphSchema(c *gin.Context) {
	projectID, userID, ok := h.resolveGraphExplorerProject(c)
	if !ok {
		return
	}
	resp, err := h.service.GetGraphSchema(c.Request.Context(), projectID, userID)
	if err != nil {
		writeGraphExplorerError(c, err, "Failed to get graph schema")
		return
	}
	c.JSON(http.StatusOK, resp)
}

// GetGraphStatistics handles graph-wide statistics for the explorer.
func (h *Handler) GetGraphStatistics(c *gin.Context) {
	projectID, userID, ok := h.resolveGraphExplorerProject(c)
	if !ok {
		return
	}
	resp, err := h.service.GetGraphStatistics(c.Request.Context(), projectID, userID)
	if err != nil {
		writeGraphExplorerError(c, err, "Failed to get graph statistics")
		return
	}
	c.JSON(http.StatusOK, resp)
}

// SearchGraph handles catalog-like entity search for the explorer.
func (h *Handler) SearchGraph(c *gin.Context) {
	projectID, userID, ok := h.resolveGraphExplorerProject(c)
	if !ok {
		return
	}
	keyword := strings.TrimSpace(c.Query("q"))
	if utf8.RuneCountInString(keyword) < 2 {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "q query parameter must be at least 2 characters"})
		return
	}
	kind := strings.TrimSpace(c.Query("kind"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", strconv.Itoa(graphExplorerDefaultSearchLimit)))
	resp, err := h.service.SearchGraphEntities(c.Request.Context(), projectID, userID, keyword, kind, limit)
	if err != nil {
		writeGraphExplorerError(c, err, "Failed to search graph entities")
		return
	}
	c.JSON(http.StatusOK, resp)
}

// GetGraphNeighbors handles bounded one-hop graph expansion.
func (h *Handler) GetGraphNeighbors(c *gin.Context) {
	projectID, userID, ok := h.resolveGraphExplorerProject(c)
	if !ok {
		return
	}
	ids := splitCommaQuery(c.Query("ids"))
	if len(ids) == 0 {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "ids query parameter required"})
		return
	}
	direction := strings.ToLower(strings.TrimSpace(c.DefaultQuery("direction", "both")))
	if direction != "both" && direction != "in" && direction != "out" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "direction must be one of both, in, out"})
		return
	}
	types := splitCommaQuery(c.Query("types"))
	limitPerNode, _ := strconv.Atoi(c.DefaultQuery("limit_per_node", strconv.Itoa(graphExplorerDefaultNeighborLimit)))
	resp, err := h.service.GetGraphNeighbors(c.Request.Context(), projectID, userID, ids, direction, types, limitPerNode)
	if err != nil {
		writeGraphExplorerError(c, err, "Failed to get graph neighbors")
		return
	}
	c.JSON(http.StatusOK, resp)
}

// GetGraphSubgraph handles induced subgraph lookup by entity IDs.
func (h *Handler) GetGraphSubgraph(c *gin.Context) {
	projectID, userID, ok := h.resolveGraphExplorerProject(c)
	if !ok {
		return
	}
	ids := splitCommaQuery(c.Query("ids"))
	if len(ids) == 0 {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "ids query parameter required"})
		return
	}
	resp, err := h.service.GetGraphSubgraph(c.Request.Context(), projectID, userID, ids)
	if err != nil {
		writeGraphExplorerError(c, err, "Failed to get graph subgraph")
		return
	}
	c.JSON(http.StatusOK, resp)
}

// GetGraphCommunityMembers handles community drill-down for the explorer.
func (h *Handler) GetGraphCommunityMembers(c *gin.Context) {
	projectID, userID, ok := h.resolveGraphExplorerProject(c)
	if !ok {
		return
	}
	communityID := strings.TrimSpace(c.Param("communityID"))
	if communityID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "communityID path parameter required"})
		return
	}
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", strconv.Itoa(graphExplorerDefaultMemberLimit)))
	resp, err := h.service.GetGraphCommunityMembers(c.Request.Context(), projectID, userID, communityID, limit)
	if err != nil {
		writeGraphExplorerError(c, err, "Failed to get community members")
		return
	}
	c.JSON(http.StatusOK, resp)
}

// GetGraphAllPaths handles bounded all-paths traversal.
func (h *Handler) GetGraphAllPaths(c *gin.Context) {
	projectID, userID, ok := h.resolveGraphExplorerProject(c)
	if !ok {
		return
	}
	fromID := strings.TrimSpace(c.Query("from"))
	toID := strings.TrimSpace(c.Query("to"))
	if fromID == "" || toID == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "from and to query parameters required"})
		return
	}
	maxDepth, _ := strconv.Atoi(c.DefaultQuery("max_depth", strconv.Itoa(graphExplorerDefaultPathDepth)))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", strconv.Itoa(graphExplorerDefaultPathLimit)))
	resp, err := h.service.GetGraphAllPaths(c.Request.Context(), projectID, userID, fromID, toID, maxDepth, limit)
	if err != nil {
		writeGraphExplorerError(c, err, "Failed to get graph all paths")
		return
	}
	c.JSON(http.StatusOK, resp)
}

func (h *Handler) resolveGraphExplorerProject(c *gin.Context) (uuid.UUID, uuid.UUID, bool) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return uuid.Nil, uuid.Nil, false
	}
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return uuid.Nil, uuid.Nil, false
	}
	return projectID, userID, true
}

func writeGraphExplorerError(c *gin.Context, err error, fallback string) {
	if errors.Is(err, ErrProjectNotFound) {
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
		return
	}
	if errors.Is(err, ErrNotAuthorized) {
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		return
	}
	if errors.Is(err, ErrGraphReadModelNotConfigured) {
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Graph database unavailable"})
		return
	}
	c.JSON(http.StatusInternalServerError, ErrorResponse{Error: fallback})
}

func splitCommaQuery(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	return cleanStringList(strings.Split(raw, ","))
}
