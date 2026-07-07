// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: market

// ── Market (community browser) types ─────────────────────────────────────────
export type MarketAssetKind = 'codeset' | 'diagram' | 'doc' | 'skill' | 'diagram_paradigm'

export type MarketAssetTypeFilter = 'all' | MarketAssetKind

export type MarketAssetSort = 'updated_at' | 'created_at' | 'name'

// TODO: migrate to gen type when spec aligns —— gen 的 MarketAssetResponse 缺失
// published_version_id / forked_from_id / forked_from_version_id 三个字段（spec 尚未补齐），
// 手写版本先保留（当前调用点未消费这三个字段，但避免静默丢字段，遵循零功能损失原则）。
export interface MarketAsset {
    kind: MarketAssetKind
    id: string
    title: string
    engine?: string
    owner_id: string
    // 富预览字段（task 202606022000）：服务端在列表项内联，前端 Quick-look + 类型卡直接消费。
    description?: string
    summary?: string
    thumbnail?: string
    source?: string
    source_kind?: string
    tags?: string[]
    visibility?: string
    published_version_id?: string | null
    forked_from_id?: string | null
    forked_from_version_id?: string | null
    icon?: string
    color?: string
    category?: string
    namespace?: string
    language?: string
    updated_at: string
    created_at: string
}

export interface MarketListAssetsParams {
    type?: MarketAssetTypeFilter
    q?: string
    engine?: string
    tag?: string
    sort?: MarketAssetSort
    page?: number
    page_size?: number
}

export interface MarketListAssetsResponse {
    items: MarketAsset[]
    total: number
    page: number
    page_size: number
}
