import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { enabledModules } from '@/platform/modules/flags'
import { getContributions } from '@/platform/modules/extensions'
import { TASK_KINDS } from '@/lib/tasks/types'
import { getTaskKindCardMetas, getVisibleTaskKindMetas } from '@/lib/tasks/task-kind-registry'
import {
    getMarketAssetRuntime,
    getMarketAssetRuntimes,
    getStudioAssetRuntimes,
} from '@/platform/modules/runtime-registry'
import { builtinModules, getModuleForPath, getOwnedRoutes } from '@/platform/modules/registry'
import type { ModuleId, ModuleManifest } from '@/platform/modules/types'

function walkFiles(directory: string): string[] {
    return readdirSync(directory).flatMap((name) => {
        const fullPath = join(directory, name)
        return statSync(fullPath).isDirectory() ? walkFiles(fullPath) : [fullPath]
    })
}

function testManifest(id: ModuleId, dependencies: ModuleId[] = []): ModuleManifest {
    return {
        id,
        version: '1.0.0',
        apiVersion: 'module-v1',
        labelKey: `test.${id}`,
        flag: `modules.${id}`,
        dependencies,
        contributions: {},
    }
}

describe('same-repo module registry', () => {
    it('keeps module ids, flags, nav order, and route roots unique', () => {
        const ids = builtinModules.map((module) => module.id)
        const flags = builtinModules.map((module) => module.flag)
        const navOrders = builtinModules
            .map((module) => module.contributions.nav?.order)
            .filter((order): order is number => typeof order === 'number')
        const routeRoots = getOwnedRoutes().map(({ route }) => route.path)

        expect(new Set(ids).size).toBe(ids.length)
        expect(new Set(flags).size).toBe(flags.length)
        expect(new Set(navOrders).size).toBe(navOrders.length)
        expect(new Set(routeRoots).size).toBe(routeRoots.length)
    })

    it('keeps manifests pure data at the registry boundary', () => {
        for (const manifest of builtinModules) {
            expect(manifest.apiVersion).toBe('module-v1')
            expect(manifest.flag).toBe(`modules.${manifest.id}`)
            expect(typeof manifest.contributions.nav?.iconId).toBe('string')
            expect(manifest.contributions.nav).not.toHaveProperty('icon')
        }

        const registrySource = readFileSync(join(process.cwd(), 'src/platform/modules/registry.ts'), 'utf8')
        const typesSource = readFileSync(join(process.cwd(), 'src/platform/modules/types.ts'), 'utf8')

        expect(registrySource).not.toContain('hf-nav-icons')
        expect(typesSource).not.toContain('hf-nav-icons')
        expect(typesSource).not.toContain('React')
    })

    it('keeps manifest files edge-safe for middleware imports', () => {
        const moduleRoot = join(process.cwd(), 'src/modules')
        const manifestFiles = [
            join(moduleRoot, 'index.ts'),
            ...walkFiles(moduleRoot).filter((file) => file.endsWith('/manifest.ts')),
        ]

        expect(manifestFiles.length).toBeGreaterThan(1)

        for (const file of manifestFiles) {
            const source = readFileSync(file, 'utf8')

            expect(source, file).not.toMatch(/from ['"]react['"]/)
            expect(source, file).not.toMatch(/from ['"]next\//)
            expect(source, file).not.toMatch(/from ['"]@\/app\//)
            expect(source, file).not.toMatch(/from ['"]@\/components\//)
            expect(source, file).not.toMatch(/from ['"]fs['"]/)
            expect(source, file).not.toMatch(/from ['"]path['"]/)
        }
    })

    it('keeps the middleware module graph free of app and component runtime imports', () => {
        const platformFiles = [
            'src/platform/modules/define.ts',
            'src/platform/modules/flags.ts',
            'src/platform/modules/registry.ts',
            'src/platform/modules/types.ts',
        ].map((file) => join(process.cwd(), file))

        for (const file of platformFiles) {
            const source = readFileSync(file, 'utf8')

            expect(source, file).not.toMatch(/from ['"]react['"]/)
            expect(source, file).not.toMatch(/from ['"]next\//)
            expect(source, file).not.toMatch(/from ['"]@\/app\//)
            expect(source, file).not.toMatch(/from ['"]@\/components\//)
            expect(source, file).not.toMatch(/from ['"]fs['"]/)
            expect(source, file).not.toMatch(/from ['"]path['"]/)
        }

        const typesSource = readFileSync(join(process.cwd(), 'src/platform/modules/types.ts'), 'utf8')
        expect(typesSource).toContain("import type { MarketAssetKind } from '@/lib/api'")
        expect(typesSource).not.toMatch(/^import\s+\{[^}]*MarketAssetKind/m)
    })

    it('applies dependency cascades before enabling modules', () => {
        const enabled = enabledModules(builtinModules, {
            skills: false,
            tack: true,
        }).map((module) => module.id)

        expect(enabled).not.toContain('skills')
        expect(enabled).not.toContain('tack')

        const transitiveEnabled = enabledModules(
            [
                testManifest('codesets', ['tasks']),
                testManifest('tasks', ['skills']),
                testManifest('skills'),
            ],
            {
                codesets: true,
                tasks: true,
                skills: false,
            },
        ).map((manifest) => manifest.id)

        expect(transitiveEnabled).not.toContain('skills')
        expect(transitiveEnabled).not.toContain('tasks')
        expect(transitiveEnabled).not.toContain('codesets')
    })

    it('matches owned routes by longest prefix', () => {
        expect(getModuleForPath('/diagram-sets/demo')?.id).toBe('diagram-sets')
        expect(getModuleForPath('/diagram-sets')?.id).toBe('diagram-sets')
        expect(getModuleForPath('/unknown-route')).toBeUndefined()
    })

    it('binds module-owned app routes to module implementations with thin shims', () => {
        const moduleOwnedRoutes = getOwnedRoutes().filter(({ route }) => route.implementation === 'module')

        expect(moduleOwnedRoutes.length).toBeGreaterThan(0)

        for (const { module: manifest, route } of moduleOwnedRoutes) {
            expect(route.appRoutes?.length).toBeGreaterThan(0)

            for (const appRoute of route.appRoutes ?? []) {
                const absolutePath = join(process.cwd(), appRoute)
                expect(existsSync(absolutePath), appRoute).toBe(true)

                const source = readFileSync(absolutePath, 'utf8')
                expect(source, appRoute).toContain(`@/modules/${manifest.id}`)
            }
        }
    })

    it('keeps disabled-module rendering inside the dashboard route group', () => {
        expect(existsSync(join(process.cwd(), 'src/app/(dashboard)/module-disabled/page.tsx'))).toBe(true)
        expect(existsSync(join(process.cwd(), 'src/app/module-disabled/page.tsx'))).toBe(false)
    })

    it('does not let dotted module subpaths bypass middleware matching', () => {
        const source = readFileSync(join(process.cwd(), 'src/middleware.ts'), 'utf8')

        expect(source).toContain('matcher')
        expect(source).not.toContain('.*\\\\..*')
    })

    it('collects Market asset types through module extension contributions', () => {
        const assetTypes = getContributions('market.assetType').map((contribution) => contribution.assetType)

        expect(assetTypes).toEqual(['codeset', 'diagram', 'doc', 'skill', 'diagram_paradigm'])
    })

    it('collects Workbench launchers through module extension contributions', () => {
        const launchers = getContributions('workbench.launcher')

        expect(launchers.map((contribution) => contribution.launcher)).toEqual(['draw', 'doc', 'code'])
        for (const launcher of launchers) {
            expect(launcher.href).toMatch(/^\/workbench\//)
            expect(launcher.titleKey).toMatch(/^workbench\.home\./)
            expect(launcher.descriptionKey).toMatch(/^workbench\.home\./)
            expect(launcher.iconName.length).toBeGreaterThan(0)
            expect(launcher.iconClassName.length).toBeGreaterThan(0)
        }
    })

    it('collects task kinds through module extension contributions', () => {
        const taskKinds = getContributions('task.kind')

        expect(taskKinds.map((contribution) => contribution.kind)).toEqual([
            'analysis',
            'generation',
            'agent',
            'profile-card',
            'routine',
            'qa',
            'skill-run',
        ])
    })

    it('keeps visible task kind contributions aligned with unified task kinds', () => {
        const visibleTaskKinds = getVisibleTaskKindMetas()
        const cardTaskKinds = getTaskKindCardMetas()

        expect(visibleTaskKinds.map((contribution) => contribution.kind)).toEqual(TASK_KINDS)
        expect(cardTaskKinds.map((contribution) => contribution.kind)).toEqual([
            'analysis',
            'generation',
            'agent',
            'profile-card',
            'routine',
        ])
        expect(getContributions('task.kind').find((contribution) => contribution.kind === 'skill-run')?.visible).toBe(false)

        for (const contribution of visibleTaskKinds) {
            expect(contribution.labelKey).toMatch(/^tasks\.kind\./)
            expect(contribution.descriptionKey.length).toBeGreaterThan(0)
            expect(contribution.iconName.length).toBeGreaterThan(0)
            expect(contribution.badgeToneClassName.length).toBeGreaterThan(0)
            expect(contribution.dotClassName.length).toBeGreaterThan(0)
            expect(contribution.cardIconClassName.length).toBeGreaterThan(0)
            expect(typeof contribution.showInTaskTypeCards).toBe('boolean')
            expect(contribution.icon).toBeTruthy()
        }
    })

    it('collects runtime asset behavior through module runtime contributions', () => {
        const assetTypes = getContributions('market.assetType').map((contribution) => contribution.assetType)
        const marketKinds = getMarketAssetRuntimes().map((contribution) => contribution.kind)
        const studioKinds = getStudioAssetRuntimes().map((contribution) => contribution.kind)

        expect(marketKinds).toEqual(assetTypes)
        expect(studioKinds).toEqual(['diagram', 'doc'])
        expect(new Set(studioKinds).size).toBe(studioKinds.length)
        for (const assetType of assetTypes) {
            expect(getMarketAssetRuntime(assetType)).toBeDefined()
        }
        expect(getMarketAssetRuntime('diagram')?.fork).toEqual(expect.any(Function))
        expect(getMarketAssetRuntime('diagram_paradigm')?.borrow).toEqual(expect.any(Function))
    })
})
