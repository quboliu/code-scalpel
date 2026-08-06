package upload

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

/* 项目源码包 multipart 转发上传（task 202607110846，Golden Path P0 断点补链）。

   既有 presigned 直传链路（upload-url / upload-complete）的 URL host 是
   MINIO_ENDPOINT（Docker 内部名 minio:9000），浏览器不可达，自始不可用。
   本端点走「浏览器 → 同源 Caddy → 后端 → S3」转发（space 上传同款已验证模式，
   Caddy 无请求体上限），落到与 presigned 链路相同的稳定 key，重传即覆盖。 */

// maxSourceArchiveBytes 单个源码包上限（Caddy 免配，后端 MaxBytesReader 兜底）。
const maxSourceArchiveBytes = 100 << 20

// ErrNotZipArchive 表示上传文件不是 zip 压缩包。
var ErrNotZipArchive = errors.New("uploaded file is not a zip archive")

// UploadSourceArchive stores the project's source archive at the stable object key.
func (s *Service) UploadSourceArchive(ctx context.Context, projectID, userID uuid.UUID, reader io.Reader, size int64) (*UploadCompleteResponse, error) {
	project, err := s.repo.FindProjectByID(ctx, projectID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	// 与 ConfirmUpload 同款 owner-only 判定。
	if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(project.OwnerID)) {
		return nil, ErrNotAuthorized
	}

	objectKey := s3.GenerateProjectSourcePath(projectID.String())
	if err := s.s3Client.Upload(ctx, objectKey, reader, size, "application/zip"); err != nil {
		return nil, fmt.Errorf("failed to store source archive: %w", err)
	}

	if s.invalidator != nil {
		s.invalidator.InvalidateProject(projectID)
	}

	return &UploadCompleteResponse{
		Success:   true,
		ObjectKey: objectKey,
	}, nil
}

// UploadSourceArchive handles POST /projects/:id/source-archive (multipart).
// @Summary Upload project source archive
// @Description Upload the project's source zip through the API (same-origin forward to S3)
// @Tags upload
// @Accept multipart/form-data
// @Produce json
// @Security BearerAuth
// @Param id path string true "Project ID"
// @Param file formData file true "Source zip archive"
// @Success 200 {object} UploadCompleteResponse
// @Failure 400 {object} ErrorResponse
// @Failure 401 {object} ErrorResponse
// @Failure 403 {object} ErrorResponse
// @Failure 404 {object} ErrorResponse
// @Failure 413 {object} ErrorResponse
// @Router /api/v1/projects/{id}/source-archive [post]
func (h *Handler) UploadSourceArchive(c *gin.Context) {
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

	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxSourceArchiveBytes)
	fileHeader, err := c.FormFile("file")
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			c.JSON(http.StatusRequestEntityTooLarge, ErrorResponse{Error: "Archive exceeds the 100MB limit"})
			return
		}
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Missing file field"})
		return
	}

	// 防呆校验（非安全边界：worker 解包侧有自己的防护）。
	if !strings.EqualFold(filepath.Ext(fileHeader.Filename), ".zip") {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Only .zip archives are supported"})
		return
	}

	file, err := fileHeader.Open()
	if err != nil {
		c.JSON(http.StatusBadRequest, ErrorResponse{Error: "Cannot read uploaded file"})
		return
	}
	defer file.Close()

	resp, err := h.service.UploadSourceArchive(c.Request.Context(), projectID, userID, file, fileHeader.Size)
	if err != nil {
		switch {
		case errors.Is(err, ErrProjectNotFound):
			c.JSON(http.StatusNotFound, ErrorResponse{Error: "Project not found"})
		case errors.Is(err, ErrNotAuthorized):
			c.JSON(http.StatusForbidden, ErrorResponse{Error: "Access denied"})
		default:
			slog.Error("Failed to upload source archive", "project_id", projectID, "error", err)
			c.JSON(http.StatusInternalServerError, ErrorResponse{Error: "Failed to upload source archive"})
		}
		return
	}

	c.JSON(http.StatusOK, resp)
}
