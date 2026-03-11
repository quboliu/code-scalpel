-- 009_create_generation_artifacts.up.sql
-- Create generation artifacts table

CREATE TABLE IF NOT EXISTS generation_artifacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    generation_run_id UUID NOT NULL REFERENCES generation_runs(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    artifact_type VARCHAR(32) NOT NULL,
    engine VARCHAR(32) NOT NULL,
    title VARCHAR(255) NOT NULL,
    summary TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'draft',
    object_key TEXT,
    inline_content TEXT,
    rendered_meta JSONB NOT NULL DEFAULT '{}'::jsonb,
    preview_text TEXT,
    version_no INTEGER NOT NULL DEFAULT 1,
    parent_artifact_id UUID REFERENCES generation_artifacts(id) ON DELETE SET NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generation_artifacts_run_id ON generation_artifacts(generation_run_id);
CREATE INDEX IF NOT EXISTS idx_generation_artifacts_project_id ON generation_artifacts(project_id);
CREATE INDEX IF NOT EXISTS idx_generation_artifacts_engine ON generation_artifacts(engine);
CREATE INDEX IF NOT EXISTS idx_generation_artifacts_parent_id ON generation_artifacts(parent_artifact_id);

COMMENT ON TABLE generation_artifacts IS 'Generated output artifacts and their revisions';
