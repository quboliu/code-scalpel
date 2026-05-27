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
	JavaDemoProjectName = "spring-core (default sample)"

	javaDemoDescription = "github.com/spring-projects/spring-framework v6.2.0 spring-core 子模块源码 - 默认 Java 部署样例（1000+ Java 文件，Spring IoC / Reflection 核心）"
	javaDemoLanguage    = "java"
)

//go:embed assets/spring-core-6.2.0.zip
var javaDemoZip []byte

// JavaDemoSeedResult summarises what the deployment bootstrap changed.
type JavaDemoSeedResult struct {
	ProjectID      uuid.UUID
	ProjectCreated bool
	SourceUploaded bool
	JobCreated     bool
	SkippedReason  string
}

// EnsureJavaDemoCodeset makes the built-in spring-petclinic sample available
// after deployment. Mirrors EnsureGinDemoCodeset.
func EnsureJavaDemoCodeset(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig) (*JavaDemoSeedResult, error) {
	if !cfg.Enabled {
		return &JavaDemoSeedResult{SkippedReason: "demo user disabled"}, nil
	}
	if store == nil {
		return nil, errors.New("java demo seed requires S3 object store")
	}
	if len(javaDemoZip) == 0 {
		return nil, errors.New("embedded java demo zip is empty")
	}

	email := strings.TrimSpace(strings.ToLower(cfg.Email))
	if email == "" {
		return nil, errors.New("demo user email is empty")
	}

	var owner models.User
	if err := db.Where("email = ?", email).First(&owner).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &JavaDemoSeedResult{SkippedReason: "demo user not found"}, nil
		}
		return nil, err
	}

	result := &JavaDemoSeedResult{}
	project, created, err := ensureJavaDemoProject(db, owner.ID)
	if err != nil {
		return nil, err
	}
	result.ProjectID = project.ID
	result.ProjectCreated = created

	objectKey := s3.GenerateProjectSourcePath(project.ID.String())
	uploaded, err := ensureJavaDemoSource(ctx, store, objectKey)
	if err != nil {
		return nil, err
	}
	result.SourceUploaded = uploaded

	jobCreated, err := ensureJavaDemoJob(ctx, db, project.ID, store, objectKey)
	if err != nil {
		return nil, err
	}
	result.JobCreated = jobCreated

	slog.Info("Java demo codeset bootstrap completed",
		"project_id", project.ID,
		"project_created", result.ProjectCreated,
		"source_uploaded", result.SourceUploaded,
		"job_created", result.JobCreated)

	return result, nil
}

func ensureJavaDemoProject(db *gorm.DB, ownerID uuid.UUID) (*models.Project, bool, error) {
	var project models.Project
	err := db.
		Where("owner_id = ? AND name = ?", ownerID, JavaDemoProjectName).
		First(&project).Error
	if err == nil {
		updates := map[string]any{}
		if project.SourceType != models.SourceTypeZipUpload {
			updates["source_type"] = models.SourceTypeZipUpload
		}
		if strings.TrimSpace(project.SourceURL) != "" {
			updates["source_url"] = ""
		}
		if strings.TrimSpace(project.Language) != javaDemoLanguage {
			updates["language"] = javaDemoLanguage
		}
		if strings.TrimSpace(project.Description) != javaDemoDescription {
			updates["description"] = javaDemoDescription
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
		Name:        JavaDemoProjectName,
		Description: javaDemoDescription,
		Visibility:  models.VisibilityPrivate,
		SourceType:  models.SourceTypeZipUpload,
		Language:    javaDemoLanguage,
	}
	if err := db.Create(&project).Error; err != nil {
		return nil, false, err
	}
	return &project, true, nil
}

func ensureJavaDemoSource(ctx context.Context, store ginDemoObjectStore, objectKey string) (bool, error) {
	exists, err := store.ObjectExists(ctx, objectKey)
	if err != nil {
		return false, fmt.Errorf("failed to check java demo source object: %w", err)
	}
	if exists {
		info, err := store.StatObject(ctx, objectKey)
		if err != nil {
			return false, fmt.Errorf("failed to stat java demo source object: %w", err)
		}
		if info.Size == int64(len(javaDemoZip)) {
			return false, nil
		}
	}

	reader := bytes.NewReader(javaDemoZip)
	if err := store.Upload(ctx, objectKey, reader, int64(len(javaDemoZip)), "application/zip"); err != nil {
		return false, fmt.Errorf("failed to upload java demo source object: %w", err)
	}
	return true, nil
}

func ensureJavaDemoJob(ctx context.Context, db *gorm.DB, projectID uuid.UUID, store ginDemoObjectStore, objectKey string) (bool, error) {
	var active models.Job
	err := db.
		Where("project_id = ? AND language = ? AND status IN ?", projectID, javaDemoLanguage, []models.JobStatus{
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
		return false, fmt.Errorf("failed to fingerprint java demo source object: %w", err)
	}
	sourceFingerprint := fmt.Sprintf("%s:%d", strings.Trim(info.ETag, `"`), info.Size)
	if sourceFingerprint == ":0" {
		sourceFingerprint = fmt.Sprintf("embedded:%d", len(javaDemoZip))
	}

	var successful models.Job
	err = db.
		Where("project_id = ? AND language = ? AND status = ? AND commit_hash = ?", projectID, javaDemoLanguage, models.JobStatusSuccess, sourceFingerprint).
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
		Language:   javaDemoLanguage,
		CommitHash: sourceFingerprint,
	}
	if err := db.Create(&job).Error; err != nil {
		return false, err
	}

	queue.New(db).NotifyJobReady(ctx, javaDemoLanguage)
	return true, nil
}
