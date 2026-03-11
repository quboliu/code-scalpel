-- 007_create_generation_runs.up.sql
-- Create generation runs table

CREATE TABLE IF NOT EXISTS generation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    requested_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mode VARCHAR(32) NOT NULL,
    target_kind VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    template_id UUID NOT NULL REFERENCES templates(id) ON DELETE RESTRICT,
    template_version_id UUID NOT NULL REFERENCES template_versions(id) ON DELETE RESTRICT,
    source_job_id UUID REFERENCES jobs(id) ON DELETE SET NULL,
    source_fingerprint VARCHAR(128) NOT NULL,
    model_provider VARCHAR(64),
    model_name VARCHAR(128),
    output_language VARCHAR(16) NOT NULL DEFAULT 'zh',
    request_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    context_plan JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message TEXT,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generation_runs_project_id ON generation_runs(project_id);
CREATE INDEX IF NOT EXISTS idx_generation_runs_requested_by ON generation_runs(requested_by);
CREATE INDEX IF NOT EXISTS idx_generation_runs_status ON generation_runs(status);
CREATE INDEX IF NOT EXISTS idx_generation_runs_source_job_id ON generation_runs(source_job_id);
CREATE INDEX IF NOT EXISTS idx_generation_runs_created_at ON generation_runs(created_at);

COMMENT ON TABLE generation_runs IS 'Top-level generation requests and their lifecycle';
COMMENT ON COLUMN generation_runs.mode IS 'Generation mode: document, diagram, or bundle';
