-- 011_add_content_json_to_template_versions.down.sql
-- Rollback: remove content_json column from template_versions.

ALTER TABLE template_versions
  DROP COLUMN IF EXISTS content_json;
