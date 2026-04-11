-- 013_extend_codeset_templates.up.sql
-- Extend codeset_templates with binding metadata for code-document association.

ALTER TABLE codeset_templates
  ADD COLUMN IF NOT EXISTS binding_type VARCHAR(32) DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS relevance_score NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_codeset_templates_tags ON codeset_templates USING gin(tags);
