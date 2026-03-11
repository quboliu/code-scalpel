-- 008_create_generation_context_items.up.sql
-- Create generation context items table

CREATE TABLE IF NOT EXISTS generation_context_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    generation_run_id UUID NOT NULL REFERENCES generation_runs(id) ON DELETE CASCADE,
    source_type VARCHAR(32) NOT NULL,
    source_key TEXT NOT NULL,
    title TEXT,
    score NUMERIC(10,4),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    order_no INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_generation_context_items_run_id ON generation_context_items(generation_run_id);
CREATE INDEX IF NOT EXISTS idx_generation_context_items_source_type ON generation_context_items(source_type);

COMMENT ON TABLE generation_context_items IS 'Evidence items selected for a generation run';
