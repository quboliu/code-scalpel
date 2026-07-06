import type { MarketAsset, MarketAssetKind, MarketAssetTypeFilter } from '@/lib/api'
import { getContributions } from '@/platform/modules/extensions'
import type { MarketAssetTone, MarketAssetTypeContribution } from '@/platform/modules/types'
import type { AssetCardTag } from '@/components/hf/AssetCard'

export const PAGE_SIZE = 24

export const MARKET_ASSET_TYPES = getContributions('market.assetType')

export const TYPE_OPTIONS: Array<{ value: MarketAssetTypeFilter; labelKey: string }> = [
    { value: 'all', labelKey: 'market.assets.type.all' },
    ...MARKET_ASSET_TYPES.map((assetType) => ({
        value: assetType.assetType,
        labelKey: assetType.labelKey,
    })),
]

export const VALID_TYPE_FILTERS: MarketAssetTypeFilter[] = [
    'all',
    ...MARKET_ASSET_TYPES.map((assetType) => assetType.assetType),
]

export const marketToneClasses: Record<MarketAssetTone, string> = {
    emerald: 'border-emerald-100 bg-emerald-50 text-emerald-700',
    sky: 'border-sky-100 bg-sky-50 text-sky-700',
    violet: 'border-violet-100 bg-violet-50 text-violet-700',
    indigo: 'border-indigo-100 bg-indigo-50 text-indigo-700',
    fuchsia: 'border-fuchsia-100 bg-fuchsia-50 text-fuchsia-700',
}

export function uniqueOptions(values: string[]): string[] {
    return Array.from(new Set(values.filter(Boolean)))
}

export function marketAssetTypeContribution(kind: MarketAssetTypeFilter): MarketAssetTypeContribution | undefined {
    if (kind === 'all') return undefined
    return MARKET_ASSET_TYPES.find((assetType) => assetType.assetType === kind)
}

export function marketKindContribution(kind: MarketAssetKind): MarketAssetTypeContribution | undefined {
    return MARKET_ASSET_TYPES.find((assetType) => assetType.assetType === kind)
}

export function marketKindIconClass(kind: MarketAssetKind) {
    const contribution = marketKindContribution(kind)
    if (contribution) return marketToneClasses[contribution.tone]
    return 'border-fuchsia-100 bg-fuchsia-50 text-fuchsia-700'
}

export function assetTags(asset: MarketAsset): AssetCardTag[] {
    const tags: AssetCardTag[] = []
    if (asset.engine) tags.push({ key: 'engine', label: asset.engine, variant: 'engine', value: asset.engine })
    if (asset.language) tags.push({ key: 'language', label: asset.language, variant: 'language', value: asset.language })
    if (asset.category) tags.push({ key: 'category', label: asset.category, variant: 'category', value: asset.category })
    if (asset.namespace) tags.push({ key: 'namespace', label: asset.namespace, variant: 'neutral' })
    for (const tag of (asset.tags ?? []).slice(0, 3)) {
        tags.push({ key: `tag:${tag}`, label: tag, variant: 'category', value: tag })
    }
    return tags
}
