// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: diagram-sets
import type { components } from '@/lib/api-types.gen';
import type { AssetVisibility } from './shared';

// TODO(codegen): 未找到对应 gen schema（DiagramSetResponse 未拆出发布态子集），保留手写。
export interface DiagramSetPublishState {
    id: string;
    latest_version_no?: number;
    visibility?: AssetVisibility;
    published_version_id?: string | null;
    has_unpublished_changes: boolean;
}

// templates → diagram-sets fusion M4 (task 202605182307)
// TODO(codegen): 对应 gen DiagramSetResponse；gen 缺少 owner_id/summary/slug/status/
// forked_from_version_id 字段（手写侧多出），保留手写。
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

export type DiagramSetVersion = components['schemas']['DiagramSetVersionResponse'];

// TODO(codegen): 对应 gen DiagramSetBinding；gen 内嵌 DiagramSetBindingSummary.source_kind 为
// string（非窄化字面量），保留手写窄化版本。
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
