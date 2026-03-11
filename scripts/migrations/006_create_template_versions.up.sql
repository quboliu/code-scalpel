-- 006_create_template_versions.up.sql
-- Create template versions table

CREATE TABLE IF NOT EXISTS template_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    template_id UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
    version_no INTEGER NOT NULL,
    title VARCHAR(255),
    system_prompt TEXT NOT NULL DEFAULT '',
    instruction_prompt TEXT NOT NULL DEFAULT '',
    content_schema JSONB NOT NULL DEFAULT '{}'::jsonb,
    template_body TEXT NOT NULL,
    theme_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    validation_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(template_id, version_no)
);

CREATE INDEX IF NOT EXISTS idx_template_versions_template_id ON template_versions(template_id);
CREATE INDEX IF NOT EXISTS idx_template_versions_default ON template_versions(template_id, is_default);

COMMENT ON TABLE template_versions IS 'Immutable template revisions for prompts, schema, body, and theme';
