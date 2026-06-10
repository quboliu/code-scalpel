-- task 202606100327-cody-routine-scheduler（ADR 0017）：定时例程 + 运行
-- AutoMigrate 亦覆盖本结构；此 SQL 为显式建表 + 索引，供非 AutoMigrate 部署路径。

CREATE TABLE IF NOT EXISTS routines (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID NOT NULL,
    name                 VARCHAR(255) NOT NULL,
    description          TEXT,
    origin               VARCHAR(16) NOT NULL,
    visibility           VARCHAR(16) NOT NULL DEFAULT 'private',
    forked_from          UUID,
    kind                 VARCHAR(16) NOT NULL,
    prompt               TEXT,
    skills               TEXT,
    handler_key          VARCHAR(64),
    params               TEXT,
    enabled_toolsets     TEXT,
    side_effect_level    VARCHAR(8) NOT NULL DEFAULT 'A',
    project_id           UUID,
    schedule_kind        VARCHAR(8) NOT NULL,
    schedule_expr        VARCHAR(100) NOT NULL,
    timezone             VARCHAR(64) NOT NULL DEFAULT 'UTC',
    repeat_times         INTEGER,
    repeat_done          INTEGER NOT NULL DEFAULT 0,
    state                VARCHAR(16) NOT NULL DEFAULT 'enabled',
    next_run_at          TIMESTAMPTZ,
    last_run_at          TIMESTAMPTZ,
    consecutive_failures INTEGER NOT NULL DEFAULT 0,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_routines_user_id ON routines (user_id);
CREATE INDEX IF NOT EXISTS idx_routines_origin ON routines (origin);
CREATE INDEX IF NOT EXISTS idx_routines_state ON routines (state);
CREATE INDEX IF NOT EXISTS idx_routines_forked_from ON routines (forked_from);
CREATE INDEX IF NOT EXISTS idx_routines_project_id ON routines (project_id);
-- 调度扫描热路径：state='enabled' AND next_run_at <= now()
CREATE INDEX IF NOT EXISTS idx_routines_due ON routines (state, next_run_at);

CREATE TABLE IF NOT EXISTS routine_runs (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    routine_id     UUID NOT NULL,
    user_id        UUID NOT NULL,
    trigger        VARCHAR(16) NOT NULL,
    status         VARCHAR(16) NOT NULL,
    session_id     UUID,
    job_id         UUID,
    started_at     TIMESTAMPTZ,
    completed_at   TIMESTAMPTZ,
    duration_ms    INTEGER NOT NULL DEFAULT 0,
    error_message  TEXT,
    output_summary TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_routine_runs_routine_id ON routine_runs (routine_id);
CREATE INDEX IF NOT EXISTS idx_routine_runs_user_id ON routine_runs (user_id);
CREATE INDEX IF NOT EXISTS idx_routine_runs_status ON routine_runs (status);
CREATE INDEX IF NOT EXISTS idx_routine_runs_session_id ON routine_runs (session_id);
CREATE INDEX IF NOT EXISTS idx_routine_runs_job_id ON routine_runs (job_id);
