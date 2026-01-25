-- 002_create_projects.up.sql
-- Create projects table for code analysis projects

CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    visibility VARCHAR(20) NOT NULL DEFAULT 'private',
    source_type VARCHAR(20) NOT NULL,
    source_url TEXT,
    language VARCHAR(20),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_projects_owner_id ON projects(owner_id);
CREATE INDEX IF NOT EXISTS idx_projects_visibility ON projects(visibility);
CREATE INDEX IF NOT EXISTS idx_projects_deleted_at ON projects(deleted_at);

COMMENT ON TABLE projects IS 'Code analysis projects';
COMMENT ON COLUMN projects.visibility IS 'Project visibility: public or private';
COMMENT ON COLUMN projects.source_type IS 'Source type: git_url or zip_upload';
