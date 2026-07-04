package bootstrap

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/md5"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/queue"
	"github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const (
	maxExampleDemoArchiveBytes int64 = 100 << 20
	maxSeedAssetArchiveBytes   int64 = 5 << 30
)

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
	info, err := os.Stat(path)
	if err != nil {
		return nil, fmt.Errorf("failed to stat example archive %s: %w", path, err)
	}
	if info.Size() > maxExampleDemoArchiveBytes {
		return nil, fmt.Errorf("example archive %s exceeds %d bytes", path, maxExampleDemoArchiveBytes)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("failed to read example archive %s: %w", path, err)
	}
	if len(data) == 0 {
		return nil, fmt.Errorf("example archive %s is empty", path)
	}
	return data, nil
}

// DemoCodesetSeedResult summarizes what the deployment bootstrap changed.
type DemoCodesetSeedResult struct {
	ProjectID      uuid.UUID
	ProjectCreated bool
	SourceUploaded bool
	JobCreated     bool
	SkippedReason  string
}

type demoArchiveSource struct {
	Size    int64
	Open    func() (io.ReadCloser, error)
	Matches func(*s3.ObjectInfo) bool
}

type seedArchiveFile struct {
	Path   string
	Size   int64
	SHA256 string
	MD5    string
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

	archive, err := readExampleArchive(spec.ArchiveFile)
	if err != nil {
		return nil, err
	}
	return ensureDemoCodesetFromArchiveBytes(ctx, db, store, cfg.Email, spec, archive)
}

func ensureDemoCodesetFromArchiveBytes(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, ownerEmail string, spec demoCodesetSpec, archive []byte) (*DemoCodesetSeedResult, error) {
	if len(archive) > int(maxExampleDemoArchiveBytes) {
		return nil, fmt.Errorf("%s demo archive exceeds %d bytes", spec.LogName, maxExampleDemoArchiveBytes)
	}
	source := demoArchiveSource{
		Size: int64(len(archive)),
		Open: func() (io.ReadCloser, error) {
			return io.NopCloser(bytes.NewReader(archive)), nil
		},
		Matches: func(info *s3.ObjectInfo) bool {
			return archiveMatchesObjectInfo(archive, info)
		},
	}
	return ensureDemoCodesetFromArchiveSource(ctx, db, store, ownerEmail, spec, source)
}

func ensureDemoCodesetFromArchiveFile(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, ownerEmail string, spec demoCodesetSpec, archive seedArchiveFile) (*DemoCodesetSeedResult, error) {
	source := demoArchiveSource{
		Size: archive.Size,
		Open: func() (io.ReadCloser, error) {
			return os.Open(archive.Path)
		},
		Matches: func(info *s3.ObjectInfo) bool {
			return archiveFileMatchesObjectInfo(archive.Size, archive.MD5, info)
		},
	}
	return ensureDemoCodesetFromArchiveSource(ctx, db, store, ownerEmail, spec, source)
}

func ensureDemoCodesetFromArchiveSource(ctx context.Context, db *gorm.DB, store ginDemoObjectStore, ownerEmail string, spec demoCodesetSpec, source demoArchiveSource) (*DemoCodesetSeedResult, error) {
	if store == nil {
		return nil, fmt.Errorf("%s demo seed requires S3 object store", spec.LogName)
	}
	if source.Size <= 0 {
		return nil, fmt.Errorf("%s demo archive is empty", spec.LogName)
	}
	if source.Open == nil {
		return nil, fmt.Errorf("%s demo archive source is not readable", spec.LogName)
	}

	email := strings.TrimSpace(strings.ToLower(ownerEmail))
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
	project, created, sourceChanged, err := ensureDemoProject(db, owner.ID, spec)
	if err != nil {
		return nil, err
	}
	result.ProjectID = project.ID
	result.ProjectCreated = created

	objectKey := s3.GenerateProjectSourcePath(project.ID.String())
	uploaded, err := ensureLocalDemoSource(ctx, store, objectKey, spec, source, sourceChanged)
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

func ensureDemoProject(db *gorm.DB, ownerID uuid.UUID, spec demoCodesetSpec) (*models.Project, bool, bool, error) {
	var project models.Project
	err := db.
		Where("owner_id = ? AND name = ?", ownerID, spec.ProjectName).
		First(&project).Error
	if err == nil {
		updates := map[string]any{}
		sourceChanged := strings.TrimSpace(project.SourceURL) != spec.SourceURL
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
				return nil, false, false, err
			}
			if err := db.First(&project, "id = ?", project.ID).Error; err != nil {
				return nil, false, false, err
			}
		}
		return &project, false, sourceChanged, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, false, false, err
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
		return nil, false, false, err
	}
	return &project, true, true, nil
}

func ensureLocalDemoSource(ctx context.Context, store ginDemoObjectStore, objectKey string, spec demoCodesetSpec, source demoArchiveSource, forceUpload bool) (bool, error) {
	exists, err := store.ObjectExists(ctx, objectKey)
	if err != nil {
		return false, fmt.Errorf("failed to check %s demo source object: %w", spec.LogName, err)
	}
	if exists && !forceUpload {
		info, err := store.StatObject(ctx, objectKey)
		if err != nil {
			return false, fmt.Errorf("failed to stat %s demo source object: %w", spec.LogName, err)
		}
		if source.Matches != nil && source.Matches(info) {
			return false, nil
		}
	}

	reader, err := source.Open()
	if err != nil {
		return false, fmt.Errorf("failed to open %s demo source object: %w", spec.LogName, err)
	}
	defer reader.Close()
	if err := store.Upload(ctx, objectKey, reader, source.Size, "application/zip"); err != nil {
		return false, fmt.Errorf("failed to upload %s demo source object: %w", spec.LogName, err)
	}
	return true, nil
}

func archiveMatchesObjectInfo(archive []byte, info *s3.ObjectInfo) bool {
	if info == nil || info.Size != int64(len(archive)) {
		return false
	}
	etag := strings.ToLower(strings.Trim(strings.TrimSpace(info.ETag), `"`))
	if len(etag) != 32 || strings.Contains(etag, "-") {
		return true
	}
	return etag == md5Hex(archive)
}

func archiveFileMatchesObjectInfo(size int64, md5 string, info *s3.ObjectInfo) bool {
	if info == nil || info.Size != size {
		return false
	}
	etag := strings.ToLower(strings.Trim(strings.TrimSpace(info.ETag), `"`))
	if len(etag) != 32 || strings.Contains(etag, "-") {
		return true
	}
	return etag == strings.ToLower(strings.TrimSpace(md5))
}

func md5Hex(data []byte) string {
	sum := md5.Sum(data)
	return hex.EncodeToString(sum[:])
}

func zipDirectoryArchiveFile(root string, maxBytes int64) (seedArchiveFile, error) {
	root = filepath.Clean(root)
	files, err := seedArchiveFiles(root)
	if err != nil {
		return seedArchiveFile{}, err
	}

	tmp, err := os.CreateTemp("", "code-scalpel-seed-assets-*.zip")
	if err != nil {
		return seedArchiveFile{}, fmt.Errorf("create seed repo archive temp file: %w", err)
	}
	archive := seedArchiveFile{Path: tmp.Name()}
	cleanupOnError := true
	defer func() {
		_ = tmp.Close()
		if cleanupOnError {
			_ = os.Remove(archive.Path)
		}
	}()

	sha := sha256.New()
	md5Hash := md5.New()
	limited := &limitedCountingWriter{
		w:   io.MultiWriter(tmp, sha, md5Hash),
		max: maxBytes,
	}
	zw := zip.NewWriter(limited)
	for _, path := range files {
		if err := addSeedArchiveFile(zw, root, path); err != nil {
			_ = zw.Close()
			return seedArchiveFile{}, err
		}
	}
	if err := zw.Close(); err != nil {
		return seedArchiveFile{}, fmt.Errorf("close seed repo archive: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return seedArchiveFile{}, fmt.Errorf("flush seed repo archive: %w", err)
	}

	archive.Size = limited.n
	archive.SHA256 = hex.EncodeToString(sha.Sum(nil))
	archive.MD5 = hex.EncodeToString(md5Hash.Sum(nil))
	cleanupOnError = false
	return archive, nil
}

func seedArchiveFiles(root string) ([]string, error) {
	var files []string
	if err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if path == root {
			return nil
		}
		name := entry.Name()
		if entry.IsDir() {
			if shouldSkipSeedArchiveDir(name) {
				return filepath.SkipDir
			}
			return nil
		}
		if entry.Type()&os.ModeSymlink != 0 {
			return nil
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		if !info.Mode().IsRegular() {
			return nil
		}
		files = append(files, path)
		return nil
	}); err != nil {
		return nil, fmt.Errorf("walk seed repo %s: %w", root, err)
	}
	if len(files) == 0 {
		return nil, fmt.Errorf("seed repo %s has no regular files", root)
	}
	sort.Strings(files)
	return files, nil
}

func addSeedArchiveFile(zw *zip.Writer, root, path string) error {
	info, err := os.Stat(path)
	if err != nil {
		return fmt.Errorf("stat seed repo file %s: %w", path, err)
	}
	rel, err := filepath.Rel(root, path)
	if err != nil {
		return fmt.Errorf("rel seed repo file %s: %w", path, err)
	}
	rel = filepath.ToSlash(rel)
	header := &zip.FileHeader{
		Name:     rel,
		Method:   zip.Deflate,
		Modified: time.Date(1980, 1, 1, 0, 0, 0, 0, time.UTC),
	}
	header.SetMode(info.Mode().Perm())
	writer, err := zw.CreateHeader(header)
	if err != nil {
		return fmt.Errorf("create seed repo zip entry %s: %w", rel, err)
	}
	file, err := os.Open(path)
	if err != nil {
		return fmt.Errorf("open seed repo file %s: %w", path, err)
	}
	defer file.Close()
	if _, err := io.Copy(writer, file); err != nil {
		return fmt.Errorf("write seed repo zip entry %s: %w", rel, err)
	}
	return nil
}

func shouldSkipSeedArchiveDir(name string) bool {
	switch name {
	case ".git", ".hg", ".svn", "node_modules", ".next", "dist", "build", "target", ".cache", "coverage":
		return true
	default:
		return false
	}
}

type limitedCountingWriter struct {
	w   io.Writer
	n   int64
	max int64
}

func (w *limitedCountingWriter) Write(p []byte) (int, error) {
	if w.max > 0 && w.n+int64(len(p)) > w.max {
		return 0, fmt.Errorf("seed repo archive exceeds %d bytes", w.max)
	}
	n, err := w.w.Write(p)
	w.n += int64(n)
	return n, err
}

func ensureDemoJob(ctx context.Context, db *gorm.DB, projectID uuid.UUID, store ginDemoObjectStore, objectKey string, spec demoCodesetSpec) (bool, error) {
	var active models.Job
	err := db.
		Where("project_id = ? AND language = ? AND job_type = ? AND status IN ?", projectID, spec.Language, models.JobTypeCodeAnalysis, []models.JobStatus{
			models.JobStatusPending,
			models.JobStatusProcessing,
		}).
		Order("created_at DESC").
		First(&active).Error
	if err == nil {
		return false, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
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
		Where("project_id = ? AND language = ? AND job_type = ? AND status = ? AND commit_hash = ?",
			projectID, spec.Language, models.JobTypeCodeAnalysis, models.JobStatusSuccess, sourceFingerprint).
		Order("completed_at DESC NULLS LAST").
		First(&successful).Error
	if err == nil {
		return false, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return false, err
	}

	job := models.Job{
		ID:         uuid.New(),
		ProjectID:  projectID,
		Status:     models.JobStatusPending,
		JobType:    models.JobTypeCodeAnalysis,
		Priority:   models.PriorityDefault,
		QueueLane:  models.JobQueueLaneBatch,
		Language:   spec.Language,
		CommitHash: sourceFingerprint,
	}
	if err := db.Create(&job).Error; err != nil {
		return false, err
	}

	queue.New(db).NotifyJobReady(ctx, spec.Language)
	return true, nil
}
