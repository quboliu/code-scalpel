import type { NavIconComponent } from '@/components/layout/hf-nav-icons'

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
    icon: NavIconComponent
    tone: ModuleNavTone
    exact?: boolean
}

export type ModuleRouteContribution = {
    path: string
    match?: 'exact' | 'prefix'
}

export type ModuleContributions = {
    nav?: ModuleNavContribution
    routes?: ModuleRouteContribution[]
    marketAssetTypes?: string[]
    taskKinds?: string[]
    workbenchLaunchers?: string[]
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
