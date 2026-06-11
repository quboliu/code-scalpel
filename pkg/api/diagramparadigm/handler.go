package diagramparadigm

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler 绑定 Service 到 gin 路由。
type Handler struct {
	service *Service
}

// NewHandler 创建 Handler 实例。
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes 注册 /diagram-paradigms/* 路由树。
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	g := rg.Group("/diagram-paradigms")
	g.Use(authMiddleware)
	{
		g.GET("", h.ListParadigms)
		g.POST("", h.CreateParadigm)
		g.GET("/:id", h.GetParadigm)
		g.GET("/:id/versions", h.ListParadigmVersions)
		g.POST("/:id/versions", h.CreateParadigmVersion)
		g.POST("/:id/default-version", h.SetParadigmDefaultVersion)
		g.POST("/:id/publish", h.PublishParadigm)
		g.POST("/:id/unpublish", h.UnpublishParadigm)
		g.POST("/:id/archive", h.ArchiveParadigm)
		g.POST("/:id/fork", h.ForkParadigm)
		g.POST("/distill", h.DistillParadigm)
	}

	// DiagramSet↔图范式绑定端点（ADR 0014 §一 §6，Slice 3）
	// 挂在 /diagrams/:id/paradigm，与 /diagram-paradigms/* 同包便于复用 service。
	d := rg.Group("/diagrams")
	d.Use(authMiddleware)
	{
		d.GET("/:id/paradigm", h.GetDiagramParadigmBinding)
		d.PUT("/:id/paradigm", h.SetDiagramParadigmBinding)
		d.POST("/:id/paradigm/upgrade", h.UpgradeDiagramParadigmBinding)
	}
}

// ListParadigms handles GET /diagram-paradigms.
// ?engine= 可选：只返回指定引擎的图范式（@图范式 选择器用，ADR 0014 §三）。
// ?q= 可选：按名称模糊搜索（@diagram_paradigm 候选浮层用，ADR 0015 §A.3）。
func (h *Handler) ListParadigms(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	engine := c.Query("engine")
	q := c.Query("q")
	paradigms, total, err := h.service.ListParadigms(userID, engine, q)
	if err != nil {
		writeServiceError(c, err, "Failed to list diagram paradigms")
		return
	}
	c.JSON(http.StatusOK, ListParadigmsResponse{Paradigms: paradigms, Total: total})
}

// GetParadigm handles GET /diagram-paradigms/:id.
func (h *Handler) GetParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	detail, err := h.service.GetParadigm(userID, templateID)
	if err != nil {
		writeServiceError(c, err, "Failed to get diagram paradigm")
		return
	}
	c.JSON(http.StatusOK, detail)
}

// ListParadigmVersions handles GET /diagram-paradigms/:id/versions.
func (h *Handler) ListParadigmVersions(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	detail, err := h.service.GetParadigm(userID, templateID)
	if err != nil {
		writeServiceError(c, err, "Failed to list diagram paradigm versions")
		return
	}
	c.JSON(http.StatusOK, gin.H{"versions": detail.Versions, "total": len(detail.Versions)})
}

// CreateParadigm handles POST /diagram-paradigms.
func (h *Handler) CreateParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	var req CreateParadigmRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	detail, err := h.service.CreateParadigm(userID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create diagram paradigm")
		return
	}
	c.JSON(http.StatusCreated, detail)
}

// CreateParadigmVersion handles POST /diagram-paradigms/:id/versions.
func (h *Handler) CreateParadigmVersion(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	var req CreateParadigmVersionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	detail, err := h.service.CreateParadigmVersion(userID, templateID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to create diagram paradigm version")
		return
	}
	c.JSON(http.StatusCreated, detail)
}

// SetParadigmDefaultVersion handles POST /diagram-paradigms/:id/default-version.
func (h *Handler) SetParadigmDefaultVersion(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	var req SetParadigmDefaultVersionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	versionID, err := uuid.Parse(req.VersionID)
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid version ID", Details: err.Error()})
		return
	}
	detail, err := h.service.SetParadigmDefaultVersion(userID, templateID, versionID)
	if err != nil {
		writeServiceError(c, err, "Failed to set diagram paradigm default version")
		return
	}
	c.JSON(http.StatusOK, detail)
}

// ArchiveParadigm handles POST /diagram-paradigms/:id/archive.
func (h *Handler) ArchiveParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	if err := h.service.ArchiveParadigm(userID, templateID); err != nil {
		writeServiceError(c, err, "Failed to archive diagram paradigm")
		return
	}
	c.Status(http.StatusNoContent)
}

// PublishParadigm handles POST /diagram-paradigms/:id/publish.
func (h *Handler) PublishParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	detail, err := h.service.PublishParadigm(userID, templateID)
	if err != nil {
		writeServiceError(c, err, "Failed to publish diagram paradigm")
		return
	}
	c.JSON(http.StatusOK, detail)
}

// UnpublishParadigm handles POST /diagram-paradigms/:id/unpublish.
func (h *Handler) UnpublishParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	detail, err := h.service.UnpublishParadigm(userID, templateID)
	if err != nil {
		writeServiceError(c, err, "Failed to unpublish diagram paradigm")
		return
	}
	c.JSON(http.StatusOK, detail)
}

// ForkParadigm handles POST /diagram-paradigms/:id/fork.
// 只允许 fork public/system 图范式；非 public 返回 404（防信息泄漏）。
// 幂等：同一用户对同一源已 fork 则返回 409。
func (h *Handler) ForkParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	templateID, ok := parseIDParam(c, "id", "Invalid paradigm ID")
	if !ok {
		return
	}
	detail, err := h.service.ForkParadigm(userID, templateID)
	if err != nil {
		writeServiceError(c, err, "Failed to fork diagram paradigm")
		return
	}
	c.JSON(http.StatusCreated, detail)
}

// GetDiagramParadigmBinding handles GET /diagrams/:id/paradigm.
// 返回该图当前绑定的图范式状态（bound + 版本信息 + 可升级标记）。
func (h *Handler) GetDiagramParadigmBinding(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	diagramID, ok := parseIDParam(c, "id", "Invalid diagram ID")
	if !ok {
		return
	}
	resp, err := h.service.GetDiagramParadigmBinding(diagramID, userID)
	if err != nil {
		writeBindingServiceError(c, err, "Failed to get diagram paradigm binding")
		return
	}
	c.JSON(http.StatusOK, resp)
}

// SetDiagramParadigmBinding handles PUT /diagrams/:id/paradigm.
// body: {"paradigm_version_id": "<uuid>" | null}
// 引擎不一致时返回 400（防漂移第一闸）。
func (h *Handler) SetDiagramParadigmBinding(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	diagramID, ok := parseIDParam(c, "id", "Invalid diagram ID")
	if !ok {
		return
	}
	var req DiagramParadigmBindingRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	resp, err := h.service.SetDiagramParadigmBinding(diagramID, userID, req)
	if err != nil {
		writeBindingServiceError(c, err, "Failed to set diagram paradigm binding")
		return
	}
	c.JSON(http.StatusOK, resp)
}

// UpgradeDiagramParadigmBinding handles POST /diagrams/:id/paradigm/upgrade.
// 升级绑定到图范式当前默认版本。图须已绑定且图范式有默认版本。
func (h *Handler) UpgradeDiagramParadigmBinding(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	diagramID, ok := parseIDParam(c, "id", "Invalid diagram ID")
	if !ok {
		return
	}
	resp, err := h.service.UpgradeDiagramParadigmBinding(diagramID, userID)
	if err != nil {
		writeBindingServiceError(c, err, "Failed to upgrade diagram paradigm binding")
		return
	}
	c.JSON(http.StatusOK, resp)
}

// DistillParadigm handles POST /diagram-paradigms/distill.
func (h *Handler) DistillParadigm(c *gin.Context) {
	userID, ok := currentUserID(c)
	if !ok {
		return
	}
	var req DistillParadigmRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	result, err := h.service.DistillParadigm(c.Request.Context(), userID, req)
	if err != nil {
		writeServiceError(c, err, "Failed to distill diagram paradigm")
		return
	}
	c.JSON(http.StatusCreated, toDistillResponse(result))
}

// ---------- 辅助 ----------

func currentUserID(c *gin.Context) (uuid.UUID, bool) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return uuid.Nil, false
	}
	return userID, true
}

func parseIDParam(c *gin.Context, name, message string) (uuid.UUID, bool) {
	id, err := uuid.Parse(c.Param(name))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: message})
		return uuid.Nil, false
	}
	return id, true
}

func writeServiceError(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrInvalidRequest):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request", Details: err.Error()})
	case errors.Is(err, ErrForbidden):
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Forbidden"})
	case errors.Is(err, ErrDiagramTemplateNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram paradigm not found"})
	case errors.Is(err, ErrDiagramSetNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram set not found"})
	case errors.Is(err, ErrPublishedVersionMissing):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Diagram paradigm has no version to publish", Details: err.Error()})
	case errors.Is(err, ErrEngineMismatch):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Engine mismatch", Details: err.Error()})
	case errors.Is(err, ErrDistillLLMUnavailable):
		c.JSON(http.StatusServiceUnavailable, ErrorResponse{Error: "Distiller LLM unavailable", Details: err.Error()})
	case errors.Is(err, ErrDistillLLMFailed):
		c.JSON(http.StatusBadGateway, ErrorResponse{Error: "Distiller LLM failed", Details: err.Error()})
	case errors.Is(err, ErrDistillInvalidOutput):
		c.JSON(http.StatusBadGateway, ErrorResponse{Error: "Distiller returned invalid output", Details: err.Error()})
	// Fork 安全校验：非 public/system → 统一 404（防信息泄漏）
	case errors.Is(err, ErrForkSourceNotPublic):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram paradigm not found"})
	case errors.Is(err, ErrForkAlreadyExists):
		c.JSON(http.StatusConflict, ErrorResponse{Error: "Already forked", Details: err.Error()})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: fallback, Details: err.Error()})
	}
}

// writeBindingServiceError 针对绑定操作的错误映射（区分 owner/engine/not-found）。
func writeBindingServiceError(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrDiagramSetNotFound), errors.Is(err, ErrDiagramSetNotOwned):
		// 不泄漏 owner 信息，统一 404
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram set not found or not owned"})
	case errors.Is(err, ErrDiagramTemplateNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Diagram paradigm version not found"})
	case errors.Is(err, ErrBindingEngineMismatch):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Engine mismatch", Details: err.Error()})
	case errors.Is(err, ErrDiagramParadigmNotBound):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Diagram set has no bound paradigm"})
	case errors.Is(err, ErrBindingDefaultVersionMissing):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Paradigm has no default version to upgrade to"})
	case errors.Is(err, ErrInvalidRequest):
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request", Details: err.Error()})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: fallback, Details: err.Error()})
	}
}
