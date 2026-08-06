import type { ModuleFlagKey, ModuleId, ModuleManifest } from './types'

type ModuleFlagOverrides = Partial<Record<ModuleId, boolean>>

const ENABLED_MODULES_ENV = process.env.NEXT_PUBLIC_ENABLED_MODULES
const DISABLED_MODULES_ENV = process.env.NEXT_PUBLIC_DISABLED_MODULES

function parseModuleList(value: string | undefined): Set<string> | null {
    const raw = value?.trim()
    if (!raw) return null
    if (raw === '*') return new Set(['*'])
    return new Set(
        raw
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
    )
}

const enabledModuleIds = parseModuleList(ENABLED_MODULES_ENV)
const disabledModuleIds = parseModuleList(DISABLED_MODULES_ENV) ?? new Set<string>()

export function flagKeyForModule(moduleId: ModuleId): ModuleFlagKey {
    return `modules.${moduleId}`
}

export function isModuleEnabled(manifest: ModuleManifest, overrides: ModuleFlagOverrides = {}): boolean {
    const override = overrides[manifest.id]
    if (typeof override === 'boolean') return override

    if (disabledModuleIds.has('*') || disabledModuleIds.has(manifest.id)) return false
    if (!enabledModuleIds || enabledModuleIds.has('*')) return true

    return enabledModuleIds.has(manifest.id)
}

export function enabledModules<T extends ModuleManifest>(modules: readonly T[], overrides: ModuleFlagOverrides = {}): T[] {
    const enabled = new Set<ModuleId>()
    const byId = new Map<ModuleId, T>()

    for (const manifest of modules) {
        byId.set(manifest.id, manifest)
        if (isModuleEnabled(manifest, overrides)) enabled.add(manifest.id)
    }

    let changed = true
    while (changed) {
        changed = false

        for (const moduleId of Array.from(enabled)) {
            const manifest = byId.get(moduleId)
            const dependenciesSatisfied = (manifest?.dependencies ?? []).every((dependency) => enabled.has(dependency))

            if (!manifest || !dependenciesSatisfied) {
                enabled.delete(moduleId)
                changed = true
            }
        }
    }

    return modules.filter((manifest) => enabled.has(manifest.id))
}
