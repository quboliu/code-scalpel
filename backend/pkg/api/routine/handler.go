// Package routineapi 暴露定时例程（Routine）的 HTTP 接口（task 202606100327, ADR 0017）。
// 全部 owner-scoped：userID 来自 auth 中间件，service 层按属主校验，天然挡 IDOR。
package routineapi

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
)

// Handler 是例程 API handler。
type Handler struct {
	service *routine.Service
}

// NewHandler 创建 handler。
func NewHandler(service *routine.Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes 注册例程路由（全部需 auth）。
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	g := rg.Group("/routines")
	g.Use(authMiddleware)
	g.GET("", h.List)
	g.POST("", h.Create)
	g.GET("/handlers", h.ListHandlers)
	g.GET("/runs/recent", h.ListRecentRuns)
	g.GET("/:id", h.Get)
	g.PATCH("/:id", h.Update)
	g.DELETE("/:id", h.Delete)
	g.POST("/:id/trigger", h.Trigger)
	g.POST("/:id/fork", h.Fork)
	g.GET("/:id/runs", h.ListRuns)
}

type createRequest struct {
	Name            string                     `json:"name" binding:"required"`
	Description     string                     `json:"description"`
	Kind            models.RoutineKind         `json:"kind" binding:"required"`
	Prompt          string                     `json:"prompt"`
	Skills          []string                   `json:"skills"`
	HandlerKey      string                     `json:"handler_key"`
	Params          map[string]any             `json:"params"`
	EnabledToolsets []string                   `json:"enabled_toolsets"`
	ProjectID       *uuid.UUID                 `json:"project_id"`
	ScheduleKind    models.RoutineScheduleKind `json:"schedule_kind" binding:"required"`
	ScheduleExpr    string                     `json:"schedule_expr" binding:"required"`
	Timezone        string                     `json:"timezone"`
	RepeatTimes     *int                       `json:"repeat_times"`
}

// Create 手动建一条例程（origin=user）。
func (h *Handler) Create(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		return
	}
	var req createRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request", "details": err.Error()})
		return
	}
	r, err := h.service.Create(c.Request.Context(), userID, routine.CreateInput{
		Name: req.Name, Description: req.Description, Origin: models.RoutineOriginUser,
		Kind: req.Kind, Prompt: req.Prompt, Skills: req.Skills, HandlerKey: req.HandlerKey,
		Params: req.Params, EnabledToolsets: req.EnabledToolsets, ProjectID: req.ProjectID,
		ScheduleKind: req.ScheduleKind, ScheduleExpr: req.ScheduleExpr, Timezone: req.Timezone,
		RepeatTimes: req.RepeatTimes,
	})
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, r)
}

// List 返回 owner 自己的例程。
func (h *Handler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		return
	}
	rs, err := h.service.List(c.Request.Context(), userID)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"routines": rs})
}

// ListHandlers 返回可选的预制 handler。
func (h *Handler) ListHandlers(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"handlers": h.service.ListHandlers()})
}

// ListRecentRuns 返回 owner 跨全部例程的最近运行（监控页 /tasks/all 第 6 源）。
func (h *Handler) ListRecentRuns(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		return
	}
	limit, _ := strconv.Atoi(c.Query("limit"))
	runs, err := h.service.ListRecentRuns(c.Request.Context(), userID, limit)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"runs": runs})
}

// Get 取一条例程。
func (h *Handler) Get(c *gin.Context) {
	userID, id, ok := h.userAndID(c)
	if !ok {
		return
	}
	r, err := h.service.Get(c.Request.Context(), userID, id)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, r)
}

type updateRequest struct {
	Name         *string                     `json:"name"`
	Description  *string                     `json:"description"`
	Prompt       *string                     `json:"prompt"`
	Skills       *[]string                   `json:"skills"`
	Params       *map[string]any             `json:"params"`
	ScheduleKind *models.RoutineScheduleKind `json:"schedule_kind"`
	ScheduleExpr *string                     `json:"schedule_expr"`
	Timezone     *string                     `json:"timezone"`
	RepeatTimes  *int                        `json:"repeat_times"`
	State        *models.RoutineState        `json:"state"` // pause/resume
}

// Update 改一条例程；含 state 则启停。
func (h *Handler) Update(c *gin.Context) {
	userID, id, ok := h.userAndID(c)
	if !ok {
		return
	}
	var req updateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request", "details": err.Error()})
		return
	}
	ctx := c.Request.Context()
	if req.State != nil {
		if _, err := h.service.SetState(ctx, userID, id, *req.State); err != nil {
			h.fail(c, err)
			return
		}
	}
	r, err := h.service.Update(ctx, userID, id, routine.UpdateInput{
		Name: req.Name, Description: req.Description, Prompt: req.Prompt, Skills: req.Skills,
		Params: req.Params, ScheduleKind: req.ScheduleKind, ScheduleExpr: req.ScheduleExpr,
		Timezone: req.Timezone, RepeatTimes: req.RepeatTimes,
	})
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, r)
}

// Delete 删一条例程。
func (h *Handler) Delete(c *gin.Context) {
	userID, id, ok := h.userAndID(c)
	if !ok {
		return
	}
	if err := h.service.Delete(c.Request.Context(), userID, id); err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// Trigger 立即手动触发一次。
func (h *Handler) Trigger(c *gin.Context) {
	userID, id, ok := h.userAndID(c)
	if !ok {
		return
	}
	run, err := h.service.TriggerNow(c.Request.Context(), userID, id)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusAccepted, run)
}

// Fork 复刻一条 public 预制例程为自己的私有副本。
func (h *Handler) Fork(c *gin.Context) {
	userID, id, ok := h.userAndID(c)
	if !ok {
		return
	}
	r, err := h.service.Fork(c.Request.Context(), userID, id)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, r)
}

// ListRuns 返回一条例程的运行历史。
func (h *Handler) ListRuns(c *gin.Context) {
	userID, id, ok := h.userAndID(c)
	if !ok {
		return
	}
	limit, _ := strconv.Atoi(c.Query("limit"))
	runs, err := h.service.ListRuns(c.Request.Context(), userID, id, limit)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"runs": runs})
}

func (h *Handler) userAndID(c *gin.Context) (uuid.UUID, uuid.UUID, bool) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		return uuid.Nil, uuid.Nil, false
	}
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid routine id"})
		return uuid.Nil, uuid.Nil, false
	}
	return userID, id, true
}

// fail 把领域错误映射到 HTTP 状态。
func (h *Handler) fail(c *gin.Context, err error) {
	switch {
	case errors.Is(err, routine.ErrNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
	case errors.Is(err, routine.ErrForbidden):
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
	case errors.Is(err, routine.ErrForkAlreadyExists):
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
	case errors.Is(err, routine.ErrQuotaExceeded), errors.Is(err, routine.ErrIntervalTooFast),
		errors.Is(err, routine.ErrUnknownHandler):
		c.JSON(http.StatusUnprocessableEntity, gin.H{"error": err.Error()})
	default:
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
	}
}
