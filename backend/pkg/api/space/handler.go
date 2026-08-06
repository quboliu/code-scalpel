package space

import (
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

type Handler struct {
	service *Service
	// task 202605241047-m2-collab: optional collab service. nil = collab
	// endpoints respond 503 service_unavailable.
	collab *CollabService
}

func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// WithCollab attaches the optional collab service. Returns h for chaining.
// task 202605241047-space-storage-m2-collab.
func (h *Handler) WithCollab(collab *CollabService) *Handler {
	h.collab = collab
	return h
}

func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	// GET /space/my-files — 跨项目列当前用户的 Space 文件（owner-scoped，只读汇聚）。
	// task 202606012100-phase-c-aggregation（Phase C1）。
	// 不挂在 /projects/:id 下，因为这是跨项目端点。
	myFilesGroup := rg.Group("/space")
	myFilesGroup.Use(authMiddleware)
	myFilesGroup.GET("/my-files", h.ListMyFiles)
	// POST /space/my-files/:itemId/promote — 将 Space markdown 文件按需提升为独立 Document。
	// Owner-scoped（只能提升自己的文件）。task 202606012200-phase-c2-promote。
	myFilesGroup.POST("/my-files/:itemId/promote", h.PromoteFile)

	routes := rg.Group("/projects/:id/space")
	routes.Use(authMiddleware)
	routes.GET("/tree", h.GetTree)
	routes.GET("/content", h.GetContent)
	routes.PUT("/content", h.UpdateContent)
	routes.POST("/items", h.CreateItem)
	routes.POST("/upload", h.UploadFile)
	// task 202605240923-m1-T5: presigned-multipart upload (CAS dedup).
	// Two-step protocol: client computes sha256, calls init, optionally
	// PUTs to the presigned URL, then calls complete to materialize the
	// item / revision.
	routes.POST("/upload/init", h.InitUpload)
	routes.POST("/upload/complete", h.CompleteUpload)
	// task 202605241047-m2-collab: collab token endpoint — browser
	// hands the resulting JWT to the Hocuspocus WS sidecar.
	routes.GET("/items/:itemId/collab-token", h.IssueCollabToken)
	// Internal webhook endpoints are not under authMiddleware (they
	// authenticate via X-Internal-Token); register them on a sibling
	// group without the user auth chain.
	internal := rg.Group("/internal/space/collab")
	internal.GET("/snapshot", h.FetchCollabSnapshot)
	internal.POST("/snapshot", h.StoreCollabSnapshot)
	routes.DELETE("/items", h.DeleteItem)
	routes.POST("/items/rename", h.RenameItem)
	routes.GET("/items/:itemId/revisions", h.ListRevisions)
	routes.GET("/profile-card", h.GetProfileCard)
	routes.GET("/profile-card/status", h.GetProfileStatus)
}

// InitUpload is the handler for POST /projects/:id/space/upload/init.
// task 202605240923-m1-T5.
func (h *Handler) InitUpload(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	var req UploadInitRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request", Details: err.Error()})
		return
	}
	resp, err := h.service.InitUpload(c.Request.Context(), projectID, userID, req)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

// CompleteUpload is the handler for POST /projects/:id/space/upload/complete.
// task 202605240923-m1-T5.
func (h *Handler) CompleteUpload(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	var req UploadCompleteRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request", Details: err.Error()})
		return
	}
	resp, err := h.service.CompleteUpload(c.Request.Context(), projectID, userID, req)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

func (h *Handler) DeleteItem(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	var req DeleteItemRequest
	if err := c.ShouldBindQuery(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid query params", Details: err.Error()})
		return
	}
	deletedItems, err := h.service.DeleteItem(c.Request.Context(), projectID, userID, req.Path, req.ExpectedRevisionID)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, DeleteItemResponse{DeletedItems: deletedItems})
}

func (h *Handler) RenameItem(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	var req RenameItemRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	item, changedItems, err := h.service.RenameItem(c.Request.Context(), projectID, userID, req)
	if err != nil {
		h.handleError(c, err)
		return
	}
	out := RenameItemResponse{
		Item:         ToItemResponse(item),
		ChangedItems: changedItems,
		DryRun:       req.DryRun,
	}
	c.JSON(http.StatusOK, out)
}

func (h *Handler) UploadFile(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxSpaceUploadBytes+1024)
	fileHeader, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Missing upload file", Details: err.Error()})
		return
	}
	file, err := fileHeader.Open()
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Cannot open upload file", Details: err.Error()})
		return
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, maxSpaceUploadBytes+1))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Cannot read upload file", Details: err.Error()})
		return
	}
	if len(data) > maxSpaceUploadBytes {
		h.handleError(c, ErrUploadTooLarge)
		return
	}
	filePath := c.PostForm("path")
	if filePath == "" {
		filePath = fileHeader.Filename
	}
	item, rev, err := h.service.UploadFile(c.Request.Context(), projectID, userID, filePath, data, fileHeader.Header.Get("Content-Type"), c.PostForm("visibility"))
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusCreated, contentResponse(item, rev))
}

func (h *Handler) GetTree(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	resp, err := h.service.ListTree(c.Request.Context(), projectID, userID)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

func (h *Handler) CreateItem(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	var req CreateItemRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	item, rev, err := h.service.CreateItem(c.Request.Context(), projectID, userID, req)
	if err != nil {
		h.handleError(c, err)
		return
	}
	content := ""
	revision := (*RevisionResponse)(nil)
	if rev != nil {
		r := ToRevisionResponse(rev)
		revision = &r
		content = rev.ContentText
	}
	c.JSON(http.StatusCreated, SpaceContentResponse{
		Item:      ToItemResponse(item),
		Revision:  revision,
		Content:   content,
		Encoding:  "utf-8",
		Size:      int64(len([]byte(content))),
		LineCount: countLines(content),
		IsBinary:  false,
	})
}

func (h *Handler) GetContent(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	filePath := c.Query("path")
	if filePath == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Missing path"})
		return
	}
	item, rev, err := h.service.GetContent(c.Request.Context(), projectID, userID, filePath)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, contentResponse(item, rev))
}

func (h *Handler) UpdateContent(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	filePath := c.Query("path")
	if filePath == "" {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Missing path"})
		return
	}
	var req UpdateContentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	item, rev, err := h.service.UpdateContent(c.Request.Context(), projectID, userID, filePath, req)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, contentResponse(item, rev))
}

func (h *Handler) ListRevisions(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	itemID, err := uuid.Parse(c.Param("itemId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid item ID"})
		return
	}
	revs, err := h.service.ListRevisions(c.Request.Context(), projectID, userID, itemID)
	if err != nil {
		h.handleError(c, err)
		return
	}
	out := make([]RevisionResponse, len(revs))
	for i := range revs {
		out[i] = ToRevisionResponse(&revs[i])
	}
	c.JSON(http.StatusOK, ListRevisionsResponse{Revisions: out, Total: int64(len(out))})
}

func (h *Handler) GetProfileStatus(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	group, err := h.service.GetProfileStatus(c.Request.Context(), projectID, userID)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, profileStatusResponse(projectID, group))
}

func (h *Handler) GetProfileCard(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	lang := c.DefaultQuery("lang", "zh")
	group, item, rev, err := h.service.GetProfileCard(c.Request.Context(), projectID, userID, lang)
	if err != nil {
		h.handleError(c, err)
		return
	}
	status := profileStatusResponse(projectID, group)
	if item == nil {
		c.JSON(http.StatusOK, ProfileCardResponse{Status: status, Found: false})
		return
	}
	resp := contentResponse(item, rev)
	c.JSON(http.StatusOK, ProfileCardResponse{
		Status:  status,
		Found:   true,
		Item:    &resp.Item,
		Content: &resp,
	})
}

// IssueCollabToken signs a short-lived JWT for the browser, scoped to a
// single project / item / user. task 202605241047-m2-collab.
func (h *Handler) IssueCollabToken(c *gin.Context) {
	projectID, userID, ok := parseProjectAndUser(c)
	if !ok {
		return
	}
	if h.collab == nil {
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "collab disabled"})
		return
	}
	itemIDRaw := c.Param("itemId")
	itemID, err := uuid.Parse(itemIDRaw)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid item id"})
		return
	}
	token, expires, err := h.collab.IssueToken(c.Request.Context(), projectID, userID, itemID)
	if err != nil {
		if errors.Is(err, ErrCollabDisabled) {
			c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: err.Error()})
			return
		}
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, CollabTokenResponse{
		Token:     token,
		ExpiresAt: expires.UTC().Format("2006-01-02T15:04:05Z"),
		WSURL:     h.collab.cfg.PublicEndpoint,
	})
}

// FetchCollabSnapshot is the read leg of the Hocuspocus Database
// extension. Internal-token-authed. task 202605241047-m2-collab.
func (h *Handler) FetchCollabSnapshot(c *gin.Context) {
	if h.collab == nil {
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "collab disabled"})
		return
	}
	if err := h.collab.VerifyInternalToken(c.GetHeader("X-Internal-Token")); err != nil {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: err.Error()})
		return
	}
	itemIDRaw := c.Query("item_id")
	itemID, err := uuid.Parse(itemIDRaw)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid item_id"})
		return
	}
	resp, err := h.collab.FetchSnapshot(c.Request.Context(), itemID)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

// StoreCollabSnapshot is the write leg. Internal-token-authed.
// task 202605241047-m2-collab.
func (h *Handler) StoreCollabSnapshot(c *gin.Context) {
	if h.collab == nil {
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "collab disabled"})
		return
	}
	if err := h.collab.VerifyInternalToken(c.GetHeader("X-Internal-Token")); err != nil {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: err.Error()})
		return
	}
	var req CollabSnapshotRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "invalid body", Details: err.Error()})
		return
	}
	resp, err := h.collab.StoreSnapshot(c.Request.Context(), req)
	if err != nil {
		h.handleError(c, err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

// ListMyFiles 处理 GET /space/my-files。
// 列当前用户跨所有项目的 Space 文件，按 updated_at 倒序分页。
// query: kinds（逗号分隔 file_kind）、q（name 模糊）、page、page_size。
// task 202606012100-phase-c-aggregation（Phase C1，只读汇聚，不做 promotion）。
func (h *Handler) ListMyFiles(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}

	kindsRaw := c.Query("kinds")
	var kinds []string
	for _, k := range strings.Split(kindsRaw, ",") {
		k = strings.TrimSpace(k)
		if k != "" {
			kinds = append(kinds, k)
		}
	}

	page := 1
	pageSize := 20
	if v := c.Query("page"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			page = n
		}
	}
	if v := c.Query("page_size"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			pageSize = n
		}
	}

	result, err := h.service.ListMyFiles(c.Request.Context(), userID, ListMyFilesParams{
		Kinds:    kinds,
		Q:        c.Query("q"),
		Page:     page,
		PageSize: pageSize,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to list space files"})
		return
	}
	c.JSON(http.StatusOK, result)
}

// PromoteFile 处理 POST /space/my-files/:itemId/promote。
// 将 caller 自己的 markdown Space 文件按需提升为独立 Document（owner-scoped）。
//
// 成功：201 Created + PromotedDocumentResponse
// 非 owner / 不存在：404（不泄露他人文件存在性）
// 非 markdown：400
//
// task 202606012200-phase-c2-promote
func (h *Handler) PromoteFile(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	itemID, err := uuid.Parse(c.Param("itemId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid itemId"})
		return
	}
	doc, err := h.service.PromoteFile(c.Request.Context(), itemID, userID)
	if err != nil {
		switch {
		case errors.Is(err, ErrItemNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Space item not found"})
		case errors.Is(err, ErrUnsupportedContent):
			c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Only markdown files can be promoted"})
		default:
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to promote space file"})
		}
		return
	}
	c.JSON(http.StatusCreated, ToPromotedDocumentResponse(doc))
}

func parseProjectAndUser(c *gin.Context) (uuid.UUID, uuid.UUID, bool) {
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

func contentResponse(item *models.ProjectSpaceItem, rev *models.ProjectSpaceRevision) SpaceContentResponse {
	content := ""
	var revision *RevisionResponse
	size := int64(0)
	lineCount := 0
	isBinary := false
	if rev != nil {
		content = rev.ContentText
		r := ToRevisionResponse(rev)
		revision = &r
		size = rev.SizeBytes
		isBinary = rev.Encoding == "base64"
		if !isBinary {
			lineCount = countLines(content)
		}
	}
	return SpaceContentResponse{
		Item:      ToItemResponse(item),
		Revision:  revision,
		Content:   content,
		Encoding:  revisionEncoding(rev),
		Size:      size,
		LineCount: lineCount,
		IsBinary:  isBinary,
	}
}

func revisionEncoding(rev *models.ProjectSpaceRevision) string {
	if rev == nil || rev.Encoding == "" {
		return "utf-8"
	}
	return rev.Encoding
}

func profileStatusResponse(projectID uuid.UUID, group *models.ProjectSpaceProfileGroup) SpaceProfileStatusResponse {
	if group == nil {
		return SpaceProfileStatusResponse{
			ProjectID:         projectID.String(),
			Status:            "missing",
			TranslationStatus: "missing",
		}
	}
	var groupID, zhItem, enItem, zhRev, enRev, sessionID, sourceJobID *string
	groupID = strPtr(group.ID)
	zhItem = uuidPtrString(group.ZhItemID)
	enItem = uuidPtrString(group.EnItemID)
	zhRev = uuidPtrString(group.ZhRevisionID)
	enRev = uuidPtrString(group.EnRevisionID)
	sessionID = uuidPtrString(group.LatestSessionID)
	sourceJobID = uuidPtrString(group.LatestSourceJobID)
	var generatedAt *string
	if group.GeneratedAt != nil {
		s := group.GeneratedAt.UTC().Format("2006-01-02T15:04:05Z")
		generatedAt = &s
	}
	return SpaceProfileStatusResponse{
		ProjectID:         projectID.String(),
		ProfileGroupID:    groupID,
		Status:            group.Status,
		TranslationStatus: group.TranslationStatus,
		ZhItemID:          zhItem,
		EnItemID:          enItem,
		ZhRevisionID:      zhRev,
		EnRevisionID:      enRev,
		LatestSessionID:   sessionID,
		LatestSourceJobID: sourceJobID,
		LatestCommitHash:  group.LatestCommitHash,
		ErrorMessage:      group.ErrorMessage,
		GeneratedAt:       generatedAt,
		CanRetry:          group.Status == models.SpaceProfileStatusFailed,
		LastPhase:         group.Status,
		LastError:         group.ErrorMessage,
	}
}

func strPtr(id uuid.UUID) *string {
	s := id.String()
	return &s
}

func uuidPtrString(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	s := id.String()
	return &s
}

func (h *Handler) handleError(c *gin.Context, err error) {
	errorCode := ""
	switch {
	case errors.Is(err, ErrItemNotFound):
		errorCode = "space_not_found"
	case errors.Is(err, ErrSpaceNotFound):
		errorCode = "space_not_found"
	case errors.Is(err, ErrSpaceTargetExists):
		errorCode = "space_target_exists"
	case errors.Is(err, ErrSpaceProtectedItem):
		errorCode = "space_protected_item"
	case errors.Is(err, ErrRevisionConflict):
		errorCode = "space_conflict"
	case errors.Is(err, ErrInvalidPath):
		errorCode = "space_invalid_path"
	}
	switch {
	case errors.Is(err, ErrProjectNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found", ErrorCode: "space_not_found"})
	case errors.Is(err, ErrNotAuthorized):
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
	case errors.Is(err, ErrInvalidPath):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid path", ErrorCode: errorCode})
	case errors.Is(err, ErrItemNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Space item not found", ErrorCode: errorCode})
	case errors.Is(err, ErrItemAlreadyExists):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Space item already exists", ErrorCode: "space_target_exists"})
	case errors.Is(err, ErrRevisionConflict):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Revision conflict", ErrorCode: errorCode})
	case errors.Is(err, ErrUnsupportedContent):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Unsupported content"})
	case errors.Is(err, ErrSpaceTargetExists):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Target exists", ErrorCode: errorCode})
	case errors.Is(err, ErrSpaceProtectedItem):
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Protected item", ErrorCode: errorCode})
	case errors.Is(err, ErrSpaceNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Space item not found", ErrorCode: errorCode})
	case errors.Is(err, ErrUploadTooLarge):
		c.JSON(http.StatusRequestEntityTooLarge, ErrorResponse{Error: "Space upload too large"})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Space request failed"})
	}
}
