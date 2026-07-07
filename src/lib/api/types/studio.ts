// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: studio
import type { components } from '@/lib/api-types.gen';

export type StudioAssetKind = 'diagram' | 'doc';

export type StudioAssetStatus = 'draft' | 'published';

export type StudioAssetTypeFilter = 'all' | StudioAssetKind;

export type StudioAssetStatusFilter = 'all' | StudioAssetStatus;

// gen 命名为 StudioAssetResponse，字段与手写逐字一致。
export type StudioAsset = components['schemas']['StudioAssetResponse'];

// listStudioAssets 的查询参数为 operation 内联定义，未落地为可复用 schema；字段与手写一致
// 但无 components['schemas'] 对应项，先保留手写版本。
export interface StudioListAssetsParams {
    type?: StudioAssetTypeFilter;
    status?: StudioAssetStatusFilter;
    q?: string;
    // owner-scoped label id; restricts to assets carrying that label.
    label?: string;
    page?: number;
    page_size?: number;
}

// TODO: migrate to gen type when spec aligns —— spec 尚无 StudioLabel 对应 schema，先保留手写版本。
export interface StudioLabel {
    id: string;
    name: string;
    color?: string;
    count: number;
    created_at: string;
    updated_at: string;
}

// gen 命名为 StudioListAssetsResponse，字段与手写逐字一致。
export type StudioListAssetsResponse = components['schemas']['StudioListAssetsResponse'];
