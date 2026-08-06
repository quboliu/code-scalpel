import { moduleRuntimes } from '@/modules/runtime'
import { getEnabledModuleById } from './registry'
import type {
    MarketAssetRuntimeContribution,
    ModuleRuntime,
    ModuleRuntimeExtensionContribution,
    ModuleRuntimeExtensionPoint,
    StudioAssetRuntimeContribution,
} from './runtime-types'
import type { MarketAssetKind, StudioAssetKind } from '@/lib/api'

type RuntimeContributionForPoint<P extends ModuleRuntimeExtensionPoint> = Extract<
    ModuleRuntimeExtensionContribution,
    { point: P }
>

export const builtinModuleRuntimes = moduleRuntimes

function getEnabledModuleRuntimes(modules: readonly ModuleRuntime[] = builtinModuleRuntimes): ModuleRuntime[] {
    return modules.filter((runtime) => Boolean(getEnabledModuleById(runtime.moduleId)))
}

export function getRuntimeContributions<P extends ModuleRuntimeExtensionPoint>(
    point: P,
): Array<RuntimeContributionForPoint<P>['value']> {
    const values: Array<RuntimeContributionForPoint<P>['value']> = []

    for (const runtime of getEnabledModuleRuntimes()) {
        for (const contribution of runtime.extensions ?? []) {
            if (contribution.point === point) {
                values.push(contribution.value as RuntimeContributionForPoint<P>['value'])
            }
        }
    }

    return values.sort((a, b) => a.order - b.order)
}

export function getStudioAssetRuntimes(): StudioAssetRuntimeContribution[] {
    return getRuntimeContributions('studio.assetType')
}

export function getStudioAssetRuntime(kind: StudioAssetKind): StudioAssetRuntimeContribution | undefined {
    return getStudioAssetRuntimes().find((runtime) => runtime.kind === kind)
}

export function getMarketAssetRuntimes(): MarketAssetRuntimeContribution[] {
    return getRuntimeContributions('market.assetBehavior')
}

export function getMarketAssetRuntime(kind: MarketAssetKind): MarketAssetRuntimeContribution | undefined {
    return getMarketAssetRuntimes().find((runtime) => runtime.kind === kind)
}
