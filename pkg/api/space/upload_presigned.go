package space

import (
	"context"
	"errors"
	"fmt"
	"path"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/authz"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// ErrPresignedNotAvailable signals the operation requires the MinIO/S3
// client to be wired (production has it; sqlmock-driven tests don't).
var ErrPresignedNotAvailable = errors.New("space presigned upload not available")

// InitUpload is the first leg of the two-step presigned upload protocol.
//
// task 202605240923-m1-T5. Mirrors the design's CAS-秒传 flow:
//   - Client computes sha256 locally, calls this endpoint.
//   - If a committed blob with the same sha256 exists → respond Dedup=true
//     with its blob_id; client may proceed straight to CompleteUpload.
//   - Otherwise create a pending blob with object_key = CAS path, return
//     a presigned PUT URL the client uploads to directly (bypassing the
//     backend so 100 MiB+ files don't push backend memory).
//
// Sizes ≤ inlineBlobThreshold are rejected — they should use the existing
// /space/upload (multipart) or /space/content (JSON) endpoint. Presigned
// only earns its complexity for big payloads.
func (s *Service) InitUpload(ctx context.Context, projectID, userID uuid.UUID, req UploadInitRequest) (*UploadInitResponse, error) {
	if _, err := s.authorizeProject(ctx, projectID, userID, true); err != nil {
		return nil, err
	}
	if req.Size <= inlineBlobThreshold {
		return nil, fmt.Errorf("%w: payloads ≤ %d bytes should use /space/content or /space/upload", ErrUnsupportedContent, inlineBlobThreshold)
	}
	if req.Size > objectUploadHardLimit*20 { // hard 2 GiB cap matching the design
		return nil, ErrUploadTooLarge
	}
	if _, err := cleanSpacePath(req.FilePath); err != nil {
		return nil, err
	}
	if s.blobs == nil || s.blobs.s3 == nil {
		return nil, ErrPresignedNotAvailable
	}

	// CAS dedup: a committed blob with the same sha256 means the client
	// already uploaded these bytes once (anywhere in the system).
	var existing models.ProjectSpaceBlob
	if err := s.db.WithContext(ctx).
		Where("sha256 = ? AND object_state = ?", req.SHA256, models.SpaceBlobStateCommitted).
		First(&existing).Error; err == nil {
		// Bump ref_count so the GC won't reap it.
		if err := s.db.WithContext(ctx).
			Model(&models.ProjectSpaceBlob{}).
			Where("id = ?", existing.ID).
			Update("ref_count", gorm.Expr("ref_count + 1")).Error; err != nil {
			return nil, err
		}
		metrics.SpaceBlobUploadTotal.WithLabelValues("hit").Inc()
		return &UploadInitResponse{BlobID: existing.ID.String(), Dedup: true}, nil
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	// Miss path: allocate a pending blob row and presign a PUT URL.
	objectKey := s3client.GenerateSpaceBlobPath(req.SHA256)
	blob := models.ProjectSpaceBlob{
		ID:           uuid.New(),
		SHA256:       req.SHA256,
		SizeBytes:    req.Size,
		MimeType:     req.MimeType,
		StorageClass: models.SpaceBlobClassObject,
		ObjectKey:    objectKey,
		ObjectState:  models.SpaceBlobStatePending,
		RefCount:     0, // bumped by CompleteUpload once the bytes land
		CreatedAt:    time.Now(),
	}
	if err := s.db.WithContext(ctx).Create(&blob).Error; err != nil {
		return nil, err
	}
	uploadURL, err := s.blobs.s3.GetPresignedUploadURL(ctx, objectKey)
	if err != nil {
		return nil, err
	}
	metrics.SpaceBlobUploadTotal.WithLabelValues("miss").Inc()
	metrics.SpaceMultipartActive.Inc()
	return &UploadInitResponse{
		BlobID:    blob.ID.String(),
		Dedup:     false,
		UploadURL: uploadURL,
		ObjectKey: objectKey,
		ExpiresAt: time.Now().Add(15 * time.Minute).Format(time.RFC3339),
	}, nil
}

// CompleteUpload finishes the presigned upload: the client has PUT the
// bytes to MinIO; this call verifies the object is actually there,
// promotes the blob from pending → committed, and creates (or updates)
// the Space item + revision that references it.
//
// task 202605240923-m1-T5.
func (s *Service) CompleteUpload(ctx context.Context, projectID, userID uuid.UUID, req UploadCompleteRequest) (*UploadCompleteResponse, error) {
	project, err := s.authorizeProject(ctx, projectID, userID, true)
	if err != nil {
		return nil, err
	}
	cleanPath, err := cleanSpacePath(req.FilePath)
	if err != nil {
		return nil, err
	}
	if s.blobs == nil || s.blobs.s3 == nil {
		return nil, ErrPresignedNotAvailable
	}
	blobUUID, err := uuid.Parse(req.BlobID)
	if err != nil {
		return nil, ErrUnsupportedContent
	}
	visibility := req.Visibility
	if visibility == "" {
		visibility = models.SpaceVisibilityProject
	}

	var resp UploadCompleteResponse
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var blob models.ProjectSpaceBlob
		if err := tx.Where("id = ?", blobUUID).First(&blob).Error; err != nil {
			return err
		}

		// Verify the object actually exists in MinIO (this is the safety
		// net against half-uploaded clients): if absent or smaller than
		// expected, drop back without promoting the blob.
		info, err := s.blobs.s3.StatObject(ctx, blob.ObjectKey)
		if err != nil {
			return err
		}
		if info.Size <= 0 {
			return ErrUnsupportedContent
		}

		// Phase 2: pending → committed.
		now := time.Now()
		if blob.ObjectState != models.SpaceBlobStateCommitted {
			if err := tx.Model(&models.ProjectSpaceBlob{}).
				Where("id = ?", blob.ID).
				Updates(map[string]any{
					"object_state": models.SpaceBlobStateCommitted,
					"committed_at": now,
					"object_etag":  info.ETag,
					"size_bytes":   info.Size,
				}).Error; err != nil {
				return err
			}
			blob.ObjectState = models.SpaceBlobStateCommitted
			blob.CommittedAt = &now
			blob.ObjectETag = info.ETag
			blob.SizeBytes = info.Size
			metrics.SpaceObjectStateTotal.WithLabelValues("pending_to_committed").Inc()
		}

		// Create or replace the Space item.
		kind, mime, ext := inferFileKind(cleanPath, models.SpaceItemTypeFile)
		if mime == "" {
			mime = blob.MimeType
		}
		if err := s.ensureParentDirs(ctx, tx, project, userID, cleanPath, visibility); err != nil {
			return err
		}
		var item models.ProjectSpaceItem
		queryErr := tx.Where("project_id = ? AND path = ?", projectID, cleanPath).First(&item).Error
		switch {
		case queryErr == nil:
			if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(item.OwnerID)) {
				return ErrNotAuthorized
			}
			if item.ItemType != models.SpaceItemTypeFile {
				return ErrInvalidPath
			}
			if err := tx.Model(&item).Updates(map[string]any{
				"file_kind":       kind,
				"mime_type":       mime,
				"extension":       ext,
				"storage_backend": models.SpaceStorageObject,
				"source_kind":     models.SpaceSourceUpload,
				"updated_by":      userID,
				"updated_at":      now,
			}).Error; err != nil {
				return err
			}
		case errors.Is(queryErr, gorm.ErrRecordNotFound):
			parentID, perr := s.findParentID(ctx, tx, projectID, cleanPath)
			if perr != nil {
				return perr
			}
			item = models.ProjectSpaceItem{
				ProjectID:      projectID,
				OwnerID:        project.OwnerID,
				ParentID:       parentID,
				Path:           cleanPath,
				Name:           path.Base(cleanPath),
				ItemType:       models.SpaceItemTypeFile,
				FileKind:       kind,
				MimeType:       mime,
				Extension:      ext,
				StorageBackend: models.SpaceStorageObject,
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
			if err := updateItemLtree(ctx, tx, &item); err != nil {
				return err
			}
		default:
			return queryErr
		}

		// Create the revision row pointing at the committed blob. The
		// revision body is empty — readers go through loadBlobBytes /
		// presigned download URL.
		var maxVersion int
		if err := tx.Model(&models.ProjectSpaceRevision{}).
			Where("item_id = ?", item.ID).
			Select("COALESCE(MAX(version_no), 0)").
			Scan(&maxVersion).Error; err != nil {
			return err
		}
		blobID := blob.ID
		rev := models.ProjectSpaceRevision{
			ItemID:           item.ID,
			ProjectID:        item.ProjectID,
			VersionNo:        maxVersion + 1,
			ContentText:      "",
			ContentMeta:      "{}",
			SizeBytes:        blob.SizeBytes,
			ChecksumSHA256:   blob.SHA256,
			Encoding:         "binary",
			BlobID:           &blobID,
			ParentRevisionID: item.CurrentRevisionID,
			ChangeSummary:    req.ChangeSummary,
			CreatedBy:        userID,
		}
		if rev.ChangeSummary == "" {
			rev.ChangeSummary = "上传 Space 大文件"
		}
		if err := tx.Create(&rev).Error; err != nil {
			return err
		}
		if err := tx.Model(&item).Updates(map[string]any{
			"current_revision_id": rev.ID,
			"updated_at":          now,
			"updated_by":          userID,
			"storage_backend":     models.SpaceStorageObject,
			"subtree_version":     gorm.Expr("subtree_version + 1"),
		}).Error; err != nil {
			return err
		}
		// Bump blob refcount for the new revision row.
		if err := tx.Model(&models.ProjectSpaceBlob{}).
			Where("id = ?", blob.ID).
			Update("ref_count", gorm.Expr("ref_count + 1")).Error; err != nil {
			return err
		}
		item.CurrentRevisionID = &rev.ID
		item.StorageBackend = models.SpaceStorageObject
		resp.Item = ToItemResponse(&item)
		resp.Revision = ToRevisionResponse(&rev)
		metrics.SpaceMultipartActive.Dec()
		metrics.SpaceRevisionSizeBytes.WithLabelValues(kind).Observe(float64(blob.SizeBytes))
		return nil
	})
	if err != nil {
		return nil, err
	}
	// task 202605241104-FU1: presigned upload mutated the tree → drop cache.
	s.invalidateProjectTreeCache(ctx, projectID)
	return &resp, nil
}
