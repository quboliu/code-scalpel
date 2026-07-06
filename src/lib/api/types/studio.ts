// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: studio

export type StudioAssetKind = 'diagram' | 'doc';

export type StudioAssetStatus = 'draft' | 'published';

export type StudioAssetTypeFilter = 'all' | StudioAssetKind;

export type StudioAssetStatusFilter = 'all' | StudioAssetStatus;

export interface StudioAsset {
    kind: StudioAssetKind;
    id: string;
    title: string;
    engine?: string;
    status: StudioAssetStatus;
    has_unpublished_changes: boolean;
    label_ids: string[];
    updated_at: string;
    created_at: string;
}

export interface StudioListAssetsParams {
    type?: StudioAssetTypeFilter;
    status?: StudioAssetStatusFilter;
    q?: string;
    // owner-scoped label id; restricts to assets carrying that label.
    label?: string;
    page?: number;
    page_size?: number;
}

export interface StudioLabel {
    id: string;
    name: string;
    color?: string;
    count: number;
    created_at: string;
    updated_at: string;
}

export interface StudioListAssetsResponse {
    items: StudioAsset[];
    total: number;
    page: number;
    page_size: number;
}
