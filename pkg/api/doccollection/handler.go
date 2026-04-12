package doccollection

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles document collection HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a new document collection handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// ListCollections handles GET /document-collections.
func (h *Handler) ListCollections(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	collections, err := h.service.ListCollections(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list document collections"})
		return
	}

	responses := make([]CollectionResponse, len(collections))
	for i := range collections {
		responses[i] = ToCollectionResponse(&collections[i])
	}
	c.JSON(http.StatusOK, ListCollectionsResponse{
		Collections: responses,
		Total:       int64(len(responses)),
	})
}

// CreateCollection handles POST /document-collections.
func (h *Handler) CreateCollection(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	var req CreateCollectionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	collection, err := h.service.CreateCollection(userID, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrSlugConflict):
			c.JSON(http.StatusConflict, ErrorResponse{Error: "Failed to allocate unique slug"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to create document collection"})
		}
		return
	}

	c.JSON(http.StatusCreated, ToCollectionResponse(collection))
}

// GetCollection handles GET /document-collections/:id.
func (h *Handler) GetCollection(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	collectionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid collection ID"})
		return
	}

	collection, err := h.service.GetCollection(collectionID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrCollectionNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document collection not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get document collection"})
		}
		return
	}

	c.JSON(http.StatusOK, ToCollectionResponse(collection))
}

// UpdateCollection handles PATCH /document-collections/:id.
func (h *Handler) UpdateCollection(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	collectionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid collection ID"})
		return
	}

	var req UpdateCollectionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	collection, err := h.service.UpdateCollection(collectionID, userID, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrCollectionNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document collection not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to update document collection"})
		}
		return
	}

	c.JSON(http.StatusOK, ToCollectionResponse(collection))
}

// DeleteCollection handles DELETE /document-collections/:id.
func (h *Handler) DeleteCollection(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	collectionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid collection ID"})
		return
	}

	if err := h.service.DeleteCollection(collectionID, userID); err != nil {
		switch {
		case errors.Is(err, ErrCollectionNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document collection not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to delete document collection"})
		}
		return
	}

	c.Status(http.StatusNoContent)
}

// ListDocuments handles GET /document-collections/:id/documents.
func (h *Handler) ListDocuments(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	collectionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid collection ID"})
		return
	}

	tag := c.Query("tag")
	docs, err := h.service.ListDocuments(collectionID, userID, tag)
	if err != nil {
		switch {
		case errors.Is(err, ErrCollectionNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document collection not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list documents"})
		}
		return
	}

	responses := make([]DocumentResponse, len(docs))
	for i := range docs {
		responses[i] = ToDocumentResponse(&docs[i])
	}
	c.JSON(http.StatusOK, ListDocumentsResponse{
		Documents: responses,
		Total:     int64(len(responses)),
	})
}

// ListTags handles GET /document-collections/:id/tags.
func (h *Handler) ListTags(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	collectionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid collection ID"})
		return
	}

	tags, err := h.service.ListTags(collectionID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrCollectionNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document collection not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list tags"})
		}
		return
	}

	c.JSON(http.StatusOK, ListTagsResponse{Tags: tags, Total: len(tags)})
}

// CreateDocument handles POST /document-collections/:id/documents.
func (h *Handler) CreateDocument(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	collectionID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid collection ID"})
		return
	}

	var req CreateDocumentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	doc, err := h.service.CreateDocument(collectionID, userID, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrCollectionNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document collection not found"})
		case errors.Is(err, ErrInvalidParent):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid parent document"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to create document"})
		}
		return
	}

	c.JSON(http.StatusCreated, ToDocumentResponse(doc))
}

// GetDocument handles GET /documents/:id.
func (h *Handler) GetDocument(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	documentID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid document ID"})
		return
	}

	doc, err := h.service.GetDocument(documentID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrDocumentNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to get document"})
		}
		return
	}

	c.JSON(http.StatusOK, ToDocumentResponse(doc))
}

// UpdateDocument handles PATCH /documents/:id.
func (h *Handler) UpdateDocument(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	documentID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid document ID"})
		return
	}

	var req UpdateDocumentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	doc, err := h.service.UpdateDocument(documentID, userID, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrDocumentNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to update document"})
		}
		return
	}

	c.JSON(http.StatusOK, ToDocumentResponse(doc))
}

// DeleteDocument handles DELETE /documents/:id.
func (h *Handler) DeleteDocument(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	documentID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid document ID"})
		return
	}

	if err := h.service.DeleteDocument(documentID, userID); err != nil {
		switch {
		case errors.Is(err, ErrDocumentNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document not found"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to delete document"})
		}
		return
	}

	c.Status(http.StatusNoContent)
}

// ListExtractionWorkflows handles GET /document-extraction-workflows.
// Returns the inventory of predefined doc-analysis agents (structure /
// format / reasoning) for the agent workbench. The list mirrors what
// RunExtraction will execute, so the workbench shows ground-truth.
func (h *Handler) ListExtractionWorkflows(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	workflows := h.service.ListExtractionWorkflows()
	c.JSON(http.StatusOK, ListExtractionWorkflowsResponse{
		Workflows: workflows,
		Total:     len(workflows),
	})
}

// RunExtraction handles POST /documents/:id/extract.
// Triggers one of the predefined agent workflows (structure / format /
// reasoning) against the document body and stores the result in the
// matching attachments slot. Currently a stub: until the LLM agent loop
// is wired, the service generates a placeholder markdown that documents
// what the workflow WILL produce.
func (h *Handler) RunExtraction(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	documentID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid document ID"})
		return
	}

	var req RunExtractionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}

	doc, err := h.service.RunExtraction(documentID, userID, req.Type)
	if err != nil {
		switch {
		case errors.Is(err, ErrDocumentNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Document not found"})
		case errors.Is(err, ErrInvalidExtractionType):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid extraction type — must be structure / format / reasoning"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to run extraction"})
		}
		return
	}

	c.JSON(http.StatusOK, ToDocumentResponse(doc))
}

// RegisterRoutes registers document collection routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	collections := rg.Group("/document-collections")
	collections.Use(authMiddleware)
	{
		collections.GET("", h.ListCollections)
		collections.POST("", h.CreateCollection)
		collections.GET("/:id", h.GetCollection)
		collections.PATCH("/:id", h.UpdateCollection)
		collections.DELETE("/:id", h.DeleteCollection)
		collections.GET("/:id/documents", h.ListDocuments)
		collections.POST("/:id/documents", h.CreateDocument)
		collections.GET("/:id/tags", h.ListTags)
	}

	documents := rg.Group("/documents")
	documents.Use(authMiddleware)
	{
		documents.GET("/:id", h.GetDocument)
		documents.PATCH("/:id", h.UpdateDocument)
		documents.DELETE("/:id", h.DeleteDocument)
		documents.POST("/:id/extract", h.RunExtraction)
	}

	// Inventory of doc-analysis agents shown on the agent workbench.
	rg.GET("/document-extraction-workflows", authMiddleware, h.ListExtractionWorkflows)
}
