// Package paradigmextraction implements the asynchronous asset
// system-paradigm extraction pipeline.
package paradigmextraction

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// MaxAttempts 是单个资产抽取任务的尝试上限。达到上限的 failed 任务不再被
// 复活、也不再进入 backfill 候选——否则毒资产（内容永远解析失败等）会被
// 每个 backfill 周期无限重试，持续烧 LLM 成本。
const MaxAttempts = 5

// MinimumContentRunes is the shared document/diagram extraction threshold.
const MinimumContentRunes = 200

var (
	ErrUnsupportedAssetKind = errors.New("unsupported paradigm extraction asset kind")
	ErrJobNotProcessing     = errors.New("paradigm extraction job is not processing")
)

// Enqueuer is the narrow creation-hook port used by asset creation and the
// codeset analysis-completed event subscriber.
// services. Implementations must deduplicate active work for one asset.
type Enqueuer interface {
	Enqueue(ctx context.Context, assetKind models.ParadigmAssetKind, assetID uuid.UUID) error
}

// Queue owns paradigm_extraction_jobs. It deliberately does not reuse the
// project-scoped analysis queue because documents and diagrams have no project
// context and follow a different lifecycle.
type Queue struct {
	db  *gorm.DB
	now func() time.Time
}

func NewQueue(db *gorm.DB) *Queue {
	return &Queue{db: db, now: func() time.Time { return time.Now().UTC() }}
}

// Enqueue schedules one asset. Repeated calls coalesce while a pending or
// processing row exists. A failed row is revived so attempts remain useful and
// an unconfigured LLM does not grow one history row per backfill tick.
func (q *Queue) Enqueue(ctx context.Context, assetKind models.ParadigmAssetKind, assetID uuid.UUID) error {
	_, err := q.enqueue(ctx, assetKind, assetID, uuid.Nil)
	return err
}

// RetryExhausted starts a new history row for one specific exhausted job after
// an operator corrects its cause. Replaying the same command cannot start a second job.
func (q *Queue) RetryExhausted(ctx context.Context, failedID uuid.UUID) (bool, error) {
	var job models.ParadigmExtractionJob
	if err := q.db.WithContext(ctx).First(&job, "id = ?", failedID).Error; err != nil {
		return false, err
	}
	if job.Status != models.ParadigmExtractionJobFailed || job.Attempts < MaxAttempts {
		return false, errors.New("the selected extraction job has not exhausted its retry budget")
	}
	return q.enqueue(ctx, job.AssetKind, job.AssetID, failedID)
}

func (q *Queue) enqueue(ctx context.Context, assetKind models.ParadigmAssetKind, assetID, exhaustedID uuid.UUID) (bool, error) {
	if q == nil || q.db == nil {
		return false, errors.New("paradigm extraction queue is not configured")
	}
	if !supportedAssetKind(assetKind) {
		return false, fmt.Errorf("%w: %q", ErrUnsupportedAssetKind, assetKind)
	}
	if assetID == uuid.Nil {
		return false, errors.New("paradigm extraction asset id is required")
	}

	created := false
	err := q.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var readyLinks int64
		if err := tx.Table("paradigm_asset_links AS l").
			Joins("JOIN paradigms AS p ON p.id = l.paradigm_id").
			Where("l.asset_kind = ? AND l.asset_id = ? AND l.link_origin = ? AND p.origin = ?",
				assetKind, assetID, models.ParadigmLinkOriginAuto, models.ParadigmOriginSystem).
			Count(&readyLinks).Error; err != nil {
			return err
		}
		if readyLinks > 0 {
			return nil
		}

		var active models.ParadigmExtractionJob
		err := tx.Where("asset_kind = ? AND asset_id = ? AND status IN ?",
			assetKind, assetID, activeStatuses()).
			Order("created_at DESC, id DESC").First(&active).Error
		if err == nil {
			return nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}

		var latest models.ParadigmExtractionJob
		err = tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("asset_kind = ? AND asset_id = ?", assetKind, assetID).
			Order("created_at DESC, id DESC").First(&latest).Error
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		if exhaustedID != uuid.Nil && (err != nil || latest.ID != exhaustedID) {
			return nil
		}
		if err == nil && latest.Status == models.ParadigmExtractionJobFailed && exhaustedID == uuid.Nil {
			if latest.Attempts >= MaxAttempts {
				return nil
			}
			result := tx.Model(&models.ParadigmExtractionJob{}).
				Where("id = ? AND status = ?", latest.ID, models.ParadigmExtractionJobFailed).
				Updates(map[string]any{
					"status":     models.ParadigmExtractionJobPending,
					"error":      "",
					"updated_at": q.now(),
				})
			if result.Error != nil {
				return result.Error
			}
			created = result.RowsAffected == 1
			return nil
		}
		job := &models.ParadigmExtractionJob{
			ID:        uuid.New(),
			AssetKind: assetKind,
			AssetID:   assetID,
			Status:    models.ParadigmExtractionJobPending,
		}
		result := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(job)
		if result.Error != nil {
			return result.Error
		}
		created = result.RowsAffected == 1
		return nil
	})
	return created, err
}

// Dequeue atomically claims pending work with PostgreSQL SKIP LOCKED semantics.
// SQLite ignores the locking clause, which keeps unit tests deterministic while
// production callers remain safe under multiple API replicas.
func (q *Queue) Dequeue(ctx context.Context, batch int) ([]models.ParadigmExtractionJob, error) {
	if batch <= 0 {
		batch = 1
	}
	var claimed []models.ParadigmExtractionJob
	err := q.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var pending []models.ParadigmExtractionJob
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"}).
			Where("status = ?", models.ParadigmExtractionJobPending).
			Order("created_at ASC, id ASC").Limit(batch).Find(&pending).Error; err != nil {
			return err
		}

		now := q.now()
		claimed = make([]models.ParadigmExtractionJob, 0, len(pending))
		for i := range pending {
			job := pending[i]
			result := tx.Model(&models.ParadigmExtractionJob{}).
				Where("id = ? AND status = ?", job.ID, models.ParadigmExtractionJobPending).
				Updates(map[string]any{
					"status":     models.ParadigmExtractionJobProcessing,
					"attempts":   gorm.Expr("attempts + 1"),
					"error":      "",
					"updated_at": now,
				})
			if result.Error != nil {
				return result.Error
			}
			if result.RowsAffected == 0 {
				continue
			}
			job.Status = models.ParadigmExtractionJobProcessing
			job.Attempts++
			job.Error = ""
			job.UpdatedAt = now
			claimed = append(claimed, job)
		}
		return nil
	})
	return claimed, err
}

func (q *Queue) MarkSuccess(ctx context.Context, jobID uuid.UUID) error {
	return q.markTerminal(ctx, jobID, models.ParadigmExtractionJobSuccess, "")
}

func (q *Queue) MarkFailed(ctx context.Context, jobID uuid.UUID, cause error) error {
	message := "unknown extraction failure"
	if cause != nil {
		message = cause.Error()
	}
	return q.markTerminal(ctx, jobID, models.ParadigmExtractionJobFailed, message)
}

func (q *Queue) MarkSkippedUserEdited(ctx context.Context, jobID uuid.UUID) error {
	return q.markTerminal(ctx, jobID, models.ParadigmExtractionJobSkippedUserEdited, "")
}

func (q *Queue) markTerminal(ctx context.Context, jobID uuid.UUID, status models.ParadigmExtractionJobStatus, message string) error {
	result := q.db.WithContext(ctx).Model(&models.ParadigmExtractionJob{}).
		Where("id = ? AND status = ?", jobID, models.ParadigmExtractionJobProcessing).
		Updates(map[string]any{
			"status":     status,
			"error":      message,
			"updated_at": q.now(),
		})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return fmt.Errorf("%w: %s", ErrJobNotProcessing, jobID)
	}
	return nil
}

// Heartbeat refreshes updated_at, which doubles as the processing lease clock
// because the adjudicated table deliberately has no locked_at column.
func (q *Queue) Heartbeat(ctx context.Context, jobID uuid.UUID) error {
	return q.db.WithContext(ctx).Model(&models.ParadigmExtractionJob{}).
		Where("id = ? AND status = ?", jobID, models.ParadigmExtractionJobProcessing).
		Update("updated_at", q.now()).Error
}

func (q *Queue) RecoverStale(ctx context.Context, staleAfter time.Duration) (int64, error) {
	if staleAfter <= 0 {
		return 0, errors.New("stale duration must be positive")
	}
	result := q.db.WithContext(ctx).Model(&models.ParadigmExtractionJob{}).
		Where("status = ? AND updated_at < ?", models.ParadigmExtractionJobProcessing, q.now().Add(-staleAfter)).
		Updates(map[string]any{
			"status":     models.ParadigmExtractionJobPending,
			"updated_at": q.now(),
		})
	return result.RowsAffected, result.Error
}

// EnqueueMissingSystemParadigms is the S2 guardian backfill. It scans only the
// document and diagram asset kinds and schedules assets that have neither a pipeline-owned
// system paradigm (system identity + auto link) nor active extraction work.
// A manually linked system paradigm remains a user-selected reference and
// must never become the automatic extractor's update target.
func (q *Queue) EnqueueMissingSystemParadigms(ctx context.Context, limit int) (int, error) {
	if limit <= 0 {
		limit = 100
	}
	type missingAsset struct {
		AssetKind models.ParadigmAssetKind `gorm:"column:asset_kind"`
		AssetID   uuid.UUID                `gorm:"column:asset_id"`
		LastJobAt *time.Time               `gorm:"column:last_job_at"`
	}
	var missing []missingAsset
	query := `
		SELECT asset_kind, asset_id, last_job_at
		FROM (
			SELECT 'document' AS asset_kind, d.id AS asset_id, MAX(j.updated_at) AS last_job_at
			FROM documents AS d
			LEFT JOIN paradigm_extraction_jobs AS j
			  ON j.asset_kind = 'document' AND j.asset_id = d.id
			WHERE LENGTH(CASE
				WHEN TRIM(COALESCE(d.markdown, '')) <> '' THEN d.markdown
				ELSE COALESCE(CAST(d.content AS TEXT), '')
			END) >= ?
			AND NOT EXISTS (
				SELECT 1
				FROM paradigm_asset_links AS l
				JOIN paradigms AS p ON p.id = l.paradigm_id
				WHERE l.asset_kind = 'document' AND l.asset_id = d.id
				  AND l.link_origin = 'auto' AND p.origin = 'system'
			)
			AND NOT EXISTS (
				SELECT 1 FROM paradigm_extraction_jobs AS j
				WHERE j.asset_kind = 'document' AND j.asset_id = d.id
				  AND j.status IN ('pending', 'processing')
			)
			AND NOT EXISTS (
				SELECT 1 FROM paradigm_extraction_jobs AS j
				WHERE j.asset_kind = 'document' AND j.asset_id = d.id
				  AND j.status = 'failed' AND j.attempts >= ?
			)
			GROUP BY d.id
			UNION ALL
			SELECT 'diagram' AS asset_kind, ds.id AS asset_id, MAX(j.updated_at) AS last_job_at
			FROM diagram_sets AS ds
			LEFT JOIN paradigm_extraction_jobs AS j
			  ON j.asset_kind = 'diagram' AND j.asset_id = ds.id
			WHERE LENGTH(COALESCE(ds.source, '')) >= ?
			AND NOT EXISTS (
				SELECT 1
				FROM paradigm_asset_links AS l
				JOIN paradigms AS p ON p.id = l.paradigm_id
				WHERE l.asset_kind = 'diagram' AND l.asset_id = ds.id
				  AND l.link_origin = 'auto' AND p.origin = 'system'
			)
			AND NOT EXISTS (
				SELECT 1 FROM paradigm_extraction_jobs AS j
				WHERE j.asset_kind = 'diagram' AND j.asset_id = ds.id
				  AND j.status IN ('pending', 'processing')
			)
			AND NOT EXISTS (
				SELECT 1 FROM paradigm_extraction_jobs AS j
				WHERE j.asset_kind = 'diagram' AND j.asset_id = ds.id
				  AND j.status = 'failed' AND j.attempts >= ?
			)
			GROUP BY ds.id
		) AS missing_assets
		ORDER BY CASE WHEN last_job_at IS NULL THEN 0 ELSE 1 END,
		         last_job_at ASC, asset_kind, asset_id
		LIMIT ?`
	if err := q.db.WithContext(ctx).Raw(
		query,
		MinimumContentRunes, MaxAttempts,
		MinimumContentRunes, MaxAttempts,
		limit,
	).Scan(&missing).Error; err != nil {
		return 0, err
	}

	enqueued := 0
	for _, asset := range missing {
		created, err := q.enqueue(ctx, asset.AssetKind, asset.AssetID, uuid.Nil)
		if err != nil {
			return enqueued, err
		}
		if created {
			enqueued++
		}
	}
	return enqueued, nil
}

// EnqueueMissingSystemCodesetParadigms is intentionally separate from the S2
// backfill. Codeset reverse design costs eight-plus-one LLM calls, so callers
// must opt in explicitly (CS_PARADIGM_CODESET_BACKFILL_DISABLED defaults true).
func (q *Queue) EnqueueMissingSystemCodesetParadigms(ctx context.Context, limit int) (int, error) {
	if limit <= 0 {
		limit = 100
	}
	type missingAsset struct {
		AssetID uuid.UUID `gorm:"column:asset_id"`
	}
	var missing []missingAsset
	query := `
		SELECT p.id AS asset_id
		FROM projects AS p
		WHERE NOT EXISTS (
			SELECT 1 FROM paradigm_asset_links AS l
			JOIN paradigms AS pa ON pa.id = l.paradigm_id
			WHERE l.asset_kind = 'codeset' AND l.asset_id = p.id
			  AND l.link_origin = 'auto' AND pa.origin = 'system'
		)
		AND NOT EXISTS (
			SELECT 1 FROM paradigm_extraction_jobs AS j
			WHERE j.asset_kind = 'codeset' AND j.asset_id = p.id
			  AND j.status IN ('pending', 'processing')
		)
		AND NOT EXISTS (
			SELECT 1 FROM paradigm_extraction_jobs AS j
			WHERE j.asset_kind = 'codeset' AND j.asset_id = p.id
			  AND j.status = 'failed' AND j.attempts >= ?
		)
		ORDER BY p.created_at ASC, p.id ASC
		LIMIT ?`
	if err := q.db.WithContext(ctx).Raw(query, MaxAttempts, limit).Scan(&missing).Error; err != nil {
		return 0, err
	}
	enqueued := 0
	for _, asset := range missing {
		created, err := q.enqueue(ctx, models.ParadigmAssetKindCodeset, asset.AssetID, uuid.Nil)
		if err != nil {
			return enqueued, err
		}
		if created {
			enqueued++
		}
	}
	return enqueued, nil
}

// DocumentContentEligible mirrors the extractor's markdown-first input rule
// and measures Unicode code points rather than UTF-8 bytes.
func DocumentContentEligible(markdown, content string) bool {
	if strings.TrimSpace(markdown) == "" {
		markdown = content
	}
	return utf8.RuneCountInString(markdown) >= MinimumContentRunes
}

// DiagramContentEligible measures the persisted diagram source in Unicode
// code points rather than UTF-8 bytes.
func DiagramContentEligible(source string) bool {
	return utf8.RuneCountInString(source) >= MinimumContentRunes
}

func supportedAssetKind(kind models.ParadigmAssetKind) bool {
	return kind == models.ParadigmAssetKindDocument || kind == models.ParadigmAssetKindDiagram || kind == models.ParadigmAssetKindCodeset
}

func activeStatuses() []models.ParadigmExtractionJobStatus {
	return []models.ParadigmExtractionJobStatus{
		models.ParadigmExtractionJobPending,
		models.ParadigmExtractionJobProcessing,
	}
}
