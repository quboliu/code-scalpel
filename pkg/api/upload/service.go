package upload

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

var (
	ErrProjectNotFound = errors.New("project not found")
	ErrNotAuthorized   = errors.New("not authorized to upload to this project")
	ErrObjectNotFound  = errors.New("uploaded object not found")
)

// Service handles file upload business logic.
type Service struct {
	db       *gorm.DB
	s3Client *s3.Client
	cfg      config.MinIOConfig
}

// NewService creates a new upload service.
func NewService(db *gorm.DB, s3Client *s3.Client, cfg config.MinIOConfig) *Service {
	return &Service{
		db:       db,
		s3Client: s3Client,
		cfg:      cfg,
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
	if project.OwnerID != userID {
		return nil, ErrNotAuthorized
	}

	// Generate unique object key using timestamp
	timestamp := time.Now().Format("20060102-150405")
	objectKey := s3.GenerateSourcePath(projectID.String(), timestamp)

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
	if project.OwnerID != userID {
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

	return &UploadCompleteResponse{
		Success:   true,
		ObjectKey: objectKey,
	}, nil
}
