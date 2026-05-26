CREATE TABLE IF NOT EXISTS benchmark_runs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool         VARCHAR(32) NOT NULL,
    scenario     VARCHAR(64) NOT NULL,
    git_sha      VARCHAR(40) NOT NULL,
    tags         JSONB DEFAULT '{}'::jsonb,
    metrics      JSONB NOT NULL,
    started_at   TIMESTAMPTZ NOT NULL,
    ended_at     TIMESTAMPTZ NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_benchmark_runs_tool_scenario ON benchmark_runs(tool, scenario, started_at DESC);
CREATE INDEX idx_benchmark_runs_baseline ON benchmark_runs((tags->>'baseline')) WHERE tags->>'baseline' = 'true';
