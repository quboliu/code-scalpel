-- 012_create_document_links.up.sql
-- Create document_links table for bidirectional linking between documents/templates.

CREATE TABLE IF NOT EXISTS document_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_template_id UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
    source_version_id UUID NOT NULL REFERENCES template_versions(id) ON DELETE CASCADE,
    target_template_id UUID NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
    anchor_text VARCHAR(255),
    context_snippet TEXT,
    block_index INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(source_template_id, source_version_id, target_template_id, block_index)
);

CREATE INDEX IF NOT EXISTS idx_doclink_source ON document_links(source_template_id);
CREATE INDEX IF NOT EXISTS idx_doclink_target ON document_links(target_template_id);
CREATE INDEX IF NOT EXISTS idx_doclink_source_version ON document_links(source_version_id);

COMMENT ON TABLE document_links IS 'Bidirectional links between documents — tracks [[doc-link]] references';
