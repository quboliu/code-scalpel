import { getEnabledModules } from './registry'
import type { ModuleExtensionContribution, ModuleExtensionPoint } from './types'

type ContributionForPoint<P extends ModuleExtensionPoint> = Extract<ModuleExtensionContribution, { point: P }>

export function getContributions<P extends ModuleExtensionPoint>(
    point: P,
): Array<ContributionForPoint<P>['value']> {
    const values: Array<ContributionForPoint<P>['value']> = []

    for (const manifest of getEnabledModules()) {
        for (const contribution of manifest.contributions.extensions ?? []) {
            if (contribution.point === point) {
                values.push(contribution.value as ContributionForPoint<P>['value'])
            }
        }
    }

    return values.sort((a, b) => a.order - b.order)
}
