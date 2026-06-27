import {
    ArticleNavIcon,
    CodeNavIcon,
    DiagramNavIcon,
    MarketNavIcon,
    SkillsNavIcon,
    TackNavIcon,
    TasksNavIcon,
    WorkbenchNavIcon,
} from '@/components/layout/hf-nav-icons'
import { enabledModules, flagKeyForModule } from './flags'
import type { ModuleId, ModuleManifest, ModuleNavContribution, ModuleRouteContribution } from './types'

function moduleManifest(
    input: Omit<ModuleManifest, 'apiVersion' | 'flag' | 'version'> & {
        version?: string
    },
): ModuleManifest {
    return {
        ...input,
        apiVersion: 'module-v1',
        version: input.version ?? '1.0.0',
        flag: flagKeyForModule(input.id),
    }
}

export const builtinModules = [
    moduleManifest({
        id: 'codesets',
        labelKey: 'layout.codesets',
        contributions: {
            nav: {
                href: '/codesets',
                labelKey: 'layout.codesets',
                order: 10,
                icon: CodeNavIcon,
                tone: 'indigo',
            },
            routes: [{ path: '/codesets' }],
            marketAssetTypes: ['codeset'],
            taskKinds: ['analysis', 'agent', 'qa'],
        },
    }),
    moduleManifest({
        id: 'doc-collections',
        labelKey: 'layout.docCollections',
        contributions: {
            nav: {
                href: '/doc-collections',
                labelKey: 'layout.docCollections',
                order: 20,
                icon: ArticleNavIcon,
                tone: 'yellow',
            },
            routes: [{ path: '/doc-collections' }],
            marketAssetTypes: ['doc'],
            workbenchLaunchers: ['doc'],
        },
    }),
    moduleManifest({
        id: 'diagram-sets',
        labelKey: 'layout.graphTemplates',
        contributions: {
            nav: {
                href: '/diagram-sets',
                labelKey: 'layout.graphTemplates',
                order: 30,
                icon: DiagramNavIcon,
                tone: 'blue',
            },
            routes: [{ path: '/diagram-sets' }],
            marketAssetTypes: ['diagram', 'diagram_paradigm'],
            workbenchLaunchers: ['draw'],
        },
    }),
    moduleManifest({
        id: 'skills',
        labelKey: 'layout.skills',
        contributions: {
            nav: {
                href: '/skills',
                labelKey: 'layout.skills',
                order: 40,
                icon: SkillsNavIcon,
                tone: 'red',
            },
            routes: [{ path: '/skills' }],
            marketAssetTypes: ['skill'],
            taskKinds: ['skill-run'],
        },
    }),
    moduleManifest({
        id: 'tack',
        labelKey: 'layout.tack',
        dependencies: ['skills'],
        contributions: {
            nav: {
                href: '/tack',
                labelKey: 'layout.tack',
                order: 50,
                icon: TackNavIcon,
                tone: 'blueStrong',
            },
            routes: [{ path: '/tack' }],
        },
    }),
    moduleManifest({
        id: 'tasks',
        labelKey: 'layout.tasks',
        contributions: {
            nav: {
                href: '/tasks',
                labelKey: 'layout.tasks',
                order: 60,
                icon: TasksNavIcon,
                tone: 'purple',
            },
            routes: [{ path: '/tasks' }],
        },
    }),
    moduleManifest({
        id: 'market',
        labelKey: 'layout.market',
        contributions: {
            nav: {
                href: '/market',
                labelKey: 'layout.market',
                order: 70,
                icon: MarketNavIcon,
                tone: 'pink',
            },
            routes: [{ path: '/market' }],
        },
    }),
    moduleManifest({
        id: 'workbench',
        labelKey: 'layout.workbench',
        contributions: {
            nav: {
                href: '/workbench',
                labelKey: 'layout.workbench',
                order: 80,
                icon: WorkbenchNavIcon,
                tone: 'gray',
            },
            routes: [{ path: '/workbench' }],
        },
    }),
] as const satisfies readonly ModuleManifest[]

export function getEnabledModules(): ModuleManifest[] {
    return enabledModules(builtinModules)
}

export function getEnabledModuleNav(): ModuleNavContribution[] {
    return getEnabledModules()
        .map((module) => module.contributions.nav)
        .filter((nav): nav is ModuleNavContribution => Boolean(nav))
        .sort((a, b) => a.order - b.order)
}

export function getModuleById(moduleId: ModuleId): ModuleManifest | undefined {
    return builtinModules.find((module) => module.id === moduleId)
}

export function getEnabledModuleById(moduleId: ModuleId): ModuleManifest | undefined {
    return getEnabledModules().find((module) => module.id === moduleId)
}

function routeMatches(pathname: string, route: ModuleRouteContribution): boolean {
    if (route.match === 'exact') return pathname === route.path
    return pathname === route.path || pathname.startsWith(`${route.path}/`)
}

export function getModuleForPath(pathname: string): ModuleManifest | undefined {
    return builtinModules.find((module) =>
        (module.contributions.routes ?? []).some((route) => routeMatches(pathname, route)),
    )
}

export function isModulePathEnabled(pathname: string): boolean {
    const owner = getModuleForPath(pathname)
    if (!owner) return true
    return Boolean(getEnabledModuleById(owner.id))
}
