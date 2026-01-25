-- 003_create_jobs.up.sql
-- Create jobs table for analysis task queue

CREATE TABLE IF NOT EXISTS jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    language VARCHAR(20) NOT NULL,
    commit_hash VARCHAR(64),
    analyzer_version VARCHAR(32),
    progress INTEGER DEFAULT 0,
    error_message TEXT,
    attempts INTEGER DEFAULT 0,
    locked_at TIMESTAMP WITH TIME ZONE,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_jobs_project_id ON jobs(project_id);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_locked_at ON jobs(locked_at);
CREATE INDEX IF NOT EXISTS idx_jobs_pending_queue ON jobs(status, created_at) WHERE status = 'pending';

COMMENT ON TABLE jobs IS 'Analysis job queue';
COMMENT ON COLUMN jobs.status IS 'Job status: pending, processing, success, failed, timeout';
COMMENT ON COLUMN jobs.locked_at IS 'Timestamp when job was locked by a worker (for SKIP LOCKED pattern)';
COMMENT ON COLUMN jobs.attempts IS 'Number of processing attempts';
