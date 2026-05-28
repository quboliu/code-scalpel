package bootstrap

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const maxRemoteDemoArchiveBytes = 100 << 20

// defaultExampleDir is where the 7 默认样例 zip 预置在本地（compose 把仓库根
// example/ 只读挂到这里）。可用 CS_EXAMPLE_DIR 覆盖。所有 seed 都从这里读源码
// archive，不再 //go:embed、不再运行时从 github 下载——每次 .data 清空重部署都
// 从 example/ 自动上传。
const defaultExampleDir = "/app/example"

type demoCodesetSpec struct {
	ProjectName string
	Description string
	Language    string
	SourceURL   string
	SourceRef   string
	// ArchiveFile 是 example 目录下的 zip 文件名（如 redis-7.4.9.zip）。
	ArchiveFile string
	LogName     string
}

// exampleDir returns the local directory holding sample archives.
func exampleDir() string {
	if dir := strings.TrimSpace(os.Getenv("CS_EXAMPLE_DIR")); dir != "" {
		return dir
	}
	return defaultExampleDir
}

// readExampleArchive reads a sample archive zip from the local example dir.
func readExampleArchive(filename string) ([]byte, error) {
	if strings.TrimSpace(filename) == "" {
		return nil, errors.New("example archive filename is empty")
	}
	path := filepath.Join(exampleDir(), filename)
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("failed to read example archive %s: %w", path, err)
	}
	if len(data) == 0 {
		return nil, fmt.Errorf("example archive %s is empty", path)
	}
	if len(data) > maxRemoteDemoArchiveBytes {
		return nil, fmt.Errorf("example archive %s exceeds %d bytes", path, maxRemoteDemoArchiveBytes)
	}
	return data, nil
}

// DemoCodesetSeedResult summarises what the deployment bootstrap changed.
type DemoCodesetSeedResult struct {
	ProjectID      uuid.UUID
	ProjectCreated bool
	SourceUploaded bool
	JobCreated     bool
	SkippedReason  string
}

func ensureDemoCodesetFromLocalArchive(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, cfg config.DemoUserConfig, spec demoCodesetSpec) (*DemoCodesetSeedResult, error) {
	if !cfg.Enabled {
		return &DemoCodesetSeedResult{SkippedReason: "demo user disabled"}, nil
	}
	if store == nil {
		return nil, fmt.Errorf("%s demo seed requires S3 object store", spec.LogName)
	}
	if strings.TrimSpace(spec.ArchiveFile) == "" {
		return nil, fmt.Errorf("%s demo archive file is empty", spec.LogName)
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
	uploaded, err := ensureLocalDemoSource(ctx, store, objectKey, spec)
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

func ensureLocalDemoSource(ctx context.Context, store ginDemoObjectStore, objectKey string, spec demoCodesetSpec) (bool, error) {
	archive, err := readExampleArchive(spec.ArchiveFile)
	if err != nil {
		return false, err
	}

	exists, err := store.ObjectExists(ctx, objectKey)
	if err != nil {
		return false, fmt.Errorf("failed to check %s demo source object: %w", spec.LogName, err)
	}
	if exists {
		info, err := store.StatObject(ctx, objectKey)
		if err != nil {
			return false, fmt.Errorf("failed to stat %s demo source object: %w", spec.LogName, err)
		}
		if info.Size == int64(len(archive)) {
			return false, nil
		}
	}

	reader := bytes.NewReader(archive)
	if err := store.Upload(ctx, objectKey, reader, int64(len(archive)), "application/zip"); err != nil {
		return false, fmt.Errorf("failed to upload %s demo source object: %w", spec.LogName, err)
	}
	return true, nil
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
		sourceFingerprint = fmt.Sprintf("%s:%s", spec.SourceRef, spec.ArchiveFile)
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
