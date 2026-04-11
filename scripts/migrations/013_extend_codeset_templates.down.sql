-- 013_extend_codeset_templates.down.sql
-- Rollback: remove extended fields from codeset_templates.

DROP INDEX IF EXISTS idx_codeset_templates_tags;

ALTER TABLE codeset_templates
  DROP COLUMN IF EXISTS binding_type,
  DROP COLUMN IF EXISTS description,
  DROP COLUMN IF EXISTS tags,
  DROP COLUMN IF EXISTS relevance_score,
  DROP COLUMN IF EXISTS updated_at;
