package bootstrap

import (
	"bytes"
	"context"
	_ "embed"
	"errors"
	"fmt"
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
	RustDemoProjectName = "mini-redis (default sample)"

	rustDemoDescription = "github.com/tokio-rs/mini-redis v0.3.0 source archive - default Rust deployment sample (tokio async tutorial codebase)"
	rustDemoLanguage    = "rust"
)

//go:embed assets/mini-redis-0.3.0.zip
var rustDemoZip []byte

// RustDemoSeedResult summarises what the deployment bootstrap changed.
type RustDemoSeedResult struct {
	ProjectID      uuid.UUID
	ProjectCreated bool
	SourceUploaded bool
	JobCreated     bool
	SkippedReason  string
}

// EnsureRustDemoCodeset makes the built-in mini-redis sample available
// after deployment. Mirrors EnsureGinDemoCodeset.
func EnsureRustDemoCodeset(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*RustDemoSeedResult, error) {
	if !cfg.Enabled {
		return &RustDemoSeedResult{SkippedReason: "demo user disabled"}, nil
	}
	if store == nil {
		return nil, errors.New("rust demo seed requires S3 object store")
	}
	if len(rustDemoZip) == 0 {
		return nil, errors.New("embedded rust demo zip is empty")
	}

	email := strings.TrimSpace(strings.ToLower(cfg.Email))
	if email == "" {
		return nil, errors.New("demo user email is empty")
	}

	var owner models.User
	if err := db.Where("email = ?", email).First(&owner).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &RustDemoSeedResult{SkippedReason: "demo user not found"}, nil
		}
		return nil, err
	}

	result := &RustDemoSeedResult{}
	project, created, err := ensureRustDemoProject(db, owner.ID)
	if err != nil {
		return nil, err
	}
	result.ProjectID = project.ID
	result.ProjectCreated = created

	objectKey := s3.GenerateProjectSourcePath(project.ID.String())
	uploaded, err := ensureRustDemoSource(ctx, store, objectKey)
	if err != nil {
		return nil, err
	}
	result.SourceUploaded = uploaded

	jobCreated, err := ensureRustDemoJob(ctx, db, project.ID, store, objectKey)
	if err != nil {
		return nil, err
	}
	result.JobCreated = jobCreated

	slog.Info("Rust demo codeset bootstrap completed",
		"project_id", project.ID,
		"project_created", result.ProjectCreated,
		"source_uploaded", result.SourceUploaded,
		"job_created", result.JobCreated)

	return result, nil
}

func ensureRustDemoProject(db *gorm.DB, ownerID uuid.UUID) (*models.Project, bool, error) {
	var project models.Project
	err := db.
		Where("owner_id = ? AND name = ?", ownerID, RustDemoProjectName).
		First(&project).Error
	if err == nil {
		updates := map[string]any{}
		if project.SourceType != models.SourceTypeZipUpload {
			updates["source_type"] = models.SourceTypeZipUpload
		}
		if strings.TrimSpace(project.SourceURL) != "" {
			updates["source_url"] = ""
		}
		if strings.TrimSpace(project.Language) != rustDemoLanguage {
			updates["language"] = rustDemoLanguage
		}
		if strings.TrimSpace(project.Description) != rustDemoDescription {
			updates["description"] = rustDemoDescription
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
		Name:        RustDemoProjectName,
		Description: rustDemoDescription,
		Visibility:  models.VisibilityPrivate,
		SourceType:  models.SourceTypeZipUpload,
		Language:    rustDemoLanguage,
	}
	if err := db.Create(&project).Error; err != nil {
		return nil, false, err
	}
	return &project, true, nil
}

func ensureRustDemoSource(ctx context.Context, store ginDemoObjectStore, objectKey string) (bool, error) {
	exists, err := store.ObjectExists(ctx, objectKey)
	if err != nil {
		return false, fmt.Errorf("failed to check rust demo source object: %w", err)
	}
	if exists {
		info, err := store.StatObject(ctx, objectKey)
		if err != nil {
			return false, fmt.Errorf("failed to stat rust demo source object: %w", err)
		}
		if info.Size == int64(len(rustDemoZip)) {
			return false, nil
		}
	}

	reader := bytes.NewReader(rustDemoZip)
	if err := store.Upload(ctx, objectKey, reader, int64(len(rustDemoZip)), "application/zip"); err != nil {
		return false, fmt.Errorf("failed to upload rust demo source object: %w", err)
	}
	return true, nil
}

func ensureRustDemoJob(ctx context.Context, db *gorm.DB, projectID uuid.UUID, store ginDemoObjectStore, objectKey string) (bool, error) {
	var active models.Job
	err := db.
		Where("project_id = ? AND language = ? AND status IN ?", projectID, rustDemoLanguage, []models.JobStatus{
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
		return false, fmt.Errorf("failed to fingerprint rust demo source object: %w", err)
	}
	sourceFingerprint := fmt.Sprintf("%s:%d", strings.Trim(info.ETag, `"`), info.Size)
	if sourceFingerprint == ":0" {
		sourceFingerprint = fmt.Sprintf("embedded:%d", len(rustDemoZip))
	}

	var successful models.Job
	err = db.
		Where("project_id = ? AND language = ? AND status = ? AND commit_hash = ?", projectID, rustDemoLanguage, models.JobStatusSuccess, sourceFingerprint).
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
		Language:   rustDemoLanguage,
		CommitHash: sourceFingerprint,
	}
	if err := db.Create(&job).Error; err != nil {
		return false, err
	}

	queue.New(db).NotifyJobReady(ctx, rustDemoLanguage)
	return true, nil
}
