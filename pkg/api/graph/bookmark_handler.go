package graph

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

/*
M4 收藏书签：每用户、每项目、每节点（按 qualified_name）一条。
原型 §8 "收藏 / 书签"——⭐ 收藏入口函数 / 热点路径 / 经常修改的模块，下次直达。

权限：与 graph 其他接口一致，依赖 loadAccessibleProject 鉴权。
存储：内部以 JSON 字符串存 tags（避免 JSONB 迁移），DTO 里 marshal 进出。
*/

// ─── DTO ───

type bookmarkDTO struct {
	ID        uuid.UUID `json:"id"`
	ProjectID uuid.UUID `json:"project_id"`
	NodeQName string    `json:"node_qname"`
	Label     string    `json:"label,omitempty"`
	Tags      []string  `json:"tags"`
	Notes     string    `json:"notes,omitempty"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type listBookmarksResponse struct {
	Items []bookmarkDTO `json:"items"`
	Total int           `json:"total"`
}

type createBookmarkRequest struct {
	NodeQName string   `json:"node_qname" binding:"required,max=1024"`
	Label     string   `json:"label" binding:"max=512"`
	Tags      []string `json:"tags"`
	Notes     string   `json:"notes"`
}

type updateBookmarkRequest struct {
	Label *string   `json:"label"`
	Tags  *[]string `json:"tags"`
	Notes *string   `json:"notes"`
}

func toDTO(b *models.GraphBookmark) bookmarkDTO {
	tags := []string{}
	if strings.TrimSpace(b.Tags) != "" {
		_ = json.Unmarshal([]byte(b.Tags), &tags)
		if tags == nil {
			tags = []string{}
		}
	}
	return bookmarkDTO{
		ID: b.ID, ProjectID: b.ProjectID, NodeQName: b.NodeQName,
		Label: b.Label, Tags: tags, Notes: b.Notes,
		CreatedAt: b.CreatedAt, UpdatedAt: b.UpdatedAt,
	}
}

func tagsToJSON(tags []string) string {
	if tags == nil {
		tags = []string{}
	}
	out, err := json.Marshal(tags)
	if err != nil {
		return "[]"
	}
	return string(out)
}

// ─── Service methods（挂到现有 graph.Service） ───

// ListBookmarks 返回当前用户在指定项目中的全部书签。
func (s *Service) ListBookmarks(ctx context.Context, projectID, userID uuid.UUID) ([]models.GraphBookmark, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	var items []models.GraphBookmark
	if err := s.db.WithContext(ctx).
		Where("user_id = ? AND project_id = ?", userID, projectID).
		Order("updated_at DESC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

// CreateBookmark 新建或 upsert 一条书签（按 user/project/node_qname 唯一约束）。
func (s *Service) CreateBookmark(ctx context.Context, projectID, userID uuid.UUID, req createBookmarkRequest) (*models.GraphBookmark, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	bm := models.GraphBookmark{
		UserID: userID, ProjectID: projectID,
		NodeQName: strings.TrimSpace(req.NodeQName),
		Label:     strings.TrimSpace(req.Label),
		Tags:      tagsToJSON(req.Tags),
		Notes:     strings.TrimSpace(req.Notes),
	}
	if bm.NodeQName == "" {
		return nil, errors.New("node_qname required")
	}
	// 已存在则更新（避免 unique 冲突 → 504/409）
	var existing models.GraphBookmark
	err := s.db.WithContext(ctx).
		Where("user_id = ? AND project_id = ? AND node_qname = ?", userID, projectID, bm.NodeQName).
		First(&existing).Error
	if err == nil {
		existing.Label = bm.Label
		existing.Tags = bm.Tags
		existing.Notes = bm.Notes
		if err := s.db.WithContext(ctx).Save(&existing).Error; err != nil {
			return nil, err
		}
		return &existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	if err := s.db.WithContext(ctx).Create(&bm).Error; err != nil {
		return nil, err
	}
	return &bm, nil
}

// UpdateBookmark 更新书签（按 id；仍校验 user / project 归属）。
func (s *Service) UpdateBookmark(ctx context.Context, projectID, userID, bookmarkID uuid.UUID, req updateBookmarkRequest) (*models.GraphBookmark, error) {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return nil, err
	}
	var bm models.GraphBookmark
	if err := s.db.WithContext(ctx).
		Where("id = ? AND user_id = ? AND project_id = ?", bookmarkID, userID, projectID).
		First(&bm).Error; err != nil {
		return nil, err
	}
	if req.Label != nil {
		bm.Label = strings.TrimSpace(*req.Label)
	}
	if req.Tags != nil {
		bm.Tags = tagsToJSON(*req.Tags)
	}
	if req.Notes != nil {
		bm.Notes = strings.TrimSpace(*req.Notes)
	}
	if err := s.db.WithContext(ctx).Save(&bm).Error; err != nil {
		return nil, err
	}
	return &bm, nil
}

// DeleteBookmark 删除指定书签。
func (s *Service) DeleteBookmark(ctx context.Context, projectID, userID, bookmarkID uuid.UUID) error {
	if _, err := s.loadAccessibleProject(ctx, projectID, userID); err != nil {
		return err
	}
	res := s.db.WithContext(ctx).
		Where("id = ? AND user_id = ? AND project_id = ?", bookmarkID, userID, projectID).
		Delete(&models.GraphBookmark{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

// ─── HTTP handlers（挂到现有 graph.Handler） ───

// ListBookmarks GET /:id/graph/bookmarks
func (h *Handler) ListBookmarks(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}
	items, err := h.service.ListBookmarks(c.Request.Context(), projectID, userID)
	if err != nil {
		writeBookmarkError(c, err)
		return
	}
	out := make([]bookmarkDTO, 0, len(items))
	for i := range items {
		out = append(out, toDTO(&items[i]))
	}
	c.JSON(http.StatusOK, listBookmarksResponse{Items: out, Total: len(out)})
}

// CreateBookmark POST /:id/graph/bookmarks
func (h *Handler) CreateBookmark(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}
	var req createBookmarkRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	bm, err := h.service.CreateBookmark(c.Request.Context(), projectID, userID, req)
	if err != nil {
		writeBookmarkError(c, err)
		return
	}
	c.JSON(http.StatusOK, toDTO(bm))
}

// UpdateBookmark PATCH /:id/graph/bookmarks/:bookmarkID
func (h *Handler) UpdateBookmark(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}
	bookmarkID, err := uuid.Parse(c.Param("bookmarkID"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid bookmark ID"})
		return
	}
	var req updateBookmarkRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid request body", Details: err.Error()})
		return
	}
	bm, err := h.service.UpdateBookmark(c.Request.Context(), projectID, userID, bookmarkID, req)
	if err != nil {
		writeBookmarkError(c, err)
		return
	}
	c.JSON(http.StatusOK, toDTO(bm))
}

// DeleteBookmark DELETE /:id/graph/bookmarks/:bookmarkID
func (h *Handler) DeleteBookmark(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, ErrorResponse{Error: "Unauthorized"})
		return
	}
	projectID, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid project ID"})
		return
	}
	bookmarkID, err := uuid.Parse(c.Param("bookmarkID"))
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Invalid bookmark ID"})
		return
	}
	if err := h.service.DeleteBookmark(c.Request.Context(), projectID, userID, bookmarkID); err != nil {
		writeBookmarkError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func writeBookmarkError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrProjectNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
	case errors.Is(err, ErrNotAuthorized):
		c.JSON(http.StatusForbidden, ErrorResponse{Error: "Not authorized"})
	case errors.Is(err, gorm.ErrRecordNotFound):
		c.JSON(http.StatusNotFound, ErrorResponse{Error: "Bookmark not found"})
	default:
		c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Internal server error", Details: err.Error()})
	}
}
