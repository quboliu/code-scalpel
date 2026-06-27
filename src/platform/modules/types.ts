import type { MarketAssetKind } from '@/lib/api'

export type ModuleId =
    | 'codesets'
    | 'doc-collections'
    | 'diagram-sets'
    | 'skills'
    | 'tack'
    | 'tasks'
    | 'market'
    | 'workbench'

export type ModuleFlagKey = `modules.${ModuleId}`

export type ModuleIconId =
    | 'code'
    | 'article'
    | 'diagram'
    | 'skills'
    | 'tack'
    | 'tasks'
    | 'market'
    | 'workbench'

export type ModuleNavTone =
    | 'indigo'
    | 'yellow'
    | 'blue'
    | 'red'
    | 'blueStrong'
    | 'purple'
    | 'pink'
    | 'gray'

export type ModuleNavContribution = {
    href: string
    labelKey: string
    order: number
    iconId: ModuleIconId
    tone: ModuleNavTone
    exact?: boolean
}

export type ModuleRouteContribution = {
    path: string
    match?: 'exact' | 'prefix'
    implementation?: 'app' | 'module'
    appRoutes?: string[]
}

export type MarketAssetTypeId = MarketAssetKind

export type MarketAssetTone = 'emerald' | 'sky' | 'violet' | 'indigo' | 'fuchsia'

export type MarketAssetTypeContribution = {
    assetType: MarketAssetTypeId
    labelKey: string
    kindLabelKey: string
    order: number
    iconName: string
    tone: MarketAssetTone
    facets?: Array<'engine' | 'tag' | 'language' | 'category'>
    engineOptions?: string[]
    tagLabelKey?: string
}

export type TaskKindContribution = {
    kind: string
    labelKey: string
    descriptionKey: string
    order: number
    iconName: string
    badgeToneClassName: string
    dotClassName: string
    cardIconClassName: string
    showInTaskTypeCards: boolean
    visible?: boolean
}

export type WorkbenchLauncherContribution = {
    launcher: string
    href: string
    titleKey: string
    descriptionKey: string
    iconName: string
    iconClassName: string
    order: number
}

export type ModuleExtensionContribution =
    | {
          point: 'market.assetType'
          value: MarketAssetTypeContribution
      }
    | {
          point: 'task.kind'
          value: TaskKindContribution
      }
    | {
          point: 'workbench.launcher'
          value: WorkbenchLauncherContribution
      }

export type ModuleExtensionPoint = ModuleExtensionContribution['point']

export type ModuleContributions = {
    nav?: ModuleNavContribution
    routes?: ModuleRouteContribution[]
    extensions?: ModuleExtensionContribution[]
}

export type ModuleManifest = {
    id: ModuleId
    version: string
    apiVersion: 'module-v1'
    labelKey: string
    flag: ModuleFlagKey
    dependencies?: ModuleId[]
    contributions: ModuleContributions
}
