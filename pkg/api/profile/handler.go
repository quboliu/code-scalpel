package profile

import (
	"net/http"

	"github.com/gin-gonic/gin"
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

// Upload handles pprof file upload (multipart/form-data).
func (h *Handler) Upload(c *gin.Context) {
	projectID := c.Param("id")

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

	record, err := h.service.ParseAndStore(projectID, name, file)
	if err != nil {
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
	projectID := c.Param("id")

	profiles, err := h.service.ListProfiles(projectID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, ProfileListResponse{Profiles: profiles})
}

// GetHotspots returns hotspot data for a specific profile.
func (h *Handler) GetHotspots(c *gin.Context) {
	projectID := c.Param("id")
	profileID := c.Param("profileId")

	resp, err := h.service.GetHotspots(projectID, profileID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "profile not found"})
		return
	}

	c.JSON(http.StatusOK, resp)
}
