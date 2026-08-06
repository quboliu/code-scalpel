-- v1.1 P0.2 Worker 增量基线 migration
--
-- 关联 ADR：docs/adr/0005-incremental-analysis.md
-- 适用 schema_version：1
--
-- 本 migration 引入：
--   1. project_file_fingerprints —— 文件级 content_hash 基线
--   2. analysis_runs              —— 跨库（Postgres + Neo4j）状态机
--   3. projects 表加 2 列         —— CAS 防覆盖
--
-- 部署纪律：
--   - 必须先于 v1.1 worker 代码 deploy（worker 启动期会校验表存在）
--   - DROP 语句仅供回滚使用（见文件末尾），生产 deploy 不执行
--   - schema_version 字段升级时（如未来加 public_api_hash），强制走 full
--     重建基线（Worker 在 GORM hook 中拦截 schema_version 不匹配的行）

-- ============================================================================
-- 1. analysis_runs —— Worker 一次分析的状态机记录
-- ============================================================================

CREATE TABLE IF NOT EXISTS analysis_runs (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id            UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    job_id                UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    source_version        VARCHAR(128) NOT NULL,
    update_decision       VARCHAR(16) NOT NULL DEFAULT 'pending',
    graph_write_status    VARCHAR(16) NOT NULL DEFAULT 'pending',
    fidelity_tier         VARCHAR(32) NOT NULL DEFAULT 'unknown',
    analyzer_key          VARCHAR(96),
    analysis_stage        VARCHAR(64) NOT NULL DEFAULT 'pending',
    failure_class         VARCHAR(64),
    failure_stage         VARCHAR(64),
    capability_manifest   JSONB NOT NULL DEFAULT '{}'::jsonb,
    diagnostics_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
    started_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at          TIMESTAMPTZ,
    fingerprints_saved_at TIMESTAMPTZ,
    error_message         TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- 关键约束 #1：一个 job 最多一个 run（防 codex r2 B3 "两个状态源"问题）
    CONSTRAINT uq_analysis_runs_job_id UNIQUE (job_id),

    -- 决策枚举校验
    CONSTRAINT chk_update_decision CHECK (
        update_decision IN ('pending', 'skip', 'full')
    ),

    -- 写入状态枚举校验
    CONSTRAINT chk_graph_write_status CHECK (
        graph_write_status IN ('pending', 'in_progress', 'completed', 'failed')
    ),

    -- Fidelity tier is deliberately coarse-grained: UI/API can distinguish
    -- structural results from semantic/deep results without knowing analyzer internals.
    CONSTRAINT chk_fidelity_tier CHECK (
        fidelity_tier IN ('unknown', 'structural', 'semantic', 'compiled')
    ),

    -- 关键纪律：fingerprints 必须先于 completion 保存（避坑 UA #153）
    -- DB 层 CHECK 物理保证，应用层别动顺序
    CONSTRAINT chk_fingerprints_before_completion CHECK (
        completed_at IS NULL
        OR fingerprints_saved_at IS NULL
        OR fingerprints_saved_at <= completed_at
    )
);

CREATE INDEX IF NOT EXISTS idx_analysis_runs_project_id ON analysis_runs(project_id);
CREATE INDEX IF NOT EXISTS idx_analysis_runs_job_id     ON analysis_runs(job_id);
CREATE INDEX IF NOT EXISTS idx_analysis_runs_status     ON analysis_runs(graph_write_status);
CREATE INDEX IF NOT EXISTS idx_analysis_runs_fidelity   ON analysis_runs(fidelity_tier);
CREATE INDEX IF NOT EXISTS idx_analysis_runs_stage      ON analysis_runs(analysis_stage);
CREATE INDEX IF NOT EXISTS idx_analysis_runs_failure_class ON analysis_runs(failure_class);

-- ============================================================================
-- 2. project_file_fingerprints —— 文件级 content_hash 基线
-- ============================================================================

CREATE TABLE IF NOT EXISTS project_file_fingerprints (
    id                BIGSERIAL PRIMARY KEY,
    project_id        UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    file_path         TEXT NOT NULL,
    language          VARCHAR(20) NOT NULL,
    content_hash      CHAR(64) NOT NULL,                   -- SHA-256(raw_bytes), hex
    last_analyzed_at  TIMESTAMPTZ NOT NULL,
    last_analyzed_run UUID NOT NULL REFERENCES analysis_runs(id) ON DELETE RESTRICT,
    last_seen_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),  -- 与 last_analyzed_at 解耦：SKIP 时只 bump
    schema_version    INT NOT NULL DEFAULT 1,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- 唯一约束：(project_id, file_path) 是 PATCH 的锚点
    CONSTRAINT uq_fingerprint_project_file UNIQUE (project_id, file_path)
);

CREATE INDEX IF NOT EXISTS idx_fingerprints_project ON project_file_fingerprints(project_id);
CREATE INDEX IF NOT EXISTS idx_fingerprints_run     ON project_file_fingerprints(last_analyzed_run);
-- v1.1.1 复合索引：支持 ADR-0005 §5.2 用 last_seen_at < run.StartedAt 删除失效指纹
-- 避免大仓 NOT IN (?) 触发 Postgres 65535 参数槽位上限（agy r3 review C1+C2 blocker 2）
CREATE INDEX IF NOT EXISTS idx_fingerprints_project_last_seen
    ON project_file_fingerprints(project_id, last_seen_at);

-- ============================================================================
-- 3. projects 表加 2 列 + CAS index —— 防止旧 run 覆盖新 run 的 latest_successful
-- ============================================================================

ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS latest_successful_run_id       UUID REFERENCES analysis_runs(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS latest_successful_completed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_projects_latest_successful_run ON projects(latest_successful_run_id);

-- ============================================================================
-- CAS update 范式（应用层使用，不在 migration 中执行）
-- ============================================================================
--
-- 写入 latest_successful_run_id 时必须 CAS，不允许直接 UPDATE 覆盖：
--
--   UPDATE projects
--   SET    latest_successful_run_id       = $new_run_id,
--          latest_successful_completed_at = $new_completed_at,
--          updated_at                     = NOW()
--   WHERE  id = $project_id
--     AND  (
--          latest_successful_completed_at IS NULL
--          OR latest_successful_completed_at < $new_completed_at
--     );
--
-- RowsAffected == 0 不是错误，是 CAS 失败（已有更新的 run 抢先）。

-- ============================================================================
-- 回滚（仅供应急回滚使用，生产 deploy 不执行）
-- ============================================================================
-- ALTER TABLE projects
--     DROP COLUMN IF EXISTS latest_successful_run_id,
--     DROP COLUMN IF EXISTS latest_successful_completed_at;
--
-- DROP TABLE IF EXISTS project_file_fingerprints;
-- DROP TABLE IF EXISTS analysis_runs;
