package space

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

// inlineBlobThreshold marks the boundary between inline-bytea storage and
// MinIO object storage. Below this size the payload is stored in
// project_space_blobs.inline_data; above, it goes to MinIO.
//
// task 202605240923-space-storage-m1-foundations (T3). Picked at 16 KiB to
// match the design (keeps the DB hot row narrow, avoids TOAST churn).
const inlineBlobThreshold = 16 * 1024

// objectUploadHardLimit is the largest payload the inline-API path will
// accept; anything bigger must go through the presigned-multipart endpoint
// (T5). Keeping the cap finite is what enforces the legacy
// maxSpaceUploadBytes intent at the new content router.
const objectUploadHardLimit = 100 * 1024 * 1024

// blobStoreContext captures the runtime dependencies the blob router needs;
// any of them may be nil — that signals "fall back to legacy inline path"
// (useful for unit tests and dev environments without MinIO/Redis).
type blobStoreContext struct {
	s3 *s3client.Client
}

// findOrCreateBlob is the content-addressable storage entry point.
// Given the raw bytes, it either reuses an existing blob with the same
// sha256 (dedup, "秒传") or creates a new one.
//
// Returns the blob and whether it was a dedup hit (for metrics).
//
// IMPORTANT: When data > inlineBlobThreshold and bsc.s3 is nil, this
// function returns an error — the caller must catch ErrUnsupportedContent
// and fall back to the legacy createRevisionData path (which inlines).
// In wired-up production code, bsc.s3 is never nil after T2/T5 land.
func (bsc *blobStoreContext) findOrCreateBlob(
	ctx context.Context,
	tx *gorm.DB,
	data []byte,
	mimeType string,
) (*models.ProjectSpaceBlob, bool, error) {
	sum := sha256.Sum256(data)
	sha := hex.EncodeToString(sum[:])

	// Dedup: an existing committed blob with the same sha256 is reusable.
	var existing models.ProjectSpaceBlob
	if err := tx.WithContext(ctx).
		Where("sha256 = ? AND object_state IN ?", sha, []string{models.SpaceBlobStateCommitted}).
		First(&existing).Error; err == nil {
		// Bump ref_count atomically.
		if err := tx.WithContext(ctx).
			Model(&models.ProjectSpaceBlob{}).
			Where("id = ?", existing.ID).
			Clauses(clause.Locking{Strength: "UPDATE"}).
			Update("ref_count", gorm.Expr("ref_count + 1")).Error; err != nil {
			return nil, false, err
		}
		metrics.SpaceBlobUploadTotal.WithLabelValues("hit").Inc()
		existing.RefCount++
		return &existing, true, nil
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, false, err
	}

	// Miss: create a new blob. Inline if small enough, otherwise route to
	// MinIO with the two-phase pending → committed lifecycle.
	size := int64(len(data))
	blob := models.ProjectSpaceBlob{
		ID:           uuid.New(),
		SHA256:       sha,
		SizeBytes:    size,
		MimeType:     mimeType,
		StorageClass: models.SpaceBlobClassInline,
		RefCount:     1,
		CreatedAt:    time.Now(),
	}

	if size <= inlineBlobThreshold {
		blob.InlineData = append([]byte(nil), data...)
		blob.ObjectState = models.SpaceBlobStateCommitted
		now := time.Now()
		blob.CommittedAt = &now
	} else {
		if bsc.s3 == nil {
			// No object store wired — caller must fall back to legacy path
			// (which writes inline TEXT into the revision row directly).
			return nil, false, ErrUnsupportedContent
		}
		if size > objectUploadHardLimit {
			return nil, false, ErrUploadTooLarge
		}
		blob.StorageClass = models.SpaceBlobClassObject
		blob.ObjectKey = s3client.GenerateSpaceBlobPath(sha)
		blob.ObjectState = models.SpaceBlobStatePending
	}

	if err := tx.WithContext(ctx).Create(&blob).Error; err != nil {
		return nil, false, err
	}

	// Phase 1: upload to MinIO (object class only). On failure, the
	// pending row is left for the orphan GC to reap. The DB transaction
	// is NOT rolled back on upload failure when we want the blob row to
	// survive for retry — so we surface the upload error to the caller
	// and let the surrounding service tx decide policy.
	if blob.StorageClass == models.SpaceBlobClassObject {
		reader := bytes.NewReader(data)
		if err := bsc.s3.Upload(ctx, blob.ObjectKey, reader, size, mimeType); err != nil {
			return nil, false, err
		}
	}

	// Phase 2: mark committed (within the same tx — readers won't see it
	// until commit, so this is safe).
	if blob.ObjectState != models.SpaceBlobStateCommitted {
		now := time.Now()
		if err := tx.WithContext(ctx).
			Model(&models.ProjectSpaceBlob{}).
			Where("id = ?", blob.ID).
			Updates(map[string]any{
				"object_state": models.SpaceBlobStateCommitted,
				"committed_at": now,
			}).Error; err != nil {
			return nil, false, err
		}
		blob.ObjectState = models.SpaceBlobStateCommitted
		blob.CommittedAt = &now
		metrics.SpaceObjectStateTotal.WithLabelValues("pending_to_committed").Inc()
	}

	metrics.SpaceBlobUploadTotal.WithLabelValues("miss").Inc()
	metrics.SpaceRevisionSizeBytes.WithLabelValues(mimeType).Observe(float64(size))
	return &blob, false, nil
}

// loadBlobBytes resolves the actual payload bytes for a blob, transparently
// fetching from MinIO for object-class blobs. Used by GetContent on the
// read path. Inline blobs return InlineData; object blobs stream from
// MinIO with size capped at objectUploadHardLimit (callers that need
// presigned download URLs should not use this path).
func (bsc *blobStoreContext) loadBlobBytes(ctx context.Context, blob *models.ProjectSpaceBlob) ([]byte, error) {
	if blob == nil {
		return nil, nil
	}
	if blob.StorageClass == models.SpaceBlobClassInline {
		out := make([]byte, len(blob.InlineData))
		copy(out, blob.InlineData)
		return out, nil
	}
	if blob.StorageClass != models.SpaceBlobClassObject {
		return nil, nil
	}
	if bsc.s3 == nil {
		return nil, ErrUnsupportedContent
	}
	rc, err := bsc.s3.Download(ctx, blob.ObjectKey)
	if err != nil {
		return nil, err
	}
	defer rc.Close()
	return io.ReadAll(io.LimitReader(rc, objectUploadHardLimit+1))
}
