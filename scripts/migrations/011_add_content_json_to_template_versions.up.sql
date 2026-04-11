-- 011_add_content_json_to_template_versions.up.sql
-- Add content_json (JSONB) column to template_versions for Tiptap Block Editor JSON storage.
-- template_body (TEXT) is retained for Markdown serialization used in Prompt injection and export.

ALTER TABLE template_versions
  ADD COLUMN IF NOT EXISTS content_json JSONB;

COMMENT ON COLUMN template_versions.content_json IS 'Tiptap ProseMirror JSON document; source of truth for the Block Editor';
