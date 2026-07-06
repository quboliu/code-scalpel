package space

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	"github.com/quboliu/code-scalpel/backend/pkg/cache"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// maxSpaceUploadBytes caps any single payload accepted by the JSON / multipart
// content endpoints (UpdateContent / CreateItem / UploadFile). Above this size,
// callers must use the presigned multipart endpoint (/upload/init + /upload/
// complete) which streams directly to MinIO without buffering through the API.
//
// task 202605240923-m1-T3: raised from 5 MiB to 100 MiB so big CSV /
// Excalidraw / Markdown payloads ride the normal path; CAS blob router still
// inlines anything ≤ 16 KiB and ships larger blobs to MinIO transparently.
//
// task 202605241104-FU bug fix: dropped the redundant maxInlineSpaceBytes
// constant — it was a pre-CAS hard reject at 1 MiB that rejected legitimate
// large Markdown files even though the CAS router was already capable of
// shipping them to MinIO.
const maxSpaceUploadBytes = 100 * 1024 * 1024

var (
	ErrProjectNotFound    = errors.New("project not found")
	ErrNotAuthorized      = errors.New("not authorized to access this project")
	ErrInvalidPath        = errors.New("invalid space path")
	ErrItemNotFound       = errors.New("space item not found")
	ErrItemAlreadyExists  = errors.New("space item already exists")
	ErrRevisionConflict   = errors.New("space revision conflict")
	ErrSpaceProtectedItem = errors.New("space protected item")
	ErrSpaceTargetExists  = errors.New("space target already exists")
	ErrSpaceNotFound      = errors.New("space item not found")
	ErrUnsupportedContent = errors.New("unsupported content")
	ErrUploadTooLarge     = errors.New("space upload too large")
)

// DocCollectionPromoter is the minimal interface space.Service needs to promote
// a Space file into a Document. Using an interface instead of a concrete type
// avoids an import cycle between space ↔ doccollection.
//
// task 202606012200-phase-c2-promote
type DocCollectionPromoter interface {
	CreateFromSpaceFile(userID, spaceItemID uuid.UUID, title, markdown string, spaceUpdatedAt time.Time) (*models.Document, error)
}

type Service struct {
	db    *gorm.DB
	blobs *blobStoreContext
	// task 202605241104-space-storage-followups (FU1): optional Redis
	// cache. Nil-tolerant — service methods skip cache when nil so
	// sqlmock-driven unit tests and dev environments without Redis stay
	// functional.
	cache *cache.Client
	// docPromoter is optional. When non-nil, PromoteFile delegates Document
	// creation to the doccollection service.
	// task 202606012200-phase-c2-promote
	docPromoter DocCollectionPromoter
}

type PublishGeneratedMarkdownRequest struct {
	Path            string
	Content         string
	Visibility      string
	ChangeSummary   string
	Overwrite       bool
	SourceSessionID *uuid.UUID
	Metadata        map[string]any
}

// NewService wires the Space service.
//
// s3Client may be nil — when nil, the content router transparently falls
// back to the legacy inline-only path (used by sqlmock-driven unit tests
// and dev environments that haven't enabled MinIO yet).
//
// cacheClient may also be nil — methods automatically bypass cache
// (cache.NewClient already returns a noop client for empty endpoints,
// so the only nil case in practice is sqlmock tests).
//
// task 202605240923-m1-T3, FU1.
func NewService(db *gorm.DB, s3Client *s3client.Client, cacheClient *cache.Client) *Service {
	return &Service{
		db:    db,
		blobs: &blobStoreContext{s3: s3Client},
		cache: cacheClient,
	}
}

// WithDocPromoter injects the doccollection promoter so PromoteFile works.
// Returns s for chaining.
// task 202606012200-phase-c2-promote
func (s *Service) WithDocPromoter(p DocCollectionPromoter) *Service {
	s.docPromoter = p
	return s
}

// PromoteFile 将指定 SpaceItem（markdown 文件）的当前内容拷贝为一篇独立 Document。
// 语义：提升 = 拷贝 + 溯源，Space 原文件不变、不双向同步。
//
// 校验规则：
//   - itemId 必须属于 caller（owner_id == caller），否则返回 ErrItemNotFound（不泄露存在性）
//   - item_type 必须为 file，否则 ErrItemNotFound
//   - file_kind 必须为 markdown，否则 ErrUnsupportedContent
//
// task 202606012200-phase-c2-promote
func (s *Service) PromoteFile(ctx context.Context, itemID, callerID uuid.UUID) (*models.Document, error) {
	if s.docPromoter == nil {
		return nil, errors.New("promote: doc collection service not configured")
	}

	// 1. 查 SpaceItem，要求 owner_id == callerID（防越权，不暴露他人文件存在性）。
	var item models.ProjectSpaceItem
	if err := s.db.WithContext(ctx).
		Where("id = ? AND owner_id = ?", itemID, callerID).
		First(&item).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrItemNotFound
		}
		return nil, err
	}

	// 2. 类型校验
	if item.ItemType != models.SpaceItemTypeFile {
		return nil, ErrItemNotFound
	}
	if item.FileKind != models.SpaceFileKindMarkdown {
		return nil, ErrUnsupportedContent
	}
	// 画像卡（profile-card 中/英）不是文章，禁止接入为 Document。
	if isProfileCardFileName(item.Name) {
		return nil, ErrUnsupportedContent
	}

	// 3. 读当前内容（走内存 revision，不走 GetContent 以避免 project 鉴权重复）。
	var markdown string
	if item.CurrentRevisionID != nil {
		var rev models.ProjectSpaceRevision
		if err := s.db.WithContext(ctx).First(&rev, "id = ?", *item.CurrentRevisionID).Error; err == nil {
			markdown = rev.ContentText
			// 若 revision 指向对象存储，尝试加载
			if markdown == "" && rev.BlobID != nil && s.blobs != nil {
				var blob models.ProjectSpaceBlob
				if bErr := s.db.WithContext(ctx).First(&blob, "id = ?", *rev.BlobID).Error; bErr == nil {
					data, _ := s.blobs.loadBlobBytes(ctx, &blob)
					markdown = string(data)
				}
			}
		}
	}

	// 4. 委托 doccollection service 建 Document（幂等 get-or-create）；
	//    传 space 文件更新时间，供「打开刷新」判断 space 是否比 doc 新。
	return s.docPromoter.CreateFromSpaceFile(callerID, itemID, item.Name, markdown, item.UpdatedAt)
}

// WriteBackDocumentMarkdown 把接入文档（Document）的新 markdown 回写为来源 space 文件
// 的新 revision（双向绑定 Document→space）。best-effort 语义：
//   - 来源 SpaceItem 不存在 / 非本人 / 非 markdown → 返回 nil（链接失效，静默跳过）
//   - 内容与当前 revision 校验和一致 → no-op（不建空 revision）
//   - 否则复用 createRevision（CAS / 版本链 / parent）+ 失效 tree 缓存
//
// task 202606051346-codeset-document-two-way-binding。
func (s *Service) WriteBackDocumentMarkdown(ctx context.Context, spaceItemID, userID uuid.UUID, markdown, summary string) error {
	var projectID uuid.UUID
	var changed bool
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var row models.ProjectSpaceItem
		if err := tx.Where("id = ? AND owner_id = ?", spaceItemID, userID).First(&row).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil // 链接失效 / 无权 → 跳过
			}
			return err
		}
		if row.ItemType != models.SpaceItemTypeFile || row.FileKind != models.SpaceFileKindMarkdown {
			return nil
		}
		// 内容未变（按 sha256 校验和比对，不内联 blob）→ 不建空 revision
		if row.CurrentRevisionID != nil {
			var cur models.ProjectSpaceRevision
			if err := tx.First(&cur, "id = ?", *row.CurrentRevisionID).Error; err == nil {
				sum := sha256.Sum256([]byte(markdown))
				if cur.ChecksumSHA256 == hex.EncodeToString(sum[:]) {
					return nil
				}
			}
		}
		if summary == "" {
			summary = "来自 Document 编辑回写"
		}
		if _, err := s.createRevision(ctx, tx, &row, userID, markdown, summary); err != nil {
			return err
		}
		projectID = row.ProjectID
		changed = true
		return nil
	})
	if err != nil {
		return err
	}
	if changed {
		s.invalidateProjectTreeCache(ctx, projectID)
	}
	return nil
}

func (s *Service) ListTree(ctx context.Context, projectID, userID uuid.UUID) (*SpaceTreeResponse, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, false); err != nil {
		return nil, err
	}
	// task 202605241104-FU1: cache-aside on `space:tree:{project_id}`.
	// Authorization stays per-request (above) so cached tree can't leak
	// across projects. visibility filter is part of the cached payload —
	// owner_id varies but project-scoped trees normally fan out to the
	// project_visibility branch, so cache hit ratio stays high.
	cacheKey := treeCacheKey(projectID)
	if cached, ok := s.tryReadTreeCache(ctx, cacheKey); ok {
		return cached, nil
	}
	tree, err := s.loadTreeFromDB(ctx, projectID, userID, cacheKey)
	if err != nil {
		return nil, err
	}
	return tree, nil
}

// loadTreeFromDB is the cache-miss path for ListTree. Wrapped in a
// singleflight Do so 5 000 concurrent misses against the same project
// only round-trip the DB once.
func (s *Service) loadTreeFromDB(ctx context.Context, projectID, userID uuid.UUID, cacheKey string) (*SpaceTreeResponse, error) {
	if s.cache == nil {
		// No cache configured — straight DB load.
		return s.fetchTreeRows(ctx, projectID, userID)
	}
	val, err := s.cache.DoOnce(cacheKey, func() (any, error) {
		// Re-check cache inside the singleflight critical section: another
		// caller may have populated it between our miss and our turn.
		if cached, ok := s.tryReadTreeCache(ctx, cacheKey); ok {
			return cached, nil
		}
		tree, err := s.fetchTreeRows(ctx, projectID, userID)
		if err != nil {
			return nil, err
		}
		if payload, mErr := json.Marshal(tree); mErr == nil {
			_ = s.cache.SetEX(ctx, cacheKey, payload, 60*time.Second)
		}
		return tree, nil
	})
	if err != nil {
		return nil, err
	}
	tree, ok := val.(*SpaceTreeResponse)
	if !ok {
		return s.fetchTreeRows(ctx, projectID, userID)
	}
	return tree, nil
}

func (s *Service) fetchTreeRows(ctx context.Context, projectID, userID uuid.UUID) (*SpaceTreeResponse, error) {
	start := time.Now()
	defer func() {
		metrics.SpaceTreeQueryDuration.Observe(time.Since(start).Seconds())
	}()
	var items []models.ProjectSpaceItem
	if err := s.db.WithContext(ctx).
		Where("project_id = ? AND (visibility = ? OR owner_id = ?)", projectID, models.SpaceVisibilityProject, userID).
		Order("path ASC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	return buildTree(items), nil
}

// tryReadTreeCache returns (tree, true) on a hit. Silently treats decode
// failures as misses so a poisoned cache entry doesn't bring the page
// down — the next write will DEL the key and the next read will refill.
func (s *Service) tryReadTreeCache(ctx context.Context, key string) (*SpaceTreeResponse, bool) {
	if s.cache == nil {
		return nil, false
	}
	raw, err := s.cache.GetBytes(ctx, key)
	if err != nil || len(raw) == 0 {
		return nil, false
	}
	var tree SpaceTreeResponse
	if err := json.Unmarshal(raw, &tree); err != nil {
		return nil, false
	}
	return &tree, true
}

// invalidateProjectTreeCache is called from every write path right
// after the DB transaction commits. We DEL the tree key (not SET) so
// the next read pulls fresh DB state — eliminates the rollback race
// where a SET could leave Redis ahead of the source of truth.
//
// task 202605241104-FU1.
func (s *Service) invalidateProjectTreeCache(ctx context.Context, projectID uuid.UUID) {
	if s.cache == nil {
		return
	}
	_ = s.cache.Del(ctx, treeCacheKey(projectID))
}

func treeCacheKey(projectID uuid.UUID) string {
	return fmt.Sprintf("space:tree:%s", projectID.String())
}

func revisionCacheKey(revisionID uuid.UUID) string {
	return fmt.Sprintf("space:content:%s", revisionID.String())
}

func mustMarshalSpaceMetadata(value map[string]any) string {
	if len(value) == 0 {
		return "{}"
	}
	b, err := json.Marshal(value)
	if err != nil {
		return "{}"
	}
	return string(b)
}

func (s *Service) CreateItem(ctx context.Context, projectID, userID uuid.UUID, req CreateItemRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	project, err := s.authorizeProject(ctx, projectID, userID, true)
	if err != nil {
		return nil, nil, err
	}
	cleanPath, err := cleanSpacePath(req.Path)
	if err != nil {
		return nil, nil, err
	}
	itemType := req.ItemType
	if itemType == "" {
		itemType = models.SpaceItemTypeFile
	}
	if itemType != models.SpaceItemTypeFile && itemType != models.SpaceItemTypeDirectory {
		return nil, nil, ErrUnsupportedContent
	}
	visibility := req.Visibility
	if visibility == "" {
		visibility = models.SpaceVisibilityProject
	}
	if visibility != models.SpaceVisibilityProject && visibility != models.SpaceVisibilityPrivate {
		return nil, nil, ErrUnsupportedContent
	}
	kind, mime, ext := inferFileKind(cleanPath, itemType)
	now := time.Now()

	var item models.ProjectSpaceItem
	var rev *models.ProjectSpaceRevision
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.ensureParentDirs(ctx, tx, project, userID, cleanPath, visibility); err != nil {
			return err
		}
		parentID, err := s.findParentID(ctx, tx, projectID, cleanPath)
		if err != nil {
			return err
		}
		var duplicate int64
		if err := tx.Model(&models.ProjectSpaceItem{}).Where("project_id = ? AND path = ?", projectID, cleanPath).Count(&duplicate).Error; err != nil {
			return err
		}
		if duplicate > 0 {
			return ErrItemAlreadyExists
		}
		item = models.ProjectSpaceItem{
			ProjectID:      projectID,
			OwnerID:        project.OwnerID,
			ParentID:       parentID,
			Path:           cleanPath,
			Name:           path.Base(cleanPath),
			ItemType:       itemType,
			FileKind:       kind,
			MimeType:       mime,
			Extension:      ext,
			StorageBackend: models.SpaceStorageInline,
			SourceKind:     models.SpaceSourceManual,
			Visibility:     visibility,
			Metadata:       "{}",
			CreatedBy:      userID,
			UpdatedBy:      userID,
			CreatedAt:      now,
			UpdatedAt:      now,
		}
		if err := tx.Create(&item).Error; err != nil {
			return err
		}
		// task 202605240923-m1-T6: write path_ltree for the new item using
		// physical-ID materialized path. Stable across renames.
		if err := updateItemLtree(ctx, tx, &item); err != nil {
			return err
		}
		if itemType == models.SpaceItemTypeFile {
			created, err := s.createRevision(ctx, tx, &item, userID, req.Content, req.ChangeSummary)
			if err != nil {
				return err
			}
			rev = created
		}
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	// task 202605241104-FU1: tree changed → drop the project tree cache.
	s.invalidateProjectTreeCache(ctx, projectID)
	return &item, rev, nil
}

func (s *Service) PublishGeneratedMarkdown(ctx context.Context, projectID, userID uuid.UUID, req PublishGeneratedMarkdownRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	project, err := s.authorizeProject(ctx, projectID, userID, true)
	if err != nil {
		return nil, nil, err
	}
	cleanPath, err := cleanSpacePath(req.Path)
	if err != nil {
		return nil, nil, err
	}
	if filepath.Ext(cleanPath) == "" {
		cleanPath += ".md"
	}
	kind, mime, ext := inferFileKind(cleanPath, models.SpaceItemTypeFile)
	if kind != models.SpaceFileKindMarkdown {
		return nil, nil, ErrUnsupportedContent
	}
	visibility := req.Visibility
	if visibility == "" {
		visibility = models.SpaceVisibilityProject
	}
	if visibility != models.SpaceVisibilityProject && visibility != models.SpaceVisibilityPrivate {
		return nil, nil, ErrUnsupportedContent
	}
	metadata := mustMarshalSpaceMetadata(req.Metadata)
	now := time.Now()

	var item models.ProjectSpaceItem
	var rev *models.ProjectSpaceRevision
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.ensureParentDirs(ctx, tx, project, userID, cleanPath, visibility); err != nil {
			return err
		}
		parentID, err := s.findParentID(ctx, tx, projectID, cleanPath)
		if err != nil {
			return err
		}

		var existing models.ProjectSpaceItem
		findErr := tx.WithContext(ctx).
			Where("project_id = ? AND path = ?", projectID, cleanPath).
			First(&existing).Error
		switch {
		case findErr == nil:
			if existing.ItemType != models.SpaceItemTypeFile {
				return ErrUnsupportedContent
			}
			if !req.Overwrite {
				return ErrItemAlreadyExists
			}
			if err := tx.WithContext(ctx).Model(&existing).Updates(map[string]any{
				"source_kind":       models.SpaceSourceGenerated,
				"source_session_id": req.SourceSessionID,
				"metadata":          metadata,
				"visibility":        visibility,
				"updated_by":        userID,
				"updated_at":        now,
			}).Error; err != nil {
				return err
			}
			existing.SourceKind = models.SpaceSourceGenerated
			existing.SourceSessionID = req.SourceSessionID
			existing.Metadata = metadata
			existing.Visibility = visibility
			item = existing
		case errors.Is(findErr, gorm.ErrRecordNotFound):
			item = models.ProjectSpaceItem{
				ProjectID:       projectID,
				OwnerID:         project.OwnerID,
				ParentID:        parentID,
				Path:            cleanPath,
				Name:            path.Base(cleanPath),
				ItemType:        models.SpaceItemTypeFile,
				FileKind:        kind,
				MimeType:        mime,
				Extension:       ext,
				StorageBackend:  models.SpaceStorageInline,
				SourceKind:      models.SpaceSourceGenerated,
				SourceSessionID: req.SourceSessionID,
				Visibility:      visibility,
				Metadata:        metadata,
				CreatedBy:       userID,
				UpdatedBy:       userID,
				CreatedAt:       now,
				UpdatedAt:       now,
			}
			if err := tx.Create(&item).Error; err != nil {
				return err
			}
			if err := updateItemLtree(ctx, tx, &item); err != nil {
				return err
			}
		default:
			return findErr
		}

		summary := req.ChangeSummary
		if strings.TrimSpace(summary) == "" {
			summary = "从 Workbench Doc 发布"
		}
		rev, err = s.createRevision(ctx, tx, &item, userID, req.Content, summary)
		return err
	})
	if err != nil {
		return nil, nil, err
	}
	s.invalidateProjectTreeCache(ctx, projectID)
	return &item, rev, nil
}

func (s *Service) UploadFile(ctx context.Context, projectID, userID uuid.UUID, filePath string, data []byte, mimeType string, visibility string) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	project, err := s.authorizeProject(ctx, projectID, userID, true)
	if err != nil {
		return nil, nil, err
	}
	if len(data) > maxSpaceUploadBytes {
		return nil, nil, ErrUploadTooLarge
	}
	cleanPath, err := cleanSpacePath(filePath)
	if err != nil {
		return nil, nil, err
	}
	if visibility == "" {
		visibility = models.SpaceVisibilityProject
	}
	if visibility != models.SpaceVisibilityProject && visibility != models.SpaceVisibilityPrivate {
		return nil, nil, ErrUnsupportedContent
	}
	kind, inferredMime, ext := inferFileKind(cleanPath, models.SpaceItemTypeFile)
	if kind == models.SpaceFileKindUnknown {
		return nil, nil, ErrUnsupportedContent
	}
	if mimeType == "" {
		mimeType = inferredMime
	}
	content, encoding, err := uploadContentForKind(kind, data)
	if err != nil {
		return nil, nil, err
	}

	var item models.ProjectSpaceItem
	var rev *models.ProjectSpaceRevision
	now := time.Now()
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := s.ensureParentDirs(ctx, tx, project, userID, cleanPath, visibility); err != nil {
			return err
		}
		var row models.ProjectSpaceItem
		err := tx.Where("project_id = ? AND path = ?", projectID, cleanPath).First(&row).Error
		switch {
		case err == nil:
			if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(row.OwnerID)) {
				return ErrNotAuthorized
			}
			if row.ItemType != models.SpaceItemTypeFile {
				return ErrInvalidPath
			}
			if err := tx.Model(&row).Updates(map[string]any{
				"file_kind":       kind,
				"mime_type":       mimeType,
				"extension":       ext,
				"storage_backend": models.SpaceStorageInline,
				"source_kind":     models.SpaceSourceUpload,
				"visibility":      visibility,
				"updated_by":      userID,
				"updated_at":      now,
			}).Error; err != nil {
				return err
			}
			row.FileKind = kind
			row.MimeType = mimeType
			row.Extension = ext
			row.StorageBackend = models.SpaceStorageInline
			row.SourceKind = models.SpaceSourceUpload
			row.Visibility = visibility
			row.UpdatedBy = userID
			row.UpdatedAt = now
			item = row
		case errors.Is(err, gorm.ErrRecordNotFound):
			parentID, err := s.findParentID(ctx, tx, projectID, cleanPath)
			if err != nil {
				return err
			}
			item = models.ProjectSpaceItem{
				ProjectID:      projectID,
				OwnerID:        project.OwnerID,
				ParentID:       parentID,
				Path:           cleanPath,
				Name:           path.Base(cleanPath),
				ItemType:       models.SpaceItemTypeFile,
				FileKind:       kind,
				MimeType:       mimeType,
				Extension:      ext,
				StorageBackend: models.SpaceStorageInline,
				SourceKind:     models.SpaceSourceUpload,
				Visibility:     visibility,
				Metadata:       "{}",
				CreatedBy:      userID,
				UpdatedBy:      userID,
				CreatedAt:      now,
				UpdatedAt:      now,
			}
			if err := tx.Create(&item).Error; err != nil {
				return err
			}
			// task 202605240923-m1-T6: write path_ltree for uploaded file.
			if err := updateItemLtree(ctx, tx, &item); err != nil {
				return err
			}
		default:
			return err
		}
		created, err := s.createRevisionData(ctx, tx, &item, userID, content, "上传 Space 文件", encoding, int64(len(data)))
		if err != nil {
			return err
		}
		rev = created
		// task 202605241104-FU1: cache invalidation happens after the
		// outer tx commits (see end of UploadFile).
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	// task 202605241104-FU1: tree + content changed → drop caches.
	s.invalidateProjectTreeCache(ctx, projectID)
	return &item, rev, nil
}

func (s *Service) GetContent(ctx context.Context, projectID, userID uuid.UUID, filePath string) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, false); err != nil {
		return nil, nil, err
	}
	cleanPath, err := cleanSpacePath(filePath)
	if err != nil {
		return nil, nil, err
	}
	item, err := s.findItemByPath(ctx, projectID, userID, cleanPath, false)
	if err != nil {
		return nil, nil, err
	}
	if item.ItemType != models.SpaceItemTypeFile {
		return nil, nil, ErrItemNotFound
	}
	if item.CurrentRevisionID == nil {
		return item, nil, nil
	}
	// task 202605241104-FU1: content cache lookup. Revisions are
	// immutable, so the cached body is safe to keep with a long TTL and
	// no invalidation. Failed lookups silently fall through to the DB.
	revID := *item.CurrentRevisionID
	if s.cache != nil {
		if raw, err := s.cache.GetBytes(ctx, revisionCacheKey(revID)); err == nil && raw != nil {
			var cached models.ProjectSpaceRevision
			if jErr := json.Unmarshal(raw, &cached); jErr == nil && cached.ID == revID {
				return item, &cached, nil
			}
		}
	}
	var rev models.ProjectSpaceRevision
	if err := s.db.WithContext(ctx).First(&rev, "id = ?", revID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return item, nil, nil
		}
		return nil, nil, err
	}
	// task 202605240923-m1-T3: if the revision points to a blob (object
	// class), inflate it back into ContentText for the response. Inline
	// blobs are already present as ContentText (dual-write) so they need
	// no extra round-trip.
	if rev.BlobID != nil && rev.ContentText == "" && s.blobs != nil {
		var blob models.ProjectSpaceBlob
		if err := s.db.WithContext(ctx).First(&blob, "id = ?", *rev.BlobID).Error; err == nil {
			data, derr := s.blobs.loadBlobBytes(ctx, &blob)
			if derr == nil && data != nil {
				rev.ContentText = string(data)
			}
		}
	}
	// Populate the content cache for future readers. 5-minute TTL keeps
	// LRU pressure manageable while still serving the common
	// "everyone opens the same profile-card.md at standup" pattern.
	if s.cache != nil {
		if payload, mErr := json.Marshal(&rev); mErr == nil {
			_ = s.cache.SetEX(ctx, revisionCacheKey(revID), payload, 5*time.Minute)
		}
	}
	return item, &rev, nil
}

func (s *Service) UpdateContent(ctx context.Context, projectID, userID uuid.UUID, filePath string, req UpdateContentRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, true); err != nil {
		return nil, nil, err
	}
	cleanPath, err := cleanSpacePath(filePath)
	if err != nil {
		return nil, nil, err
	}
	var item *models.ProjectSpaceItem
	var rev *models.ProjectSpaceRevision
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var row models.ProjectSpaceItem
		if err := tx.Where("project_id = ? AND path = ?", projectID, cleanPath).First(&row).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrItemNotFound
			}
			return err
		}
		if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(row.OwnerID)) {
			return ErrNotAuthorized
		}
		if row.ItemType != models.SpaceItemTypeFile {
			return ErrItemNotFound
		}
		if req.BaseRevisionID != nil {
			baseID, err := uuid.Parse(*req.BaseRevisionID)
			if err != nil {
				return ErrRevisionConflict
			}
			if row.CurrentRevisionID == nil || *row.CurrentRevisionID != baseID {
				return ErrRevisionConflict
			}
		}
		created, err := s.createRevision(ctx, tx, &row, userID, req.Content, req.ChangeSummary)
		if err != nil {
			return err
		}
		item = &row
		rev = created
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	// task 202605241104-FU1: a content edit doesn't move tree shape but
	// CurrentRevisionID changed; readers benefit from a fresh tree.
	s.invalidateProjectTreeCache(ctx, projectID)
	return item, rev, nil
}

func (s *Service) DeleteItem(ctx context.Context, projectID, userID uuid.UUID, itemPath string, expectedRevisionID *string) (int64, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, true); err != nil {
		return 0, err
	}
	cleanPath, err := cleanSpacePath(itemPath)
	if err != nil {
		return 0, err
	}

	var deletedItems int64
	if err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var rootItem models.ProjectSpaceItem
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("project_id = ? AND deleted_at IS NULL AND path = ?", projectID, cleanPath).
			First(&rootItem).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrItemNotFound
			}
			return err
		}
		if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(rootItem.OwnerID)) {
			return ErrNotAuthorized
		}
		if expectedRevisionID != nil {
			if rootItem.ItemType == models.SpaceItemTypeFile && (rootItem.CurrentRevisionID == nil || rootItem.CurrentRevisionID.String() != *expectedRevisionID) {
				return ErrRevisionConflict
			}
		}
		// task 202605240923-m1-T7: pessimistic subtree lock is already
		// supplied by findSubtreeItemsByPath below (it carries
		// clause.Locking FOR UPDATE) — codex blocker #3 fix from the
		// previous task. No extra SELECT FOR UPDATE needed here.

		subtree, err := s.findSubtreeItemsByPath(ctx, tx, projectID, cleanPath)
		if err != nil {
			return err
		}
		if len(subtree) == 0 {
			return ErrItemNotFound
		}
		if err := s.ensureNoSystemItems(subtree); err != nil {
			return err
		}

		res := tx.WithContext(ctx).
			Where("project_id = ? AND deleted_at IS NULL AND (path = ? OR path LIKE ? ESCAPE '\\')", projectID, cleanPath, likeSubtreePrefix(cleanPath)).
			Delete(&models.ProjectSpaceItem{})
		if res.Error != nil {
			return res.Error
		}
		deletedItems = res.RowsAffected

		// Cascade soft-delete revisions for the subtree so revision history
		// stops counting as live (matching design intent of "soft delete the
		// whole subtree atomically"). Rows are preserved for audit via the
		// new ProjectSpaceRevision.DeletedAt field.
		if err := cascadeSoftDeleteRevisions(ctx, tx, subtree); err != nil {
			return err
		}
		return nil
	}); err != nil {
		if errors.Is(err, ErrItemNotFound) || errors.Is(err, ErrSpaceNotFound) || errors.Is(err, gorm.ErrRecordNotFound) {
			return 0, ErrSpaceNotFound
		}
		return 0, err
	}
	// task 202605241104-FU1.
	s.invalidateProjectTreeCache(ctx, projectID)
	return deletedItems, nil
}

func (s *Service) RenameItem(ctx context.Context, projectID, userID uuid.UUID, req RenameItemRequest) (*models.ProjectSpaceItem, int64, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, true); err != nil {
		return nil, 0, err
	}
	fromPath, err := cleanSpacePath(req.FromPath)
	if err != nil {
		return nil, 0, err
	}
	toPath, err := cleanSpacePath(req.ToPath)
	if err != nil {
		return nil, 0, err
	}
	if fromPath == toPath {
		var unchanged models.ProjectSpaceItem
		if err := s.db.WithContext(ctx).
			Where("project_id = ? AND deleted_at IS NULL AND path = ?", projectID, fromPath).
			First(&unchanged).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, 0, ErrItemNotFound
			}
			return nil, 0, err
		}
		return &unchanged, 0, nil
	}
	if isSubPath(fromPath, toPath) {
		return nil, 0, ErrInvalidPath
	}

	var updated models.ProjectSpaceItem
	var changedItems int64
	if err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var fromItem models.ProjectSpaceItem
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("project_id = ? AND deleted_at IS NULL AND path = ?", projectID, fromPath).
			First(&fromItem).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrItemNotFound
			}
			return err
		}
		if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(fromItem.OwnerID)) {
			return ErrNotAuthorized
		}
		if req.ExpectedRevisionID != nil && fromItem.ItemType == models.SpaceItemTypeFile {
			if fromItem.CurrentRevisionID == nil || fromItem.CurrentRevisionID.String() != *req.ExpectedRevisionID {
				return ErrRevisionConflict
			}
		}

		existingTo, err := s.findItemForPath(ctx, tx, projectID, toPath)
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		if existingTo != nil {
			if !req.Overwrite {
				return ErrSpaceTargetExists
			}
			overwriteItems, err := s.findSubtreeItemsByPath(ctx, tx, projectID, toPath)
			if err != nil {
				return err
			}
			if len(overwriteItems) == 0 {
				return ErrItemNotFound
			}
			if err := s.ensureNoSystemItems(overwriteItems); err != nil {
				return err
			}
			if err := tx.WithContext(ctx).
				Where("project_id = ? AND deleted_at IS NULL AND (path = ? OR path LIKE ? ESCAPE '\\')", projectID, toPath, likeSubtreePrefix(toPath)).
				Delete(&models.ProjectSpaceItem{}).Error; err != nil {
				return err
			}
			// Cascade soft-delete revisions for the overwritten subtree.
			if err := cascadeSoftDeleteRevisions(ctx, tx, overwriteItems); err != nil {
				return err
			}
		}

		subtree, err := s.findSubtreeItemsByPath(ctx, tx, projectID, fromPath)
		if err != nil {
			return err
		}
		if len(subtree) == 0 {
			return ErrItemNotFound
		}
		if err := s.ensureNoSystemItems(subtree); err != nil {
			return err
		}
		if req.DryRun {
			updated = fromItem
			changedItems = int64(len(subtree))
			return nil
		}

		oldToNewPath := make(map[string]string, len(subtree))
		for i := range subtree {
			item := subtree[i]
			if item.Path == fromPath {
				oldToNewPath[item.Path] = toPath
				continue
			}
			oldToNewPath[item.Path] = toPath + strings.TrimPrefix(item.Path, fromPath)
		}

		sorted := append([]models.ProjectSpaceItem(nil), subtree...)
		sort.Slice(sorted, func(i, j int) bool {
			return len(sorted[i].Path) > len(sorted[j].Path)
		})

		now := time.Now()
		newPathToID := make(map[string]uuid.UUID, len(sorted))
		for i := range sorted {
			item := sorted[i]
			newPath := oldToNewPath[item.Path]
			if newPath == "" {
				return ErrInvalidPath
			}
			updates := map[string]any{
				"path":       newPath,
				"name":       path.Base(newPath),
				"updated_by": userID,
				"updated_at": now,
			}
			if err := tx.Model(&models.ProjectSpaceItem{}).
				Where("id = ?", item.ID).
				Updates(updates).Error; err != nil {
				return err
			}
			newPathToID[newPath] = item.ID
		}

		for i := range sorted {
			item := sorted[i]
			newPath := oldToNewPath[item.Path]
			newParentPath := path.Dir(newPath)
			var newParentID *uuid.UUID
			if newParentPath != "." && newParentPath != "/" {
				if parentID, ok := newPathToID[newParentPath]; ok {
					t := parentID
					newParentID = &t
				} else {
					parent, err := s.findItemForPath(ctx, tx, projectID, newParentPath)
					if err != nil {
						if errors.Is(err, gorm.ErrRecordNotFound) {
							return ErrInvalidPath
						}
						return err
					}
					p := parent.ID
					newParentID = &p
				}
			}
			if err := tx.Model(&models.ProjectSpaceItem{}).
				Where("id = ?", item.ID).
				Updates(map[string]any{"parent_id": newParentID}).Error; err != nil {
				return err
			}
		}

		// task 202605240923-m1-T6: if the move crossed a parent boundary
		// (path.Dir changed), retarget the moved subtree's path_ltree using
		// a single ltree-aware SQL UPDATE. Rename-in-place (same parent) is
		// a no-op for path_ltree by design — that is the whole point of the
		// physical-ID materialized path.
		if path.Dir(fromPath) != path.Dir(toPath) && fromItem.PathLtree != "" {
			newParentLtree := ""
			if newParentPath := path.Dir(toPath); newParentPath != "." && newParentPath != "/" {
				var newParent models.ProjectSpaceItem
				if err := tx.WithContext(ctx).
					Select("path_ltree").
					Where("project_id = ? AND path = ?", projectID, newParentPath).
					First(&newParent).Error; err == nil {
					newParentLtree = newParent.PathLtree
				}
			}
			// task 202605240923-m1-T7: cycle check uses ltree prefix —
			// catches "move /a into /a/b/c" even after rename has scrambled
			// the path strings during backfill.
			if err := validateNoCycle(fromItem.PathLtree, newParentLtree); err != nil {
				return err
			}
			newLtreeRoot := composeLtree(newParentLtree, fromItem.ID)
			if err := rewriteSubtreeLtree(ctx, tx, projectID, fromItem.PathLtree, newLtreeRoot); err != nil {
				return err
			}
		}

		if err := tx.Where("project_id = ? AND path = ?", projectID, toPath).First(&updated).Error; err != nil {
			return err
		}
		changedItems = int64(len(subtree))
		return nil
	}); err != nil {
		return nil, 0, err
	}
	// task 202605241104-FU1.
	s.invalidateProjectTreeCache(ctx, projectID)
	return &updated, changedItems, nil
}

func (s *Service) ListRevisions(ctx context.Context, projectID, userID, itemID uuid.UUID) ([]models.ProjectSpaceRevision, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, false); err != nil {
		return nil, err
	}
	var item models.ProjectSpaceItem
	if err := s.db.WithContext(ctx).
		Where("id = ? AND project_id = ? AND (visibility = ? OR owner_id = ?)", itemID, projectID, models.SpaceVisibilityProject, userID).
		First(&item).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrItemNotFound
		}
		return nil, err
	}
	var revs []models.ProjectSpaceRevision
	err := s.db.WithContext(ctx).Where("item_id = ?", item.ID).Order("version_no DESC").Find(&revs).Error
	return revs, err
}

func (s *Service) GetProfileStatus(ctx context.Context, projectID, userID uuid.UUID) (*models.ProjectSpaceProfileGroup, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, false); err != nil {
		return nil, err
	}
	run, item, rev, err := s.latestProfileArtifact(ctx, projectID)
	if err != nil {
		return nil, err
	}
	if run == nil {
		return nil, nil
	}
	group := profileGroupFromArtifactRun(projectID, *run, item, rev)
	return &group, nil
}

func (s *Service) GetProfileCard(ctx context.Context, projectID, userID uuid.UUID, lang string) (*models.ProjectSpaceProfileGroup, *models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, false); err != nil {
		return nil, nil, nil, err
	}
	run, item, rev, err := s.latestProfileArtifact(ctx, projectID)
	if err != nil {
		return nil, nil, nil, err
	}
	if run == nil {
		return nil, nil, nil, nil
	}
	group := profileGroupFromArtifactRun(projectID, *run, item, rev)
	if run.Status != models.ArtifactRunStatusSucceeded || item == nil {
		return &group, nil, nil, nil
	}
	loadedItem, loadedRev, err := s.GetContent(ctx, projectID, userID, item.Path)
	if err != nil {
		return &group, nil, nil, err
	}
	return &group, loadedItem, loadedRev, nil
}

func (s *Service) latestProfileArtifact(ctx context.Context, projectID uuid.UUID) (*models.ArtifactRun, *models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	var run models.ArtifactRun
	err := s.db.WithContext(ctx).
		Where("project_id = ? AND track = ?", projectID, models.ArtifactTrackProfile).
		Order("created_at DESC").
		First(&run).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil, nil, nil
	}
	if err != nil {
		return nil, nil, nil, err
	}
	if run.SpaceItemID == nil {
		return &run, nil, nil, nil
	}
	var item models.ProjectSpaceItem
	if err := s.db.WithContext(ctx).
		Where("id = ? AND project_id = ? AND deleted_at IS NULL", *run.SpaceItemID, projectID).
		First(&item).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &run, nil, nil, nil
		}
		return nil, nil, nil, err
	}
	if item.CurrentRevisionID == nil {
		return &run, &item, nil, nil
	}
	var rev models.ProjectSpaceRevision
	if err := s.db.WithContext(ctx).
		Where("id = ? AND project_id = ? AND deleted_at IS NULL", *item.CurrentRevisionID, projectID).
		First(&rev).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return &run, &item, nil, nil
		}
		return nil, nil, nil, err
	}
	return &run, &item, &rev, nil
}

func profileGroupFromArtifactRun(projectID uuid.UUID, run models.ArtifactRun, item *models.ProjectSpaceItem, rev *models.ProjectSpaceRevision) models.ProjectSpaceProfileGroup {
	status := models.SpaceProfileStatusMissing
	switch run.Status {
	case models.ArtifactRunStatusPending:
		status = models.SpaceProfileStatusQueued
	case models.ArtifactRunStatusRunning:
		status = models.SpaceProfileStatusGenerating
	case models.ArtifactRunStatusSucceeded:
		status = models.SpaceProfileStatusReady
	case models.ArtifactRunStatusFailed:
		status = models.SpaceProfileStatusFailed
	}
	group := models.ProjectSpaceProfileGroup{
		ID:                run.ID,
		ProjectID:         projectID,
		ProfileRole:       models.SpaceProfileRoleProject,
		Status:            status,
		TranslationStatus: models.SpaceTranslationFresh,
		ErrorMessage:      run.ErrorMessage,
		GeneratedAt:       run.FinishedAt,
		CreatedAt:         run.CreatedAt,
		UpdatedAt:         run.UpdatedAt,
	}
	if item != nil {
		group.ZhItemID = &item.ID
	}
	if rev != nil {
		group.ZhRevisionID = &rev.ID
	}
	return group
}

func (s *Service) findSubtreeItemsByPath(ctx context.Context, tx *gorm.DB, projectID uuid.UUID, dirPath string) ([]models.ProjectSpaceItem, error) {
	var items []models.ProjectSpaceItem
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("project_id = ? AND deleted_at IS NULL AND (path = ? OR path LIKE ? ESCAPE '\\')", projectID, dirPath, likeSubtreePrefix(dirPath)).
		Order("path ASC").
		Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func (s *Service) findItemForPath(ctx context.Context, tx *gorm.DB, projectID uuid.UUID, itemPath string) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("project_id = ? AND deleted_at IS NULL AND path = ?", projectID, itemPath).
		First(&item).Error
	if err != nil {
		return nil, err
	}
	return &item, nil
}

func (s *Service) ensureNoSystemItems(items []models.ProjectSpaceItem) error {
	for i := range items {
		item := items[i]
		if isSystemItem(item) {
			return ErrSpaceProtectedItem
		}
	}
	return nil
}

// cascadeSoftDeleteRevisions soft-deletes the revisions that belong to the
// given items. Only file items are considered (directories have no
// revisions). Caller is responsible for running this inside the same
// transaction as the owning item delete so the cascade is atomic.
func cascadeSoftDeleteRevisions(ctx context.Context, tx *gorm.DB, items []models.ProjectSpaceItem) error {
	if len(items) == 0 {
		return nil
	}
	ids := make([]uuid.UUID, 0, len(items))
	for i := range items {
		it := items[i]
		if it.ItemType == models.SpaceItemTypeFile {
			ids = append(ids, it.ID)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	return tx.WithContext(ctx).
		Where("item_id IN ? AND deleted_at IS NULL", ids).
		Delete(&models.ProjectSpaceRevision{}).Error
}

func isSystemItem(item models.ProjectSpaceItem) bool {
	return item.ProfileRole != "" || item.ProfileGroupID != nil
}

func isSubPath(base string, candidate string) bool {
	if candidate == base {
		return true
	}
	if base == "" {
		return false
	}
	return strings.HasPrefix(candidate, base+"/")
}

func likeSubtreePrefix(p string) string {
	if p == "" {
		return "%"
	}
	escaped := strings.ReplaceAll(p, "\\", "\\\\")
	escaped = strings.ReplaceAll(escaped, "%", "\\%")
	escaped = strings.ReplaceAll(escaped, "_", "\\_")
	return fmt.Sprintf("%s/%%", escaped)
}

func (s *Service) authorizeProject(ctx context.Context, projectID, userID uuid.UUID, write bool) (*models.Project, error) {
	var project models.Project
	if err := s.db.WithContext(ctx).First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}
	if write {
		if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(project.OwnerID)) {
			return nil, ErrNotAuthorized
		}
		return &project, nil
	}
	if !assets.CanRead(userID, project.OwnerID, project.Visibility == models.VisibilityPublic) {
		return nil, ErrNotAuthorized
	}
	return &project, nil
}

func (s *Service) createRevision(ctx context.Context, tx *gorm.DB, item *models.ProjectSpaceItem, userID uuid.UUID, content string, summary string) (*models.ProjectSpaceRevision, error) {
	return s.createRevisionData(ctx, tx, item, userID, content, summary, "utf-8", int64(len([]byte(content))))
}

func (s *Service) createRevisionData(ctx context.Context, tx *gorm.DB, item *models.ProjectSpaceItem, userID uuid.UUID, content string, summary string, encoding string, sizeBytes int64) (*models.ProjectSpaceRevision, error) {
	if encoding == "" {
		encoding = "utf-8"
	}
	if !utf8.ValidString(content) {
		return nil, ErrUnsupportedContent
	}
	// task 202605241104-FU bug fix: unified size cap. Both UTF-8 and base64
	// payloads share the same 100 MiB ceiling — above that, callers must use
	// /upload/init + /upload/complete (presigned, streamed). Below it, the CAS
	// blob router decides whether to inline (≤ 16 KiB) or ship to MinIO.
	if encoding == "base64" {
		if _, err := base64.StdEncoding.DecodeString(content); err != nil {
			return nil, ErrUnsupportedContent
		}
	} else if encoding != "utf-8" {
		return nil, ErrUnsupportedContent
	}
	if sizeBytes > maxSpaceUploadBytes {
		return nil, ErrUploadTooLarge
	}
	var maxVersion int
	if err := tx.WithContext(ctx).Model(&models.ProjectSpaceRevision{}).
		Where("item_id = ?", item.ID).
		Select("COALESCE(MAX(version_no), 0)").
		Scan(&maxVersion).Error; err != nil {
		return nil, err
	}
	sum := sha256.Sum256([]byte(content))

	// task 202605240923-m1-T3: CAS blob routing.
	//
	// Always try the blob store first — even small payloads benefit from
	// content-addressable dedup. blobStoreContext.findOrCreateBlob silently
	// inlines payloads ≤ 16 KiB into project_space_blobs.inline_data, and
	// routes larger payloads to MinIO with a pending → committed lifecycle.
	//
	// If the blob store is not wired (dev / unit test without s3) AND the
	// payload would have spilled to MinIO, findOrCreateBlob returns
	// ErrUnsupportedContent — we then fall back to writing ContentText
	// directly so legacy code paths and tests keep working.
	var (
		blobID        *uuid.UUID
		storageBack   = models.SpaceStorageInline
		inlineContent = content
	)
	if s.blobs != nil {
		mimeType := item.MimeType
		blob, _, blobErr := s.blobs.findOrCreateBlob(ctx, tx, []byte(content), mimeType)
		if blobErr == nil {
			blobID = &blob.ID
			if blob.StorageClass == models.SpaceBlobClassObject {
				// Large payload: don't duplicate it in the revision row.
				inlineContent = ""
				storageBack = models.SpaceStorageObject
			}
		} else if !errors.Is(blobErr, ErrUnsupportedContent) {
			// Real error (DB / S3 outage). Surface it.
			return nil, blobErr
		}
		// blobErr == ErrUnsupportedContent → fall through to legacy inline.
	}

	rev := models.ProjectSpaceRevision{
		ItemID:           item.ID,
		ProjectID:        item.ProjectID,
		VersionNo:        maxVersion + 1,
		ContentText:      inlineContent,
		ContentMeta:      "{}",
		SizeBytes:        sizeBytes,
		ChecksumSHA256:   hex.EncodeToString(sum[:]),
		Encoding:         encoding,
		BlobID:           blobID,
		ParentRevisionID: item.CurrentRevisionID,
		ChangeSummary:    summary,
		CreatedBy:        userID,
	}
	if rev.ChangeSummary == "" {
		rev.ChangeSummary = "更新 Space 文件"
	}
	if err := tx.WithContext(ctx).Create(&rev).Error; err != nil {
		return nil, err
	}
	now := time.Now()
	if err := tx.WithContext(ctx).Model(item).Updates(map[string]any{
		"current_revision_id": rev.ID,
		"updated_by":          userID,
		"updated_at":          now,
		"storage_backend":     storageBack,
		// task 202605240923-m1-T3: any direct content write bumps the subtree
		// version so downstream tree caches invalidate the right key (T4).
		"subtree_version": gorm.Expr("subtree_version + 1"),
	}).Error; err != nil {
		return nil, err
	}
	item.CurrentRevisionID = &rev.ID
	item.UpdatedBy = userID
	item.UpdatedAt = now
	item.StorageBackend = storageBack
	return &rev, nil
}

func uploadContentForKind(kind string, data []byte) (content string, encoding string, err error) {
	switch kind {
	case models.SpaceFileKindImage:
		return base64.StdEncoding.EncodeToString(data), "base64", nil
	case models.SpaceFileKindMarkdown, models.SpaceFileKindCSV, models.SpaceFileKindGraphviz, models.SpaceFileKindMermaid, models.SpaceFileKindSVG,
		models.SpaceFileKindDrawio, models.SpaceFileKindExcalidraw, models.SpaceFileKindD2:
		text := string(data)
		if !utf8.ValidString(text) {
			return "", "", ErrUnsupportedContent
		}
		return text, "utf-8", nil
	default:
		return "", "", ErrUnsupportedContent
	}
}

func (s *Service) findItemByPath(ctx context.Context, projectID, userID uuid.UUID, cleanPath string, write bool) (*models.ProjectSpaceItem, error) {
	var item models.ProjectSpaceItem
	query := s.db.WithContext(ctx).Where("project_id = ? AND path = ?", projectID, cleanPath)
	if !write {
		query = query.Where("visibility = ? OR owner_id = ?", models.SpaceVisibilityProject, userID)
	}
	if err := query.First(&item).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrItemNotFound
		}
		return nil, err
	}
	if write && !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(item.OwnerID)) {
		return nil, ErrNotAuthorized
	}
	return &item, nil
}

func (s *Service) ensureParentDirs(ctx context.Context, tx *gorm.DB, project *models.Project, userID uuid.UUID, itemPath string, visibility string) error {
	dir := path.Dir(itemPath)
	if dir == "." || dir == "/" {
		return nil
	}
	parts := strings.Split(dir, "/")
	current := ""
	for _, part := range parts {
		if part == "" {
			continue
		}
		if current == "" {
			current = part
		} else {
			current += "/" + part
		}
		var existing models.ProjectSpaceItem
		err := tx.WithContext(ctx).Where("project_id = ? AND path = ?", project.ID, current).First(&existing).Error
		if err == nil {
			if existing.ItemType != models.SpaceItemTypeDirectory {
				return ErrInvalidPath
			}
			continue
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		parentID, err := s.findParentID(ctx, tx, project.ID, current)
		if err != nil {
			return err
		}
		dirItem := models.ProjectSpaceItem{
			ProjectID:      project.ID,
			OwnerID:        project.OwnerID,
			ParentID:       parentID,
			Path:           current,
			Name:           path.Base(current),
			ItemType:       models.SpaceItemTypeDirectory,
			FileKind:       models.SpaceFileKindUnknown,
			StorageBackend: models.SpaceStorageInline,
			SourceKind:     models.SpaceSourceSystem,
			Visibility:     visibility,
			Metadata:       "{}",
			CreatedBy:      userID,
			UpdatedBy:      userID,
		}
		if err := tx.WithContext(ctx).Create(&dirItem).Error; err != nil {
			return err
		}
		// task 202605240923-m1-T6: ancestor directory created on-the-fly also
		// needs its ltree path populated so descendants can compute theirs.
		if err := updateItemLtree(ctx, tx, &dirItem); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) findParentID(ctx context.Context, tx *gorm.DB, projectID uuid.UUID, itemPath string) (*uuid.UUID, error) {
	dir := path.Dir(itemPath)
	if dir == "." || dir == "/" {
		return nil, nil
	}
	var parent models.ProjectSpaceItem
	if err := tx.WithContext(ctx).Where("project_id = ? AND path = ?", projectID, dir).First(&parent).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &parent.ID, nil
}

func cleanSpacePath(input string) (string, error) {
	trimmed := strings.TrimSpace(input)
	if trimmed == "" || strings.HasPrefix(trimmed, "/") || strings.Contains(trimmed, "\\") {
		return "", ErrInvalidPath
	}
	parts := strings.Split(trimmed, "/")
	for _, part := range parts {
		if part == "" || part == "." || part == ".." {
			return "", ErrInvalidPath
		}
		for _, r := range part {
			if unicode.IsControl(r) {
				return "", ErrInvalidPath
			}
		}
	}
	cleaned := path.Clean(strings.Join(parts, "/"))
	if cleaned == "." || strings.HasPrefix(cleaned, "../") || cleaned == ".." {
		return "", ErrInvalidPath
	}
	return cleaned, nil
}

func inferFileKind(filePath string, itemType string) (kind, mime, ext string) {
	if itemType == models.SpaceItemTypeDirectory {
		return models.SpaceFileKindUnknown, "", ""
	}
	ext = strings.ToLower(filepath.Ext(filePath))
	switch ext {
	case ".md", ".markdown":
		return models.SpaceFileKindMarkdown, "text/markdown; charset=utf-8", ext
	case ".csv":
		return models.SpaceFileKindCSV, "text/csv; charset=utf-8", ext
	case ".dot", ".gv":
		return models.SpaceFileKindGraphviz, "text/vnd.graphviz; charset=utf-8", ext
	case ".mmd":
		return models.SpaceFileKindMermaid, "text/vnd.mermaid; charset=utf-8", ext
	case ".drawio":
		return models.SpaceFileKindDrawio, "application/xml; charset=utf-8", ext
	case ".excalidraw":
		return models.SpaceFileKindExcalidraw, "application/json; charset=utf-8", ext
	case ".d2":
		return models.SpaceFileKindD2, "text/plain; charset=utf-8", ext
	case ".png":
		return models.SpaceFileKindImage, "image/png", ext
	case ".jpg", ".jpeg":
		return models.SpaceFileKindImage, "image/jpeg", ext
	case ".svg":
		return models.SpaceFileKindSVG, "image/svg+xml", ext
	default:
		return models.SpaceFileKindUnknown, "text/plain; charset=utf-8", ext
	}
}

func buildTree(items []models.ProjectSpaceItem) *SpaceTreeResponse {
	root := SpaceNode{Name: "space", Path: "", Type: models.SpaceItemTypeDirectory}
	nodes := map[string]*SpaceNode{"": &root}
	totalFiles, totalDirs := 0, 0
	for i := range items {
		item := items[i]
		node := &SpaceNode{
			ID:       item.ID.String(),
			Name:     item.Name,
			Path:     item.Path,
			Type:     item.ItemType,
			FileKind: item.FileKind,
			Locale:   item.Locale,
		}
		if item.ItemType == models.SpaceItemTypeFile {
			totalFiles++
		} else {
			totalDirs++
		}
		nodes[item.Path] = node
	}
	keys := make([]string, 0, len(nodes))
	for key := range nodes {
		if key != "" {
			keys = append(keys, key)
		}
	}
	sort.Strings(keys)
	for _, key := range keys {
		node := nodes[key]
		parentPath := path.Dir(key)
		if parentPath == "." || parentPath == "/" {
			parentPath = ""
		}
		parent, ok := nodes[parentPath]
		if !ok {
			parent = &root
		}
		parent.Children = append(parent.Children, node)
	}
	sortChildren(&root)
	return &SpaceTreeResponse{Root: root, TotalFiles: totalFiles, TotalDirs: totalDirs}
}

func sortChildren(node *SpaceNode) {
	sort.SliceStable(node.Children, func(i, j int) bool {
		if node.Children[i].Type != node.Children[j].Type {
			return node.Children[i].Type == models.SpaceItemTypeDirectory
		}
		return node.Children[i].Name < node.Children[j].Name
	})
	for i := range node.Children {
		sortChildren(node.Children[i])
	}
}

func countLines(content string) int {
	if content == "" {
		return 0
	}
	return strings.Count(content, "\n") + 1
}

// profileCardFileNames 是 code-scalpel skill 为每个 codeset 自动生成的「画像卡」文件名
// （中/英）。它们是分析画像、不是用户文章，一律不进跨项目聚合 / 不可接入为 Document。
// task 202606050500（封面统一 + profile-card 不入库）的后端收口。
var profileCardFileNames = []string{"profile-card.md", "profile-card.en.md"}

func isProfileCardFileName(name string) bool {
	for _, n := range profileCardFileNames {
		if name == n {
			return true
		}
	}
	return false
}

// ListMyFilesParams 是 ListMyFiles 的入参。
type ListMyFilesParams struct {
	// Kinds 过滤 file_kind（如 []string{"markdown"} 或 []string{"graphviz","drawio","excalidraw","d2","svg"}）。
	// 空代表不过滤。
	Kinds    []string
	Q        string // name 模糊匹配（可选）
	Page     int
	PageSize int
}

// MyFileItem 是跨项目 Space 文件的只读视图（不含内容）。
type MyFileItem struct {
	ID          string `json:"id"`
	ProjectID   string `json:"project_id"`
	ProjectName string `json:"project_name"`
	Path        string `json:"path"`
	Name        string `json:"name"`
	FileKind    string `json:"file_kind"`
	UpdatedAt   string `json:"updated_at"`
}

// ListMyFilesResult 是分页结果。
type ListMyFilesResult struct {
	Items    []MyFileItem `json:"items"`
	Total    int64        `json:"total"`
	Page     int          `json:"page"`
	PageSize int          `json:"page_size"`
}

// ListMyFiles 列当前用户（owner_id=userID）**跨所有项目**的 Space 文件，
// 按 updated_at 倒序分页。owner-scoped，不会暴露他人文件。
//
// task 202606012100-phase-c-aggregation（Phase C1，只读汇聚）。
// TODO(phase-c2): lazy promotion / codeset↔Document 绑定 待 C2 实装。
func (s *Service) ListMyFiles(ctx context.Context, userID uuid.UUID, params ListMyFilesParams) (*ListMyFilesResult, error) {
	page := params.Page
	if page < 1 {
		page = 1
	}
	pageSize := params.PageSize
	if pageSize < 1 {
		pageSize = 20
	}
	if pageSize > 200 {
		pageSize = 200
	}
	offset := (page - 1) * pageSize

	// 基础查询：owner=我 + item_type=file + deleted_at IS NULL
	baseQ := s.db.WithContext(ctx).
		Model(&models.ProjectSpaceItem{}).
		Where("owner_id = ? AND item_type = ?", userID, models.SpaceItemTypeFile).
		Where("name NOT IN ?", profileCardFileNames) // 画像卡不进聚合

	// kind 过滤
	if len(params.Kinds) > 0 {
		baseQ = baseQ.Where("file_kind IN ?", params.Kinds)
	}

	// name 模糊搜索
	if q := strings.TrimSpace(params.Q); q != "" {
		baseQ = baseQ.Where("name ILIKE ?", "%"+q+"%")
	}

	// count
	var total int64
	if err := baseQ.Count(&total).Error; err != nil {
		return nil, err
	}

	// 数据查询：JOIN projects 取 project name
	type row struct {
		ID          string    `gorm:"column:id"`
		ProjectID   string    `gorm:"column:project_id"`
		ProjectName string    `gorm:"column:project_name"`
		Path        string    `gorm:"column:path"`
		Name        string    `gorm:"column:name"`
		FileKind    string    `gorm:"column:file_kind"`
		UpdatedAt   time.Time `gorm:"column:updated_at"`
	}
	var rows []row
	dataQ := s.db.WithContext(ctx).
		Table("project_space_items psi").
		Select("psi.id, psi.project_id, p.name AS project_name, psi.path, psi.name, psi.file_kind, psi.updated_at").
		Joins("JOIN projects p ON p.id = psi.project_id AND p.deleted_at IS NULL").
		Where("psi.owner_id = ? AND psi.item_type = ? AND psi.deleted_at IS NULL", userID, models.SpaceItemTypeFile).
		Where("psi.name NOT IN ?", profileCardFileNames) // 画像卡不进聚合
	if len(params.Kinds) > 0 {
		dataQ = dataQ.Where("psi.file_kind IN ?", params.Kinds)
	}
	if q := strings.TrimSpace(params.Q); q != "" {
		dataQ = dataQ.Where("psi.name ILIKE ?", "%"+q+"%")
	}
	err := dataQ.
		Order("psi.updated_at DESC").
		Limit(pageSize).
		Offset(offset).
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}

	items := make([]MyFileItem, len(rows))
	for i, r := range rows {
		items[i] = MyFileItem{
			ID:          r.ID,
			ProjectID:   r.ProjectID,
			ProjectName: r.ProjectName,
			Path:        r.Path,
			Name:        r.Name,
			FileKind:    r.FileKind,
			UpdatedAt:   r.UpdatedAt.UTC().Format("2006-01-02T15:04:05Z"),
		}
	}

	return &ListMyFilesResult{
		Items:    items,
		Total:    total,
		Page:     page,
		PageSize: pageSize,
	}, nil
}
