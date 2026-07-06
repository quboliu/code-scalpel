package upload

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

var (
	ErrProjectNotFound = errors.New("project not found")
	ErrNotAuthorized   = errors.New("not authorized to upload to this project")
	ErrObjectNotFound  = errors.New("uploaded object not found")
)

// Service handles file upload business logic.
type Service struct {
	db          *gorm.DB
	s3Client    *s3.Client
	cfg         config.MinIOConfig
	invalidator ProjectCacheInvalidator
}

// ProjectCacheInvalidator invalidates project-level caches after upload changes.
type ProjectCacheInvalidator interface {
	InvalidateProject(projectID uuid.UUID)
}

// NewService creates a new upload service.
func NewService(db *gorm.DB, s3Client *s3.Client, cfg config.MinIOConfig, invalidator ProjectCacheInvalidator) *Service {
	return &Service{
		db:          db,
		s3Client:    s3Client,
		cfg:         cfg,
		invalidator: invalidator,
	}
}

// GetUploadURL generates a presigned URL for uploading source code.
func (s *Service) GetUploadURL(ctx context.Context, projectID, userID uuid.UUID) (*UploadURLResponse, error) {
	// Verify project exists and user has access
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	// Only owner can upload
	if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(project.OwnerID)) {
		return nil, ErrNotAuthorized
	}

	// Use a stable object key for the latest source upload
	objectKey := s3.GenerateProjectSourcePath(projectID.String())

	// Get presigned upload URL
	uploadURL, err := s.s3Client.GetPresignedUploadURL(ctx, objectKey)
	if err != nil {
		return nil, fmt.Errorf("failed to generate upload URL: %w", err)
	}

	return &UploadURLResponse{
		UploadURL: uploadURL,
		ObjectKey: objectKey,
		ExpiresIn: int(s.cfg.PresignedExpiry.Seconds()),
	}, nil
}

// ConfirmUpload verifies that the upload was successful.
func (s *Service) ConfirmUpload(ctx context.Context, projectID, userID uuid.UUID, objectKey string) (*UploadCompleteResponse, error) {
	// Verify project exists and user has access
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	// Only owner can confirm upload
	if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(project.OwnerID)) {
		return nil, ErrNotAuthorized
	}

	// Verify object exists in S3
	exists, err := s.s3Client.ObjectExists(ctx, objectKey)
	if err != nil {
		return nil, fmt.Errorf("failed to verify upload: %w", err)
	}

	if !exists {
		return nil, ErrObjectNotFound
	}

	if s.invalidator != nil {
		s.invalidator.InvalidateProject(projectID)
	}

	return &UploadCompleteResponse{
		Success:   true,
		ObjectKey: objectKey,
	}, nil
}
