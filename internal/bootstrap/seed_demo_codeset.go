package bootstrap

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const maxRemoteDemoArchiveBytes = 100 << 20

type demoCodesetSpec struct {
	ProjectName string
	Description string
	Language    string
	SourceURL   string
	SourceRef   string
	ArchiveURL  string
	LogName     string
}

// DemoCodesetSeedResult summarises what the deployment bootstrap changed.
type DemoCodesetSeedResult struct {
	ProjectID      uuid.UUID
	ProjectCreated bool
	SourceUploaded bool
	JobCreated     bool
	SkippedReason  string
}

func ensureDemoCodesetFromRemoteArchive(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig, spec demoCodesetSpec) (*DemoCodesetSeedResult, error) {
	if !cfg.Enabled {
		return &DemoCodesetSeedResult{SkippedReason: "demo user disabled"}, nil
	}
	if store == nil {
		return nil, fmt.Errorf("%s demo seed requires S3 object store", spec.LogName)
	}
	if strings.TrimSpace(spec.ArchiveURL) == "" {
		return nil, fmt.Errorf("%s demo archive URL is empty", spec.LogName)
	}

	email := strings.TrimSpace(strings.ToLower(cfg.Email))
	if email == "" {
		return nil, errors.New("demo user email is empty")
	}

	var owner models.User
	if err := db.Where("email = ?", email).First(&owner).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &DemoCodesetSeedResult{SkippedReason: "demo user not found"}, nil
		}
		return nil, err
	}

	result := &DemoCodesetSeedResult{}
	project, created, err := ensureDemoProject(db, owner.ID, spec)
	if err != nil {
		return nil, err
	}
	result.ProjectID = project.ID
	result.ProjectCreated = created

	objectKey := s3.GenerateProjectSourcePath(project.ID.String())
	uploaded, err := ensureRemoteDemoSource(ctx, store, objectKey, spec)
	if err != nil {
		return nil, err
	}
	result.SourceUploaded = uploaded

	jobCreated, err := ensureDemoJob(ctx, db, project.ID, store, objectKey, spec)
	if err != nil {
		return nil, err
	}
	result.JobCreated = jobCreated

	slog.Info("Remote demo codeset bootstrap completed",
		"language", spec.Language,
		"project_id", project.ID,
		"project_created", result.ProjectCreated,
		"source_uploaded", result.SourceUploaded,
		"job_created", result.JobCreated)

	return result, nil
}

func ensureDemoProject(db *gorm.DB, ownerID uuid.UUID, spec demoCodesetSpec) (*models.Project, bool, error) {
	var project models.Project
	err := db.
		Where("owner_id = ? AND name = ?", ownerID, spec.ProjectName).
		First(&project).Error
	if err == nil {
		updates := map[string]any{}
		if project.SourceType != models.SourceTypeZipUpload {
			updates["source_type"] = models.SourceTypeZipUpload
		}
		if strings.TrimSpace(project.SourceURL) != spec.SourceURL {
			updates["source_url"] = spec.SourceURL
		}
		if strings.TrimSpace(project.Language) != spec.Language {
			updates["language"] = spec.Language
		}
		if strings.TrimSpace(project.Description) != spec.Description {
			updates["description"] = spec.Description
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
		Name:        spec.ProjectName,
		Description: spec.Description,
		Visibility:  models.VisibilityPrivate,
		SourceType:  models.SourceTypeZipUpload,
		SourceURL:   spec.SourceURL,
		Language:    spec.Language,
	}
	if err := db.Create(&project).Error; err != nil {
		return nil, false, err
	}
	return &project, true, nil
}

func ensureRemoteDemoSource(ctx context.Context, store ginDemoObjectStore, objectKey string, spec demoCodesetSpec) (bool, error) {
	exists, err := store.ObjectExists(ctx, objectKey)
	if err != nil {
		return false, fmt.Errorf("failed to check %s demo source object: %w", spec.LogName, err)
	}
	if exists {
		info, err := store.StatObject(ctx, objectKey)
		if err != nil {
			return false, fmt.Errorf("failed to stat %s demo source object: %w", spec.LogName, err)
		}
		if info.Size > 0 {
			return false, nil
		}
	}

	archive, err := downloadRemoteDemoArchive(ctx, spec)
	if err != nil {
		return false, err
	}
	reader := bytes.NewReader(archive)
	if err := store.Upload(ctx, objectKey, reader, int64(len(archive)), "application/zip"); err != nil {
		return false, fmt.Errorf("failed to upload %s demo source object: %w", spec.LogName, err)
	}
	return true, nil
}

func downloadRemoteDemoArchive(ctx context.Context, spec demoCodesetSpec) ([]byte, error) {
	reqCtx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()

	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, spec.ArchiveURL, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to build %s demo archive request: %w", spec.LogName, err)
	}

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("failed to download %s demo archive: %w", spec.LogName, err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices {
		return nil, fmt.Errorf("failed to download %s demo archive: unexpected status %s", spec.LogName, resp.Status)
	}
	if resp.ContentLength > maxRemoteDemoArchiveBytes {
		return nil, fmt.Errorf("%s demo archive is too large: %d bytes", spec.LogName, resp.ContentLength)
	}

	limited := io.LimitReader(resp.Body, maxRemoteDemoArchiveBytes+1)
	archive, err := io.ReadAll(limited)
	if err != nil {
		return nil, fmt.Errorf("failed to read %s demo archive: %w", spec.LogName, err)
	}
	if len(archive) == 0 {
		return nil, fmt.Errorf("%s demo archive is empty", spec.LogName)
	}
	if len(archive) > maxRemoteDemoArchiveBytes {
		return nil, fmt.Errorf("%s demo archive exceeded %d bytes", spec.LogName, maxRemoteDemoArchiveBytes)
	}
	return archive, nil
}

func ensureDemoJob(ctx context.Context, db *gorm.DB, projectID uuid.UUID, store ginDemoObjectStore, objectKey string, spec demoCodesetSpec) (bool, error) {
	var active models.Job
	err := db.
		Where("project_id = ? AND language = ? AND status IN ?", projectID, spec.Language, []models.JobStatus{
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
		return false, fmt.Errorf("failed to fingerprint %s demo source object: %w", spec.LogName, err)
	}
	sourceFingerprint := fmt.Sprintf("%s:%d", strings.Trim(info.ETag, `"`), info.Size)
	if sourceFingerprint == ":0" {
		sourceFingerprint = fmt.Sprintf("%s:%s", spec.SourceRef, spec.ArchiveURL)
	}

	var successful models.Job
	err = db.
		Where("project_id = ? AND language = ? AND status = ? AND commit_hash = ?", projectID, spec.Language, models.JobStatusSuccess, sourceFingerprint).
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
		Language:   spec.Language,
		CommitHash: sourceFingerprint,
	}
	if err := db.Create(&job).Error; err != nil {
		return false, err
	}

	queue.New(db).NotifyJobReady(ctx, spec.Language)
	return true, nil
}
