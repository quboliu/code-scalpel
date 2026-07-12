package profile

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

// Handler handles profile-related HTTP requests.
type Handler struct {
	service *Service
}

// NewHandler creates a new profile handler.
func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// RegisterRoutes registers profile routes on the given router group.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMiddleware gin.HandlerFunc) {
	projects := rg.Group("/projects")
	projects.Use(authMiddleware)
	{
		projects.POST("/:id/profile/upload", h.Upload)
		projects.GET("/:id/profile/list", h.List)
		projects.GET("/:id/profile/:profileId/hotspots", h.GetHotspots)
	}
}

// callerAndProject 取出调用者身份与目标 project id。
//
// task 202607120521：在此之前三个 handler **只取 c.Param("id")、从不读认证用户**，
// 于是 service 层根本拿不到 subject，授权无从谈起（评审 R1，已亲验：全新注册用户可读
// 任意他人 project 的 pprof）。取身份是做授权的必要前提，收在这一个 helper 里，新增
// 端点绕不开。
func callerAndProject(c *gin.Context) (userID, projectID uuid.UUID, ok bool) {
	userID, ok = middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return uuid.Nil, uuid.Nil, false
	}
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		// 旧实现用手写十六进制解析器，非法输入**静默返回零值 UUID**——profile 会被挂到
		// nil project 上。改用 uuid.Parse 并在入口就拒绝。
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid project id"})
		return uuid.Nil, uuid.Nil, false
	}
	return userID, projectID, true
}

// respondErr 把 service 错误映射到 HTTP。
//
// **ErrNotAuthorized 与 ErrProjectNotFound 一律返回 404**：若越权返回 403、不存在返回
// 404，攻击者就能用状态码差异枚举「某 project 是否存在」。对非所有者而言，该资源就是
// 不存在——这是 fail-closed 的正确语义。
func respondErr(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrProjectNotFound), errors.Is(err, ErrNotAuthorized):
		c.JSON(http.StatusNotFound, gin.H{"error": "project not found"})
	default:
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
	}
}

// Upload handles pprof file upload (multipart/form-data).
func (h *Handler) Upload(c *gin.Context) {
	userID, projectID, ok := callerAndProject(c)
	if !ok {
		return
	}

	file, header, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "file is required"})
		return
	}
	defer file.Close()

	name := c.PostForm("name")
	if name == "" {
		name = header.Filename
	}

	record, err := h.service.ParseAndStore(c.Request.Context(), projectID, userID, name, file)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) || errors.Is(err, ErrNotAuthorized) {
			respondErr(c, err)
			return
		}
		// 解析失败等业务错误仍是 400。
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"id":      record.ID.String(),
		"name":    record.Name,
		"type":    record.Type,
		"samples": record.Samples,
	})
}

// List returns all profiles for a project.
func (h *Handler) List(c *gin.Context) {
	userID, projectID, ok := callerAndProject(c)
	if !ok {
		return
	}

	profiles, err := h.service.ListProfiles(c.Request.Context(), projectID, userID)
	if err != nil {
		respondErr(c, err)
		return
	}

	c.JSON(http.StatusOK, ProfileListResponse{Profiles: profiles})
}

// GetHotspots returns hotspot data for a specific profile.
func (h *Handler) GetHotspots(c *gin.Context) {
	userID, projectID, ok := callerAndProject(c)
	if !ok {
		return
	}
	profileID, err := uuid.Parse(c.Param("profileId"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid profile id"})
		return
	}

	resp, err := h.service.GetHotspots(c.Request.Context(), projectID, profileID, userID)
	if err != nil {
		if errors.Is(err, ErrProjectNotFound) || errors.Is(err, ErrNotAuthorized) {
			respondErr(c, err)
			return
		}
		c.JSON(http.StatusNotFound, gin.H{"error": "profile not found"})
		return
	}

	c.JSON(http.StatusOK, resp)
}
