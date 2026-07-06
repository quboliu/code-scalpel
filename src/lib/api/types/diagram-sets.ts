// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: diagram-sets
import type { AssetVisibility } from './shared';

export interface DiagramSetPublishState {
    id: string;
    latest_version_no?: number;
    visibility?: AssetVisibility;
    published_version_id?: string | null;
    has_unpublished_changes: boolean;
}

// templates → diagram-sets fusion M4 (task 202605182307)
export interface DiagramSetDetail {
    id: string;
    owner_id: string;
    name: string;
    engine: string;
    source: string;
    description?: string;
    thumbnail?: string;
    author?: string;
    source_kind: 'builtin' | 'user' | 'ai_generated';
    tags: { namespace: 'auto' | 'user'; tag: string; weight: number; locked: boolean }[];
    summary?: string;
    slug?: string;
    status?: string;
    visibility: AssetVisibility;
    latest_version_no?: number;
    published_version_id?: string | null;
    has_unpublished_changes?: boolean;
    forked_from_id?: string | null;
    forked_from_version_id?: string | null;
    // owner & non-builtin → may save/edit. Set by GET /diagrams/:id; the public
    // read-only detail page hides write affordances when false.
    can_edit?: boolean;
    created_at: string;
    updated_at: string;
}

export interface DiagramSetVersion {
    id: string;
    diagram_set_id: string;
    version_no: number;
    title?: string;
    system_prompt: string;
    instruction_prompt: string;
    content_schema: unknown;
    template_body: string;
    content_json?: unknown;
    theme_config: unknown;
    validation_rules: unknown;
    is_default: boolean;
    created_by?: string;
    created_at: string;
}

export interface DiagramSetBinding {
    id: string;
    project_id: string;
    diagram_set_id: string;
    version_id?: string;
    created_at: string;
    diagram_set?: {
        id: string;
        name: string;
        engine: string;
        source_kind: 'builtin' | 'user' | 'ai_generated';
    };
}
