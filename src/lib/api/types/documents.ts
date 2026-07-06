// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: documents
import type { AssetVisibility } from './shared';
import type { BoundParadigmSummary, ParadigmDoc } from './doc-creation';

export interface DocumentItem {
    id: string;
    collection_id: string;
    owner_id: string;
    visibility: AssetVisibility;
    parent_id?: string | null;
    title: string;
    icon?: string;
    content: unknown; // Plate JSON
    markdown?: string;
    framework?: string;
    attachments?: Record<string, unknown>;
    tags: string[];
    sort_order: number;
    word_count: number;
    is_archived: boolean;
    bound_template_version_id?: string | null;
    // Task 202605240500-doc-collections-pr2：置顶 doc 排在列表前
    is_pinned?: boolean;
    published_revision_id?: string | null;
    has_unpublished_changes?: boolean;
    forked_from_id?: string | null;
    forked_from_version_id?: string | null;
    // 溯源：若本文档由 codeset space 文件懒接入而来，记录来源 SpaceItem ID（列表去重用）。
    source_space_item_id?: string | null;
    created_by: string;
    created_at: string;
    updated_at: string;
}

export interface DocumentPreviewImage {
    index: number;
    url: string;
    alt?: string;
    title?: string;
    caption?: string;
    description?: string;
    description_source: 'caption' | 'alt' | 'nearby_text' | 'filename' | 'empty' | string;
}

export interface DocumentPreviewMetadata {
    summary: string;
    summary_source: 'llm' | 'attachment' | 'heuristic' | 'empty' | string;
    images: DocumentPreviewImage[];
}

export interface DocumentExtractionWorkflow {
    slug: string;            // structure | format | reasoning
    name: string;
    description: string;
    icon: string;
    output_shape: string[];
    system_prompt: string;
    bound_to: string;        // "document"
    llm_provider: string;
    llm_model: string;
}

export interface DocumentParadigmBinding {
    bound: boolean;
    bound_template_version_id?: string;
    template?: BoundParadigmSummary;
    version_no?: number;
    paradigm?: ParadigmDoc;
    schema_version?: number;
    is_outdated: boolean;
    latest_version_id?: string;
    latest_version_no?: number;
}

export interface DocumentPublishState {
    id: string;
    visibility?: AssetVisibility;
    published_revision_id?: string | null;
    has_unpublished_changes: boolean;
}
