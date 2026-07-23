import type { MarketAsset, MarketAssetKind, StudioAsset, StudioAssetKind } from '@/lib/api'
import type { ModuleId } from './types'

export type ModuleRuntimeRouter = {
    push: (href: string) => void
}

export type ModuleRuntimeContext = {
    router: ModuleRuntimeRouter
    pathname?: string
    activeAsset?: StudioAssetIdentity | null
}

export type StudioAssetIdentity = {
    kind: StudioAssetKind
    id: string
}

export type StudioAssetTagContribution = {
    key: string
    label: string
    variant?: 'engine' | 'language' | 'category' | 'neutral'
    value?: string
    className?: string
    style?: Record<string, string | number>
}

export type StudioAssetRuntimeContribution = {
    kind: StudioAssetKind
    labelKey: string
    kindLabelKey: string
    order: number
    iconName: string
    iconClassName: string
    create?: {
        href: string
        labelKey: string
        order: number
        iconName?: string
    }
    openAsset: (asset: StudioAsset, context: ModuleRuntimeContext) => void
    activeAssetFromLocation?: (location: Location) => StudioAssetIdentity | null
    emptyDescription?: (asset: StudioAsset, t: (key: string) => string) => string
    badgeLabel?: (asset: StudioAsset, t: (key: string) => string) => string
    tags?: (asset: StudioAsset, t: (key: string) => string) => StudioAssetTagContribution[]
}

export type MarketAssetRuntimeContribution = {
    kind: MarketAssetKind
    order: number
    fullPageHref?: (asset: Pick<MarketAsset, 'kind' | 'id'> & Partial<MarketAsset>) => string
    // T8-H/P17：契约向后兼容放宽 —— 旧实现 resolve void 仍合法；
    // 能拿到新资产 id 的 runtime 返回 { id }，调用方据此提供「查看」导航。
    fork?: (asset: MarketAsset) => Promise<{ id: string } | void>
}

export type ModuleRuntimeExtensionContribution =
    | {
          point: 'studio.assetType'
          value: StudioAssetRuntimeContribution
      }
    | {
          point: 'market.assetBehavior'
          value: MarketAssetRuntimeContribution
      }

export type ModuleRuntimeExtensionPoint = ModuleRuntimeExtensionContribution['point']

export type ModuleRuntime = {
    moduleId: ModuleId
    extensions?: ModuleRuntimeExtensionContribution[]
}
