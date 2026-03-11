-- 010_create_generation_feedback.up.sql
-- Create generation feedback table

CREATE TABLE IF NOT EXISTS generation_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    generation_run_id UUID NOT NULL REFERENCES generation_runs(id) ON DELETE CASCADE,
    artifact_id UUID NOT NULL REFERENCES generation_artifacts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating INTEGER CHECK (rating BETWEEN 1 AND 5),
    feedback_type VARCHAR(32) NOT NULL,
    comment TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generation_feedback_run_id ON generation_feedback(generation_run_id);
CREATE INDEX IF NOT EXISTS idx_generation_feedback_artifact_id ON generation_feedback(artifact_id);

COMMENT ON TABLE generation_feedback IS 'User feedback for generated outputs';
