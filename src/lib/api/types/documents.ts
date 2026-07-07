// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: documents
import type { components } from '@/lib/api-types.gen';
import type { AssetVisibility } from './shared';
import type { BoundParadigmSummary, ParadigmDoc } from './doc-creation';

// TODO(codegen): 对应 gen DocCollectionDocumentResponse；gen 缺少 bound_template_version_id/
// forked_from_id/forked_from_version_id 字段（手写侧多出），且 visibility 为 string
// （非窄化字面量），保留手写。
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

export type DocumentPreviewImage = components['schemas']['DocCollectionPreviewImage'];

export type DocumentPreviewMetadata = components['schemas']['DocCollectionPreviewResponse'];

export type DocumentExtractionWorkflow = components['schemas']['DocCollectionExtractionWorkflowInfo'];

// TODO(codegen): 对应 gen DocCollectionTemplateBindingResponse；gen 的 template/paradigm 字段
// 分别丢失了 BoundParadigmSummary/ParadigmDoc 的具体形状（paradigm 退化为不透明 object），保留手写。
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

// TODO(codegen): 未找到对应 gen schema（发布态子集未拆出独立 schema），保留手写。
export interface DocumentPublishState {
    id: string;
    visibility?: AssetVisibility;
    published_revision_id?: string | null;
    has_unpublished_changes: boolean;
}
