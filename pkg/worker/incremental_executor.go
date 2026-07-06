package worker

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	analyzerpkg "github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	"github.com/quboliu/code-scalpel/backend/pkg/coordination"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	"github.com/quboliu/code-scalpel/backend/pkg/sandbox"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"gorm.io/gorm"
)

const currentFingerprintSchemaVersion = 1

func (w *Worker) AnalyzeWithFingerprint(ctx context.Context, job *models.Job) (rerr error) {
	if w.sqlDB == nil {
		return fmt.Errorf("worker postgres sql DB is nil")
	}
	if w.db == nil {
		return fmt.Errorf("worker gorm DB is nil")
	}

	conn, err := w.sqlDB.Conn(ctx)
	if err != nil {
		return fmt.Errorf("pin postgres conn: %w", err)
	}
	defer func() {
		if cerr := w.closeProjectConn(conn); cerr != nil {
			w.logger.Error("close project lock connection failed", "err", cerr, "project_id", job.ProjectID)
			if rerr == nil {
				rerr = cerr
			}
		}
	}()

	if err := w.acquireProjectLockForRun(ctx, conn, job.ProjectID); err != nil {
		return err
	}
	defer func() {
		if uerr := w.releaseProjectLockForRun(context.Background(), conn, job.ProjectID); uerr != nil {
			w.logger.Error("release project lock failed", "err", uerr, "project_id", job.ProjectID)
			if rerr == nil {
				rerr = uerr
			}
		}
	}()

	hbCancel := w.startLockHeartbeatForRun(ctx, conn, job.ProjectID)
	defer hbCancel()

	run := &models.AnalysisRun{
		ID:                 uuid.New(),
		ProjectID:          job.ProjectID,
		JobID:              job.ID,
		SourceVersion:      sourceVersionForJob(job),
		UpdateDecision:     models.AnalysisRunUpdateDecisionPending,
		GraphWriteStatus:   models.AnalysisRunGraphWriteStatusPending,
		FidelityTier:       models.AnalysisRunFidelityUnknown,
		AnalysisStage:      string(analyzerpkg.StagePending),
		CapabilityManifest: "{}",
		DiagnosticsJSON:    "[]",
		StartedAt:          time.Now(),
	}
	// job 重试时上次失败尝试已建 run，uq_analysis_runs_job_id 唯一约束会让重建撞车；
	// 项目锁内先清掉旧 run 使 create 幂等。
	if err := w.db.WithContext(ctx).Where("job_id = ?", job.ID).Delete(&models.AnalysisRun{}).Error; err != nil {
		return fmt.Errorf("clear stale analysis_run for job retry: %w", err)
	}
	if err := w.db.WithContext(ctx).Create(run).Error; err != nil {
		return fmt.Errorf("create analysis_run: %w", err)
	}
	defer func() {
		if rerr != nil {
			if err := w.markAnalysisRunFailed(context.Background(), run, rerr); err != nil {
				w.logger.Error("mark analysis run failed", "err", err, "run_id", run.ID, "project_id", run.ProjectID)
			}
		}
	}()

	run.AnalysisStage = string(analyzerpkg.StageSourceDownload)
	sourceDir, cleanup, err := w.downloadSourceForRun(ctx, job)
	if err != nil {
		return err
	}
	defer cleanup()

	if err := w.reconcileJobLanguageWithSource(ctx, job, sourceDir); err != nil {
		return err
	}

	ir, runMeta, err := w.runAnalyzerForRun(ctx, sourceDir, job)
	if err != nil {
		return err
	}
	if err := validateAnalysisResult(job, ir); err != nil {
		return err
	}
	applyAnalysisRunMetadata(run, runMeta)

	run.AnalysisStage = string(analyzerpkg.StageFingerprint)
	newFps, err := w.computeFingerprintsForRun(ctx, sourceDir, ir)
	if err != nil {
		return fmt.Errorf("compute fingerprints: %w", err)
	}

	err = w.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		existing, err := loadExistingFingerprints(ctx, tx, job.ProjectID)
		if err != nil {
			return err
		}

		decision := decideUpdateForRun(existing, newFps)
		run.UpdateDecision = analysisRunDecision(decision)

		switch decision {
		case UpdateDecisionSkip:
			now := time.Now()
			if err := bumpLastSeenAt(ctx, tx, job.ProjectID, now); err != nil {
				return err
			}
			run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusCompleted
			run.AnalysisStage = string(analyzerpkg.StageCompleted)
			run.CompletedAt = &now
			run.FingerprintsSavedAt = &now

		case UpdateDecisionFull:
			run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusInProgress
			run.AnalysisStage = string(analyzerpkg.StageGraphWrite)
			if err := tx.WithContext(ctx).Save(run).Error; err != nil {
				return fmt.Errorf("mark analysis_run in_progress: %w", err)
			}

			if err := w.writeIRIncrementalForRun(ctx, job, ir); err != nil {
				run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusFailed
				run.ErrorMessage = err.Error()
				diagnostic := analyzerpkg.ClassifyAnalysisError(w.language, analyzerpkg.StageGraphWrite, err)
				run.FailureClass = string(diagnostic.Class)
				run.FailureStage = string(diagnostic.Stage)
				run.DiagnosticsJSON = analyzerpkg.MarshalDiagnostics(append(runMeta.Diagnostics, diagnostic))
				_ = tx.WithContext(ctx).Save(run).Error
				return err
			}

			if err := saveFingerprintsLoadPatch(ctx, tx, run, job.ProjectID, existing, newFps); err != nil {
				return err
			}

			now := time.Now()
			run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusCompleted
			run.AnalysisStage = string(analyzerpkg.StageCompleted)
			run.CompletedAt = &now
			run.FingerprintsSavedAt = &now

		default:
			return fmt.Errorf("unexpected update decision: %d", decision)
		}

		if err := tx.WithContext(ctx).Save(run).Error; err != nil {
			return fmt.Errorf("save analysis_run: %w", err)
		}
		return updateLatestSuccessfulRunCAS(ctx, tx, job.ProjectID, run.ID, *run.CompletedAt)
	})
	if err != nil {
		return err
	}

	return nil
}

func (w *Worker) AnalyzeDeepEnrichment(ctx context.Context, job *models.Job) (rerr error) {
	if w.sqlDB == nil {
		return fmt.Errorf("worker postgres sql DB is nil")
	}
	if w.db == nil {
		return fmt.Errorf("worker gorm DB is nil")
	}

	conn, err := w.sqlDB.Conn(ctx)
	if err != nil {
		return fmt.Errorf("pin postgres conn: %w", err)
	}
	defer func() {
		if cerr := w.closeProjectConn(conn); cerr != nil {
			w.logger.Error("close project lock connection failed", "err", cerr, "project_id", job.ProjectID)
			if rerr == nil {
				rerr = cerr
			}
		}
	}()

	if err := w.acquireProjectLockForRun(ctx, conn, job.ProjectID); err != nil {
		return err
	}
	defer func() {
		if uerr := w.releaseProjectLockForRun(context.Background(), conn, job.ProjectID); uerr != nil {
			w.logger.Error("release project lock failed", "err", uerr, "project_id", job.ProjectID)
			if rerr == nil {
				rerr = uerr
			}
		}
	}()

	hbCancel := w.startLockHeartbeatForRun(ctx, conn, job.ProjectID)
	defer hbCancel()

	run := &models.AnalysisRun{
		ID:                 uuid.New(),
		ProjectID:          job.ProjectID,
		JobID:              job.ID,
		SourceVersion:      sourceVersionForJob(job),
		UpdateDecision:     models.AnalysisRunUpdateDecisionFull,
		GraphWriteStatus:   models.AnalysisRunGraphWriteStatusPending,
		FidelityTier:       models.AnalysisRunFidelityUnknown,
		AnalysisStage:      string(analyzerpkg.StagePending),
		CapabilityManifest: "{}",
		DiagnosticsJSON:    "[]",
		StartedAt:          time.Now(),
	}
	if err := w.db.WithContext(ctx).Create(run).Error; err != nil {
		return fmt.Errorf("create analysis_run: %w", err)
	}
	defer func() {
		if rerr != nil {
			if err := w.markAnalysisRunFailed(context.Background(), run, rerr); err != nil {
				w.logger.Error("mark analysis run failed", "err", err, "run_id", run.ID, "project_id", run.ProjectID)
			}
		}
	}()

	run.AnalysisStage = string(analyzerpkg.StageSourceDownload)
	sourceDir, cleanup, err := w.downloadSourceForRun(ctx, job)
	if err != nil {
		return err
	}
	defer cleanup()

	ir, runMeta, err := w.runAnalyzerForRun(ctx, sourceDir, job)
	if err != nil {
		return err
	}
	applyAnalysisRunMetadata(run, runMeta)

	run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusInProgress
	run.AnalysisStage = string(analyzerpkg.StageGraphWrite)
	if err := w.db.WithContext(ctx).Save(run).Error; err != nil {
		return fmt.Errorf("mark deep analysis_run in_progress: %w", err)
	}

	if err := w.writeIRIncrementalForRun(ctx, job, ir); err != nil {
		run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusFailed
		run.ErrorMessage = err.Error()
		diagnostic := analyzerpkg.ClassifyAnalysisError(w.language, analyzerpkg.StageGraphWrite, err)
		run.FailureClass = string(diagnostic.Class)
		run.FailureStage = string(diagnostic.Stage)
		run.DiagnosticsJSON = analyzerpkg.MarshalDiagnostics(append(runMeta.Diagnostics, diagnostic))
		_ = w.db.WithContext(ctx).Save(run).Error
		return err
	}

	now := time.Now()
	run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusCompleted
	run.AnalysisStage = string(analyzerpkg.StageCompleted)
	run.CompletedAt = &now
	if err := w.db.WithContext(ctx).Save(run).Error; err != nil {
		return fmt.Errorf("save deep analysis_run: %w", err)
	}
	return nil
}

func sourceVersionForJob(job *models.Job) string {
	if job == nil {
		return "unknown"
	}
	if v := strings.TrimSpace(job.CommitHash); v != "" {
		return v
	}
	return "job:" + job.ID.String()
}

func decideUpdateForRun(existing, newFps map[string]*models.ProjectFileFingerprint) UpdateDecision {
	if len(existing) == 0 {
		return UpdateDecisionFull
	}
	for _, fp := range existing {
		if fp == nil || fp.SchemaVersion != currentFingerprintSchemaVersion {
			return UpdateDecisionFull
		}
	}
	for path, fp := range newFps {
		existingFP := existing[path]
		if existingFP != nil && fp != nil && existingFP.Language != fp.Language {
			return UpdateDecisionFull
		}
	}
	return decideUpdate(existing, newFps)
}

func analysisRunDecision(decision UpdateDecision) models.AnalysisRunUpdateDecision {
	switch decision {
	case UpdateDecisionSkip:
		return models.AnalysisRunUpdateDecisionSkip
	case UpdateDecisionFull:
		return models.AnalysisRunUpdateDecisionFull
	default:
		return models.AnalysisRunUpdateDecisionPending
	}
}

func bumpLastSeenAt(ctx context.Context, tx *gorm.DB, projectID uuid.UUID, seenAt time.Time) error {
	if err := tx.WithContext(ctx).
		Model(&models.ProjectFileFingerprint{}).
		Where("project_id = ?", projectID).
		Updates(map[string]any{
			"last_seen_at": seenAt,
			"updated_at":   seenAt,
		}).Error; err != nil {
		return fmt.Errorf("bump fingerprint last_seen_at: %w", err)
	}
	return nil
}

func updateLatestSuccessfulRunCAS(ctx context.Context, tx *gorm.DB, projectID, runID uuid.UUID, completedAt time.Time) error {
	result := tx.WithContext(ctx).Exec(`
		UPDATE projects
		SET    latest_successful_run_id = ?,
		       latest_successful_completed_at = ?,
		       updated_at = NOW()
		WHERE  id = ?
		  AND  (
		       latest_successful_completed_at IS NULL
		       OR latest_successful_completed_at < ?
		  )
	`, runID, completedAt, projectID, completedAt)
	if result.Error != nil {
		return fmt.Errorf("CAS update latest successful run: %w", result.Error)
	}
	return nil
}

func (w *Worker) markAnalysisRunFailed(ctx context.Context, run *models.AnalysisRun, runErr error) error {
	if run == nil || run.ID == uuid.Nil || w.db == nil || runErr == nil {
		return nil
	}
	stage := analyzerpkg.AnalysisStage(run.AnalysisStage)
	if stage == "" {
		stage = analyzerpkg.StageDetect
	}
	diagnostic := analyzerpkg.ClassifyAnalysisError(w.language, stage, runErr)
	run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusFailed
	run.ErrorMessage = runErr.Error()
	run.FailureClass = string(diagnostic.Class)
	run.FailureStage = string(diagnostic.Stage)
	run.DiagnosticsJSON = analyzerpkg.MarshalDiagnostics([]analyzerpkg.Diagnostic{diagnostic})
	updates := map[string]any{
		"update_decision":    run.UpdateDecision,
		"graph_write_status": models.AnalysisRunGraphWriteStatusFailed,
		"error_message":      runErr.Error(),
		"analysis_stage":     run.AnalysisStage,
		"failure_class":      run.FailureClass,
		"failure_stage":      run.FailureStage,
		"diagnostics_json":   run.DiagnosticsJSON,
		"updated_at":         time.Now(),
	}
	return w.db.WithContext(ctx).Model(run).Updates(updates).Error
}

func applyAnalysisRunMetadata(run *models.AnalysisRun, meta analyzerpkg.RunMetadata) {
	if run == nil {
		return
	}
	if meta.Tier == "" {
		meta.Tier = analyzerpkg.FidelityUnknown
	}
	run.FidelityTier = models.AnalysisRunFidelityTier(meta.Tier)
	if meta.Analyzer != "" {
		run.AnalyzerKey = meta.Analyzer
	}
	if meta.Stage != "" {
		run.AnalysisStage = string(meta.Stage)
	}
	run.CapabilityManifest = analyzerpkg.MarshalCapabilities(meta.Capabilities)
	run.DiagnosticsJSON = analyzerpkg.MarshalDiagnostics(meta.Diagnostics)
}

func (w *Worker) downloadSourceForRun(ctx context.Context, job *models.Job) (string, func(), error) {
	if w.downloadSourceFunc != nil {
		return w.downloadSourceFunc(ctx, job)
	}
	return w.downloadSource(ctx, job)
}

func (w *Worker) runAnalyzerForRun(ctx context.Context, sourceDir string, job *models.Job) (*irv1.AnalysisResult, analyzerpkg.RunMetadata, error) {
	language := w.language
	if job != nil && strings.TrimSpace(job.Language) != "" {
		language = strings.TrimSpace(job.Language)
	}
	if w.runAnalyzerFunc != nil {
		result, err := w.runAnalyzerFunc(ctx, sourceDir, job)
		selectedAnalyzer := w.analyzerForJob(job)
		meta := analyzerpkg.FinalizeRunMetadata(analyzerpkg.DefaultRunMetadata(language, selectedAnalyzer), result, language, selectedAnalyzer)
		if err != nil {
			meta = analyzerpkg.AppendDiagnostic(meta, analyzerpkg.ClassifyAnalysisError(language, meta.Stage, err))
		}
		return result, meta, err
	}
	if w.runAnalyzerWithMetadataFunc != nil {
		result, meta, err := w.runAnalyzerWithMetadataFunc(ctx, sourceDir, job)
		meta = analyzerpkg.FinalizeRunMetadata(meta, result, language, w.analyzerForJob(job))
		if err != nil {
			meta = analyzerpkg.AppendDiagnostic(meta, analyzerpkg.ClassifyAnalysisError(language, meta.Stage, err))
		}
		return result, meta, err
	}

	var result *irv1.AnalysisResult
	var meta analyzerpkg.RunMetadata
	selectedAnalyzer := w.analyzerForJob(job)
	meta = analyzerpkg.DefaultRunMetadata(language, selectedAnalyzer)
	err := w.sandbox.Execute(ctx, func() error {
		var analyzeErr error
		if selectedAnalyzer == nil {
			return fmt.Errorf("analyzer not configured")
		}
		if optAz, ok := selectedAnalyzer.(analyzerpkg.OptionsMetadataAnalyzer); ok && job.Options != "" {
			result, meta, analyzeErr = optAz.AnalyzeWithOptionsAndMetadata(ctx, sourceDir, json.RawMessage(job.Options))
		} else if metaAz, ok := selectedAnalyzer.(analyzerpkg.MetadataAnalyzer); ok && (job == nil || job.Options == "") {
			result, meta, analyzeErr = metaAz.AnalyzeWithMetadata(ctx, sourceDir)
		} else if optAz, ok := selectedAnalyzer.(OptionsAnalyzer); ok && job.Options != "" {
			result, analyzeErr = optAz.AnalyzeWithOptions(ctx, sourceDir, json.RawMessage(job.Options))
		} else {
			result, analyzeErr = selectedAnalyzer.Analyze(ctx, sourceDir)
		}
		return analyzeErr
	})
	meta = analyzerpkg.FinalizeRunMetadata(meta, result, language, selectedAnalyzer)
	if err != nil {
		if err == sandbox.ErrTimeout {
			runErr := fmt.Errorf("analysis timed out")
			meta = analyzerpkg.AppendDiagnostic(meta, analyzerpkg.ClassifyAnalysisError(language, meta.Stage, runErr))
			return nil, meta, runErr
		}
		runErr := fmt.Errorf("analysis failed: %w", err)
		meta = analyzerpkg.AppendDiagnostic(meta, analyzerpkg.ClassifyAnalysisError(language, meta.Stage, runErr))
		return nil, meta, runErr
	}
	return result, meta, nil
}

func (w *Worker) computeFingerprintsForRun(ctx context.Context, sourceDir string, ir *irv1.AnalysisResult) (map[string]*models.ProjectFileFingerprint, error) {
	if w.computeFingerprintsForIRFunc != nil {
		return w.computeFingerprintsForIRFunc(ctx, sourceDir, ir)
	}
	return w.computeFingerprintsForIR(ctx, sourceDir, ir)
}

func (w *Worker) computeFingerprintsForIR(ctx context.Context, sourceDir string, ir *irv1.AnalysisResult) (map[string]*models.ProjectFileFingerprint, error) {
	result := make(map[string]*models.ProjectFileFingerprint)
	if ir == nil {
		return result, nil
	}

	globalLanguage := ir.GetLanguage()
	if globalLanguage == "" {
		globalLanguage = w.language
	}

	for _, node := range ir.GetNodes() {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		loc := node.GetLocation()
		if loc == nil || strings.TrimSpace(loc.GetFilePath()) == "" {
			continue
		}
		relPath, absPath, err := safeSourcePath(sourceDir, loc.GetFilePath())
		if err != nil {
			return nil, err
		}
		if _, ok := result[relPath]; ok {
			continue
		}
		language := fingerprintLanguage(globalLanguage, relPath)
		if language == "" {
			continue
		}
		content, err := os.ReadFile(absPath)
		if err != nil {
			return nil, fmt.Errorf("read source file %s: %w", relPath, err)
		}
		result[relPath] = &models.ProjectFileFingerprint{
			FilePath:      relPath,
			Language:      language,
			ContentHash:   computeFingerprint(content),
			SchemaVersion: currentFingerprintSchemaVersion,
		}
	}

	return result, nil
}

func fingerprintLanguage(globalLanguage, relPath string) string {
	switch strings.ToLower(strings.TrimSpace(globalLanguage)) {
	case analyzerpkg.LanguageGo,
		analyzerpkg.LanguageJava,
		analyzerpkg.LanguagePython,
		analyzerpkg.LanguageC,
		analyzerpkg.LanguageCpp,
		analyzerpkg.LanguageRust,
		analyzerpkg.LanguageTypescript:
		return strings.ToLower(strings.TrimSpace(globalLanguage))
	}
	return inferSourceLanguageFromPath(relPath)
}

func inferSourceLanguageFromPath(path string) string {
	base := strings.ToLower(filepath.Base(path))
	ext := strings.ToLower(filepath.Ext(base))
	switch {
	case base == "go.mod" || ext == ".go":
		return analyzerpkg.LanguageGo
	case base == "pom.xml" || base == "build.gradle" || base == "build.gradle.kts" || ext == ".java":
		return analyzerpkg.LanguageJava
	case base == "pyproject.toml" || base == "requirements.txt" || base == "setup.py" || ext == ".py":
		return analyzerpkg.LanguagePython
	case base == "cargo.toml" || ext == ".rs":
		return analyzerpkg.LanguageRust
	case base == "tsconfig.json" || ext == ".ts" || ext == ".tsx":
		return analyzerpkg.LanguageTypescript
	case ext == ".cpp" || ext == ".cc" || ext == ".cxx" || ext == ".hpp" || ext == ".hh" || ext == ".hxx":
		return analyzerpkg.LanguageCpp
	case ext == ".c" || ext == ".h":
		return analyzerpkg.LanguageC
	default:
		return ""
	}
}

func safeSourcePath(sourceDir, filePath string) (string, string, error) {
	clean := filepath.Clean(strings.TrimSpace(filePath))
	if clean == "." || filepath.IsAbs(clean) || clean == ".." || strings.HasPrefix(clean, ".."+string(filepath.Separator)) {
		return "", "", fmt.Errorf("unsafe source file path: %q", filePath)
	}
	return clean, filepath.Join(sourceDir, clean), nil
}

func (w *Worker) writeIRIncrementalForRun(ctx context.Context, job *models.Job, ir *irv1.AnalysisResult) error {
	if w.neo4j == nil {
		return fmt.Errorf("neo4j client is nil")
	}

	var permit *coordination.GraphWritePermit
	var err error
	if w.graphWriteLimiter != nil {
		waitStarted := time.Now()
		permit, err = w.graphWriteLimiter.Acquire(ctx, job.ProjectID)
		if err != nil {
			return fmt.Errorf("failed to acquire graph write permit: %w", err)
		}
		waitSeconds := time.Since(waitStarted).Seconds()
		metrics.GraphWriteWaitDuration.WithLabelValues(w.language).Observe(waitSeconds)
		metrics.GraphWriteSlotsHeld.WithLabelValues(w.language).Inc()
		defer func() {
			releaseCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if err := permit.Release(releaseCtx); err != nil {
				w.logger.Warn("failed to release graph write permit",
					"job_id", job.ID,
					"slot", permit.Slot(),
					"error", err)
			}
			metrics.GraphWriteSlotsHeld.WithLabelValues(w.language).Dec()
		}()
	}

	stats, err := w.writeIRIncrementalForJob(ctx, job, ir, nil)
	if err != nil {
		return fmt.Errorf("failed to write to Neo4j: %w", err)
	}
	if stats != nil {
		w.layoutChangeStats.Store(job.ID, stats)
	}
	return nil
}

func (w *Worker) acquireProjectLockForRun(ctx context.Context, conn *sql.Conn, projectID uuid.UUID) error {
	if w.acquireProjectLockFunc != nil {
		return w.acquireProjectLockFunc(ctx, conn, projectID)
	}
	return w.acquireProjectLock(ctx, conn, projectID)
}

func (w *Worker) releaseProjectLockForRun(ctx context.Context, conn *sql.Conn, projectID uuid.UUID) error {
	if w.releaseProjectLockFunc != nil {
		return w.releaseProjectLockFunc(ctx, conn, projectID)
	}
	return w.releaseProjectLock(ctx, conn, projectID)
}

func (w *Worker) startLockHeartbeatForRun(ctx context.Context, conn *sql.Conn, projectID uuid.UUID) context.CancelFunc {
	if w.startLockHeartbeatFunc != nil {
		return w.startLockHeartbeatFunc(ctx, conn, projectID)
	}
	return w.startLockHeartbeat(ctx, conn, projectID)
}

func (w *Worker) closeProjectConn(conn *sql.Conn) error {
	if w.closeProjectConnFunc != nil {
		return w.closeProjectConnFunc(conn)
	}
	return conn.Close()
}
