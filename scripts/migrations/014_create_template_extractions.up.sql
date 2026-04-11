-- 014_create_template_extractions.up.sql
-- Create template_extractions table for LLM-based template extraction results.

CREATE TABLE IF NOT EXISTS template_extractions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_template_id UUID NOT NULL REFERENCES templates(id),
    source_version_id UUID NOT NULL REFERENCES template_versions(id),
    source_artifact_id UUID REFERENCES generation_artifacts(id),
    extraction_type VARCHAR(32) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    extracted_content JSONB,
    edited_content JSONB,
    extracted_meta JSONB DEFAULT '{}',
    saved_as_version_id UUID REFERENCES template_versions(id),
    model_provider VARCHAR(64),
    model_name VARCHAR(128),
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_extraction_source ON template_extractions(source_template_id, source_version_id);
CREATE INDEX IF NOT EXISTS idx_extraction_type ON template_extractions(extraction_type);
CREATE INDEX IF NOT EXISTS idx_extraction_status ON template_extractions(status);

COMMENT ON TABLE template_extractions IS 'LLM extraction results — structure, format, reasoning — with edit history';
