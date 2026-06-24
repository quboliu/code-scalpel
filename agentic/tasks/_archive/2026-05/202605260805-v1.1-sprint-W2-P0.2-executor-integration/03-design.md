# 03-方案设计：executeJob 接入 incremental + 双 codex 模型 A/B

> task-id：202605260805-v1.1-sprint-W2-P0.2-executor-integration

---

## 1. 双 codex 模型策略（与 W1 一致）

| Track | Worktree | Codex 模型 |
|---|---|---|
| A (Spark) | `feat/v1.1-sprint.W2.P0.2-executor.spark` | `gpt-5.3-codex-spark` |
| B (GPT-5.5 High) | `feat/v1.1-sprint.W2.P0.2-executor.gpt55h` | 默认 |

跑同一 prompt + 同一文件清单。Claude 选优合 main。

W1 经验：两次都选 GPT-5.5 High（更工整）；W2 继续双跑验证。

## 2. AnalyzeWithFingerprint 主流程（按 ADR-0005 §4.3 + §5.3）

新增 `pkg/worker/incremental_executor.go`：

```go
func (w *Worker) AnalyzeWithFingerprint(ctx context.Context, job *models.Job) (rerr error) {
    // 1. pin Postgres conn
    conn, err := w.sqlDB.Conn(ctx)
    if err != nil { return fmt.Errorf("pin postgres conn: %w", err) }
    defer conn.Close()

    // 2. acquire advisory lock + heartbeat
    if err := w.acquireProjectLock(ctx, conn, job.ProjectID); err != nil {
        return err
    }
    hbCancel := w.startLockHeartbeat(ctx, conn, job.ProjectID)
    defer hbCancel()
    defer func() {
        if uerr := w.releaseProjectLock(context.Background(), conn, job.ProjectID); uerr != nil {
            w.logger.Error("release lock failed", "err", uerr, "project_id", job.ProjectID)
            if rerr == nil { rerr = uerr }
        }
    }()

    // 3. 起 AnalysisRun (pending/pending)
    run := &models.AnalysisRun{
        ID: uuid.New(),
        ProjectID: job.ProjectID,
        JobID: job.ID,
        SourceVersion: job.SourceVersion,
        UpdateDecision: models.AnalysisRunUpdateDecisionPending,
        GraphWriteStatus: models.AnalysisRunGraphWriteStatusPending,
        StartedAt: time.Now(),
    }
    if err := w.db.WithContext(ctx).Create(run).Error; err != nil {
        return fmt.Errorf("create analysis_run: %w", err)
    }
    // 失败兜底标 failed
    defer func() {
        if rerr != nil {
            // 标 (decision, failed)
            updates := map[string]any{
                "graph_write_status": models.AnalysisRunGraphWriteStatusFailed,
                "error_message":     rerr.Error(),
                "updated_at":        time.Now(),
            }
            w.db.WithContext(context.Background()).Model(run).Updates(updates)
        }
    }()

    // 4. download + analyze
    workspace, err := w.downloadAndExtract(ctx, job)
    if err != nil { return err }
    defer w.cleanupWorkspace(workspace)

    ir, err := w.runAnalyzer(ctx, workspace, job)
    if err != nil { return err }

    // 5. compute fingerprints
    newFps, err := w.computeFingerprintsForIR(ctx, workspace, ir)
    if err != nil { return err }

    // 6. LOAD existing + decide
    return w.db.Transaction(func(tx *gorm.DB) error {
        existing, err := loadExistingFingerprints(ctx, tx, job.ProjectID)
        if err != nil { return err }

        decision := decideUpdate(existing, newFps)

        switch decision {
        case UpdateDecisionSkip:
            // 7a. SKIP: bump last_seen_at + mark (skip, completed)
            if err := bumpLastSeenAt(ctx, tx, job.ProjectID, time.Now()); err != nil {
                return err
            }
            run.UpdateDecision = models.AnalysisRunUpdateDecisionSkip
            run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusCompleted
            completedAt := time.Now()
            run.CompletedAt = &completedAt
            run.FingerprintsSavedAt = &completedAt

        case UpdateDecisionFull:
            // 7b. FULL: 写 Neo4j + save fingerprints + mark (full, completed)
            run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusInProgress
            tx.Save(run)

            if err := w.neo4jClient.WriteIRIncremental(ctx, job.ProjectID, ir); err != nil {
                run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusFailed
                run.ErrorMessage = err.Error()
                tx.Save(run)
                return err
            }

            if err := w.saveFingerprintsLoadPatch(ctx, tx, run, job.ProjectID, existing, newFps); err != nil {
                return err
            }
            run.UpdateDecision = models.AnalysisRunUpdateDecisionFull
            run.GraphWriteStatus = models.AnalysisRunGraphWriteStatusCompleted
            completedAt := time.Now()
            run.CompletedAt = &completedAt
            run.FingerprintsSavedAt = &completedAt
        }

        if err := tx.Save(run).Error; err != nil { return err }

        // 8. CAS 更新 projects.latest_successful_run_id（按 §6.2）
        return updateLatestSuccessfulRunCAS(ctx, tx, job.ProjectID, run.ID, *run.CompletedAt)
    })
}
```

## 3. executeJob 接入（最小改动）

`pkg/worker/worker.go executeJob` 开头加：
```go
func (w *Worker) executeJob(ctx context.Context, job *models.Job) error {
    if w.cfg.IncrementalEnabled {
        return w.AnalyzeWithFingerprint(ctx, job)
    }
    // 旧路径不动 ...
}
```

## 4. CAS 更新 projects

`pkg/worker/incremental_executor.go updateLatestSuccessfulRunCAS`：
```go
func updateLatestSuccessfulRunCAS(ctx context.Context, tx *gorm.DB, projectID, runID uuid.UUID, completedAt time.Time) error {
    result := tx.WithContext(ctx).Exec(`
        UPDATE projects
        SET    latest_successful_run_id       = ?,
               latest_successful_completed_at = ?,
               updated_at                     = NOW()
        WHERE  id = ?
          AND  (
               latest_successful_completed_at IS NULL
               OR latest_successful_completed_at < ?
          )
    `, runID, completedAt, projectID, completedAt)
    return result.Error
}
```

## 5. 单测要求

`pkg/worker/incremental_executor_test.go`：
- feature flag 关 → executeJob 走旧路径（sqlmock 不调用 AnalysisRun.Create）
- feature flag 开 + decideUpdate Skip → 仅 bump last_seen_at，不调 WriteIRIncremental
- feature flag 开 + decideUpdate Full → 调 WriteIRIncremental + save fingerprints
- WriteIRIncremental 失败 → AnalysisRun 标 (full, failed) + return error
- CAS 防覆盖：模拟 newer run already exists → UPDATE 0 rows + 不报错（CAS 语义）
- defer LIFO 顺序：close → release → hbCancel（用 mock conn 验调用顺序）

## 6. 选优合并标准

按 W1 同样的标准：覆盖完整性 / 测试质量 / 代码风格 / 不破坏。倾向更细致的版本。

## 7. 风险

| 风险 | 缓解 |
|---|---|
| feature flag 关时不小心走了新路径 | test 必须覆盖此回归 |
| Neo4j 写入失败时 AnalysisRun 状态机错 | 测试覆盖；defer 兜底 |
| 双模型实现差异大 | Claude 选优；不行 Claude 主写 |
