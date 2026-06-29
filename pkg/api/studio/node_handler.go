package studio

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// NodeHandler binds Studio workspace-tree service methods to gin routes.
type NodeHandler struct {
	service *NodeService
}

// NewNodeHandler creates a Studio tree handler.
func NewNodeHandler(service *NodeService) *NodeHandler {
	return &NodeHandler{service: service}
}

// RegisterRoutes installs the /studio tree routes under the given group.
func (h *NodeHandler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	g := rg.Group("/studio")
	g.Use(authMiddleware)
	{
		g.GET("/nodes", h.ListNodes)
		g.POST("/folders", h.CreateFolder)
		g.POST("/drafts", h.CreateDraft)
		g.PATCH("/nodes/:id", h.UpdateNode)
		g.DELETE("/nodes/:id", h.DeleteNode)
	}
}

// ListNodes handles GET /studio/nodes.
func (h *NodeHandler) ListNodes(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	nodes, err := h.service.ListNodes(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list studio nodes"})
		return
	}

	items := make([]NodeResponse, len(nodes))
	for i := range nodes {
		items[i] = toNodeResponse(&nodes[i])
	}
	c.JSON(http.StatusOK, ListNodesResponse{Nodes: items})
}

// CreateFolder handles POST /studio/folders.
func (h *NodeHandler) CreateFolder(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	var req CreateFolderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	node, err := h.service.CreateFolder(userID, req)
	if err != nil {
		h.writeServiceError(c, err)
		return
	}
	c.JSON(http.StatusCreated, toNodeResponse(node))
}

// CreateDraft handles POST /studio/drafts.
func (h *NodeHandler) CreateDraft(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	var req CreateDraftRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	node, err := h.service.CreateDraft(userID, req)
	if err != nil {
		h.writeServiceError(c, err)
		return
	}
	c.JSON(http.StatusCreated, toNodeResponse(node))
}

// UpdateNode handles PATCH /studio/nodes/:id.
func (h *NodeHandler) UpdateNode(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	nodeID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid node ID"})
		return
	}

	var req UpdateNodeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	node, err := h.service.UpdateNode(userID, nodeID, req)
	if err != nil {
		h.writeServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, toNodeResponse(node))
}

// DeleteNode handles DELETE /studio/nodes/:id.
func (h *NodeHandler) DeleteNode(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	nodeID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid node ID"})
		return
	}

	deleteRef := c.Query("delete_ref") == "true"

	if err := h.service.DeleteNode(userID, nodeID, deleteRef); err != nil {
		h.writeServiceError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

// writeServiceError maps NodeService domain errors to HTTP responses, mirroring
// the doccollection handler's error envelope.
func (h *NodeHandler) writeServiceError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNodeNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Studio node not found"})
	case errors.Is(err, ErrInvalidParent):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid parent: must be an owned folder"})
	case errors.Is(err, ErrCycle):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Reparent would create a cycle"})
	case errors.Is(err, ErrEngineRequired):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "engine is required for diagram drafts"})
	case errors.Is(err, ErrFolderNotEmpty):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Folder is not empty"})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Studio node operation failed"})
	}
}
