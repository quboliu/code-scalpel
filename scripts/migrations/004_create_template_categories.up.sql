-- 004_create_template_categories.up.sql
-- Create template categories table

CREATE TABLE IF NOT EXISTS template_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind VARCHAR(32) NOT NULL,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    parent_id UUID REFERENCES template_categories(id) ON DELETE SET NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_template_categories_kind ON template_categories(kind);
CREATE INDEX IF NOT EXISTS idx_template_categories_parent_id ON template_categories(parent_id);

COMMENT ON TABLE template_categories IS 'Categories for document and diagram generation templates';
COMMENT ON COLUMN template_categories.kind IS 'Category kind: document or diagram';
