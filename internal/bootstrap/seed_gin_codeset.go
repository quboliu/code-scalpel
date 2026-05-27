package bootstrap

import (
	"bytes"
	"context"
	_ "embed"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const (
	GinDemoProjectName = "prometheus (default sample)"

	ginDemoDescription = "github.com/prometheus/prometheus v3.11.3 source archive - default Go deployment sample (TSDB + Service Monitoring)"
	ginDemoLanguage    = "go"
)

//go:embed assets/prometheus-3.11.3.zip
var ginDemoZip []byte

type ginDemoObjectStore interface {
	ObjectExists(ctx context.Context, objectKey string) (bool, error)
	StatObject(ctx context.Context, objectKey string) (*s3.ObjectInfo, error)
	Upload(ctx context.Context, objectKey string, reader io.Reader, size int64, contentType string) error
}

// GinDemoSeedResult summarises what the deployment bootstrap changed.
type GinDemoSeedResult struct {
	ProjectID      uuid.UUID
	ProjectCreated bool
	SourceUploaded bool
	JobCreated     bool
	SkippedReason  string
}

// EnsureGinDemoCodeset makes the built-in gin sample available after deployment.
func EnsureGinDemoCodeset(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*GinDemoSeedResult, error) {
	if !cfg.Enabled {
		return &GinDemoSeedResult{SkippedReason: "demo user disabled"}, nil
	}
	if store == nil {
		return nil, errors.New("gin demo seed requires S3 object store")
	}
	if len(ginDemoZip) == 0 {
		return nil, errors.New("embedded gin demo zip is empty")
	}

	email := strings.TrimSpace(strings.ToLower(cfg.Email))
	if email == "" {
		return nil, errors.New("demo user email is empty")
	}

	var owner models.User
	if err := db.Where("email = ?", email).First(&owner).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &GinDemoSeedResult{SkippedReason: "demo user not found"}, nil
		}
		return nil, err
	}

	result := &GinDemoSeedResult{}
	project, created, err := ensureGinDemoProject(db, owner.ID)
	if err != nil {
		return nil, err
	}
	result.ProjectID = project.ID
	result.ProjectCreated = created

	objectKey := s3.GenerateProjectSourcePath(project.ID.String())
	uploaded, err := ensureGinDemoSource(ctx, store, objectKey)
	if err != nil {
		return nil, err
	}
	result.SourceUploaded = uploaded

	jobCreated, err := ensureGinDemoJob(ctx, db, project.ID, store, objectKey)
	if err != nil {
		return nil, err
	}
	result.JobCreated = jobCreated

	slog.Info("Gin demo codeset bootstrap completed",
		"project_id", project.ID,
		"project_created", result.ProjectCreated,
		"source_uploaded", result.SourceUploaded,
		"job_created", result.JobCreated)

	return result, nil
}

func ensureGinDemoProject(db *gorm.DB, ownerID uuid.UUID) (*models.Project, bool, error) {
	var project models.Project
	err := db.
		Where("owner_id = ? AND name = ?", ownerID, GinDemoProjectName).
		First(&project).Error
	if err == nil {
		updates := map[string]any{}
		if project.SourceType != models.SourceTypeZipUpload {
			updates["source_type"] = models.SourceTypeZipUpload
		}
		if strings.TrimSpace(project.SourceURL) != "" {
			updates["source_url"] = ""
		}
		if strings.TrimSpace(project.Language) != ginDemoLanguage {
			updates["language"] = ginDemoLanguage
		}
		if strings.TrimSpace(project.Description) != ginDemoDescription {
			updates["description"] = ginDemoDescription
		}
		if len(updates) > 0 {
			if err := db.Model(&project).Updates(updates).Error; err != nil {
				return nil, false, err
			}
			if err := db.First(&project, "id = ?", project.ID).Error; err != nil {
				return nil, false, err
			}
		}
		return &project, false, nil
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, false, err
	}

	project = models.Project{
		ID:          uuid.New(),
		OwnerID:     ownerID,
		Name:        GinDemoProjectName,
		Description: ginDemoDescription,
		Visibility:  models.VisibilityPrivate,
		SourceType:  models.SourceTypeZipUpload,
		Language:    ginDemoLanguage,
	}
	if err := db.Create(&project).Error; err != nil {
		return nil, false, err
	}
	return &project, true, nil
}

func ensureGinDemoSource(ctx context.Context, store ginDemoObjectStore, objectKey string) (bool, error) {
	exists, err := store.ObjectExists(ctx, objectKey)
	if err != nil {
		return false, fmt.Errorf("failed to check gin demo source object: %w", err)
	}
	if exists {
		info, err := store.StatObject(ctx, objectKey)
		if err != nil {
			return false, fmt.Errorf("failed to stat gin demo source object: %w", err)
		}
		if info.Size == int64(len(ginDemoZip)) {
			return false, nil
		}
	}

	reader := bytes.NewReader(ginDemoZip)
	if err := store.Upload(ctx, objectKey, reader, int64(len(ginDemoZip)), "application/zip"); err != nil {
		return false, fmt.Errorf("failed to upload gin demo source object: %w", err)
	}
	return true, nil
}

func ensureGinDemoJob(ctx context.Context, db *gorm.DB, projectID uuid.UUID, store ginDemoObjectStore, objectKey string) (bool, error) {
	var active models.Job
	err := db.
		Where("project_id = ? AND language = ? AND status IN ?", projectID, ginDemoLanguage, []models.JobStatus{
			models.JobStatusPending,
			models.JobStatusProcessing,
		}).
		Order("created_at DESC").
		First(&active).Error
	if err == nil {
		return false, nil
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return false, err
	}

	info, err := store.StatObject(ctx, objectKey)
	if err != nil {
		return false, fmt.Errorf("failed to fingerprint gin demo source object: %w", err)
	}
	sourceFingerprint := fmt.Sprintf("%s:%d", strings.Trim(info.ETag, `"`), info.Size)
	if sourceFingerprint == ":0" {
		sourceFingerprint = fmt.Sprintf("embedded:%d", len(ginDemoZip))
	}

	var successful models.Job
	err = db.
		Where("project_id = ? AND language = ? AND status = ? AND commit_hash = ?", projectID, ginDemoLanguage, models.JobStatusSuccess, sourceFingerprint).
		Order("completed_at DESC NULLS LAST").
		First(&successful).Error
	if err == nil {
		return false, nil
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return false, err
	}

	job := models.Job{
		ID:         uuid.New(),
		ProjectID:  projectID,
		Status:     models.JobStatusPending,
		JobType:    models.JobTypeCodeAnalysis,
		Priority:   models.PriorityDefault,
		Language:   ginDemoLanguage,
		CommitHash: sourceFingerprint,
	}
	if err := db.Create(&job).Error; err != nil {
		return false, err
	}

	queue.New(db).NotifyJobReady(ctx, ginDemoLanguage)
	return true, nil
}
