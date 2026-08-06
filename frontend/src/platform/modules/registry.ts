import { moduleManifests } from '@/modules'
import { enabledModules } from './flags'
import type { ModuleId, ModuleManifest, ModuleNavContribution, ModuleRouteContribution } from './types'

export const builtinModules = moduleManifests

type OwnedRoute = {
    module: ModuleManifest
    route: ModuleRouteContribution
}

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

export function getOwnedRoutes(modules: readonly ModuleManifest[] = builtinModules): OwnedRoute[] {
    return modules
        .flatMap((module) =>
            (module.contributions.routes ?? []).map((route) => ({
                module,
                route,
            })),
        )
        .sort((a, b) => b.route.path.length - a.route.path.length)
}

export function getModuleRouteForPath(pathname: string): OwnedRoute | undefined {
    return getOwnedRoutes().find(({ route }) => routeMatches(pathname, route))
}

export function getModuleForPath(pathname: string): ModuleManifest | undefined {
    return getModuleRouteForPath(pathname)?.module
}

export function isModulePathEnabled(pathname: string): boolean {
    const owner = getModuleForPath(pathname)
    if (!owner) return true
    return Boolean(getEnabledModuleById(owner.id))
}
