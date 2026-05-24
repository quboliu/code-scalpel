// Package spacebackfill walks legacy project_space_revisions rows that
// still carry their payload in ContentText (pre-T3) and migrates the
// bytes to the new CAS blob storage (project_space_blobs). Designed to
// run as a low-priority background loop alongside the production traffic
// — uses FOR UPDATE SKIP LOCKED so concurrent user writes win.
//
// task 202605240923-space-storage-m1-foundations (T9). dual-write is
// implicit (T3 already double-writes for new revisions); this worker
// only catches up the historical tail.
package spacebackfill

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const (
	// Inline cutoff matches pkg/api/space.inlineBlobThreshold. Duplicated
	// here so the worker isn't import-coupled to the space package.
	inlineCutoff = 16 * 1024

	defaultBatchSize = 200
)

// Runner backfills revisions in batches; it is safe to run as a singleton
// goroutine — concurrent runs would each take a disjoint slice of the
// outstanding work thanks to FOR UPDATE SKIP LOCKED.
type Runner struct {
	DB        *gorm.DB
	S3        *s3client.Client
	BatchSize int
	Interval  time.Duration
}

// Run loops forever, draining the backlog one batch at a time. Stops
// cleanly when ctx is cancelled. On per-row errors, increments the
// backfill-errors metric and continues with the next batch (one bad
// blob shouldn't stall the migration).
func (r *Runner) Run(ctx context.Context) error {
	if r.BatchSize <= 0 {
		r.BatchSize = defaultBatchSize
	}
	if r.Interval <= 0 {
		r.Interval = 2 * time.Second
	}
	ticker := time.NewTicker(r.Interval)
	defer ticker.Stop()

	for {
		processed, err := r.RunBatch(ctx)
		if err != nil {
			slog.Error("space-backfill batch error", "error", err)
		}
		if processed == 0 {
			slog.Info("space-backfill idle — no rows to migrate this tick")
		}

		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
		}
	}
}

// RunBatch processes one batch and returns the number of rows actually
// migrated (errors count as "processed" so the loop makes forward
// progress even when MinIO is flaky).
func (r *Runner) RunBatch(ctx context.Context) (int, error) {
	processed := 0
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var rows []models.ProjectSpaceRevision
		// Skip-locked claims a non-overlapping window; concurrent workers
		// (e.g. one per process) won't conflict.
		if err := tx.Raw(`
			SELECT * FROM project_space_revisions
			WHERE blob_id IS NULL
			  AND content_text <> ''
			  AND deleted_at IS NULL
			ORDER BY created_at ASC
			LIMIT ?
			FOR UPDATE SKIP LOCKED
		`, r.BatchSize).Scan(&rows).Error; err != nil {
			return err
		}
		for i := range rows {
			rev := &rows[i]
			if err := r.migrateOne(ctx, tx, rev); err != nil {
				metrics.SpaceBackfillProgress.WithLabelValues("error").Inc()
				slog.Warn("space-backfill row error", "revision_id", rev.ID, "error", err)
				continue
			}
			metrics.SpaceBackfillProgress.WithLabelValues("ok").Inc()
			processed++
		}
		return nil
	})
	return processed, err
}

// migrateOne moves a single revision's ContentText into a blob row.
// Inline if the payload fits in inlineCutoff; MinIO upload otherwise.
// Idempotent — re-running on the same revision is a no-op once blob_id
// is set.
func (r *Runner) migrateOne(ctx context.Context, tx *gorm.DB, rev *models.ProjectSpaceRevision) error {
	data := []byte(rev.ContentText)
	if len(data) == 0 {
		metrics.SpaceBackfillProgress.WithLabelValues("skip").Inc()
		return nil
	}
	sum := sha256.Sum256(data)
	sha := hex.EncodeToString(sum[:])

	// Dedup against an existing blob with the same content hash.
	var existing models.ProjectSpaceBlob
	if err := tx.Where("sha256 = ? AND object_state = ?", sha, models.SpaceBlobStateCommitted).
		First(&existing).Error; err == nil {
		return r.attachBlob(tx, rev, existing.ID)
	} else if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	// Build a new blob row. Inline first, then upload if oversized.
	blob := models.ProjectSpaceBlob{
		ID:           uuid.New(),
		SHA256:       sha,
		SizeBytes:    int64(len(data)),
		MimeType:     "", // unknown at this layer; revision doesn't carry it
		StorageClass: models.SpaceBlobClassInline,
		RefCount:     0,
		CreatedAt:    time.Now(),
	}
	if int64(len(data)) <= inlineCutoff {
		blob.InlineData = append([]byte(nil), data...)
		blob.ObjectState = models.SpaceBlobStateCommitted
		now := time.Now()
		blob.CommittedAt = &now
	} else {
		if r.S3 == nil {
			return errors.New("backfill needs MinIO for >16 KiB rows but s3 client is nil")
		}
		blob.StorageClass = models.SpaceBlobClassObject
		blob.ObjectKey = s3client.GenerateSpaceBlobPath(sha)
		blob.ObjectState = models.SpaceBlobStatePending
	}
	if err := tx.Create(&blob).Error; err != nil {
		return err
	}
	if blob.StorageClass == models.SpaceBlobClassObject {
		if err := r.S3.Upload(ctx, blob.ObjectKey, bytes.NewReader(data), int64(len(data)), blob.MimeType); err != nil {
			return err
		}
		now := time.Now()
		if err := tx.Model(&models.ProjectSpaceBlob{}).
			Where("id = ?", blob.ID).
			Updates(map[string]any{
				"object_state": models.SpaceBlobStateCommitted,
				"committed_at": now,
			}).Error; err != nil {
			return err
		}
		blob.ObjectState = models.SpaceBlobStateCommitted
		blob.CommittedAt = &now
		metrics.SpaceObjectStateTotal.WithLabelValues("pending_to_committed").Inc()
	}
	return r.attachBlob(tx, rev, blob.ID)
}

func (r *Runner) attachBlob(tx *gorm.DB, rev *models.ProjectSpaceRevision, blobID uuid.UUID) error {
	if err := tx.Model(&models.ProjectSpaceRevision{}).
		Where("id = ?", rev.ID).
		Update("blob_id", blobID).Error; err != nil {
		return err
	}
	// Bump refcount so the GC won't reclaim a blob a real revision points at.
	return tx.Model(&models.ProjectSpaceBlob{}).
		Where("id = ?", blobID).
		Update("ref_count", gorm.Expr("ref_count + 1")).Error
}
