package diagramsets

import (
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// staleThreshold marks a "processing" job whose lock is older than this as
// recoverable — its worker presumably died. The runner reclaims them.
const staleThreshold = 5 * time.Minute

// Queue owns the diagram_index_jobs table. It is intentionally separate from
// pkg/queue (which handles project-scoped code-analysis jobs) because the
// Diagram Sets domain has no project concept and a different lifecycle.
type Queue struct {
	db *gorm.DB
}

// NewQueue binds the queue to a GORM handle.
func NewQueue(db *gorm.DB) *Queue {
	return &Queue{db: db}
}

// Enqueue creates one pending job for the given diagram. It is safe to call
// repeatedly: pending jobs for the same diagram coalesce naturally because the
// runner processes them in order and a later run simply overwrites earlier
// index output. We accept the duplication cost for simplicity.
func (q *Queue) Enqueue(diagramID uuid.UUID) (uuid.UUID, error) {
	job := models.DiagramIndexJob{
		DiagramID: diagramID,
		Status:    models.DiagramIndexJobPending,
	}
	if err := q.db.Create(&job).Error; err != nil {
		return uuid.Nil, err
	}
	return job.ID, nil
}

// Dequeue claims up to `batch` pending jobs atomically. The caller is expected
// to call MarkDone / MarkFailed on each within the staleThreshold or the row
// will be reclaimed on the next RecoverStale pass.
//
// Implementation uses PostgreSQL's FOR UPDATE SKIP LOCKED inside a single
// transaction so multiple runners can run concurrently without colliding —
// even though the current deployment only starts one.
func (q *Queue) Dequeue(batch int) ([]models.DiagramIndexJob, error) {
	if batch <= 0 {
		batch = 1
	}
	var claimed []models.DiagramIndexJob
	err := q.db.Transaction(func(tx *gorm.DB) error {
		var rows []models.DiagramIndexJob
		if err := tx.
			Clauses().
			Raw(`SELECT * FROM diagram_index_jobs
			     WHERE status = ?
			     ORDER BY created_at ASC
			     LIMIT ?
			     FOR UPDATE SKIP LOCKED`,
				models.DiagramIndexJobPending, batch).
			Scan(&rows).Error; err != nil {
			return err
		}
		if len(rows) == 0 {
			return nil
		}
		ids := make([]uuid.UUID, len(rows))
		for i := range rows {
			ids[i] = rows[i].ID
		}
		now := time.Now().UTC()
		if err := tx.Model(&models.DiagramIndexJob{}).
			Where("id IN ?", ids).
			Updates(map[string]any{
				"status":     models.DiagramIndexJobProcessing,
				"locked_at":  now,
				"started_at": now,
				"attempts":   gorm.Expr("attempts + 1"),
			}).Error; err != nil {
			return err
		}
		claimed = rows
		return nil
	})
	return claimed, err
}

// MarkDone marks one job as completed successfully.
func (q *Queue) MarkDone(jobID uuid.UUID) error {
	now := time.Now().UTC()
	return q.db.Model(&models.DiagramIndexJob{}).
		Where("id = ?", jobID).
		Updates(map[string]any{
			"status":        models.DiagramIndexJobSuccess,
			"completed_at":  now,
			"error_message": "",
			"locked_at":     nil,
		}).Error
}

// MarkFailed records an error and frees the lock. Caller decides whether to
// retry by re-enqueueing.
func (q *Queue) MarkFailed(jobID uuid.UUID, cause error) error {
	if cause == nil {
		cause = errors.New("unknown failure")
	}
	now := time.Now().UTC()
	return q.db.Model(&models.DiagramIndexJob{}).
		Where("id = ?", jobID).
		Updates(map[string]any{
			"status":        models.DiagramIndexJobFailed,
			"completed_at":  now,
			"error_message": cause.Error(),
			"locked_at":     nil,
		}).Error
}

// RecoverStale flips any "processing" row whose lock is older than
// staleThreshold back to pending so it can be retried. Called periodically
// by the runner.
func (q *Queue) RecoverStale() (int64, error) {
	cutoff := time.Now().UTC().Add(-staleThreshold)
	res := q.db.Model(&models.DiagramIndexJob{}).
		Where("status = ? AND locked_at < ?", models.DiagramIndexJobProcessing, cutoff).
		Updates(map[string]any{
			"status":    models.DiagramIndexJobPending,
			"locked_at": nil,
		})
	return res.RowsAffected, res.Error
}
