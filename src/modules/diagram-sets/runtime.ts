import { api } from '@/lib/api'
import type { ModuleRuntime } from '@/platform/modules/runtime-types'

const DRAW_PATH = '/studio'

export const diagramSetsRuntime = {
    moduleId: 'diagram-sets',
    extensions: [
        {
            point: 'studio.assetType',
            value: {
                kind: 'diagram',
                labelKey: 'studio.assets.type.diagram',
                kindLabelKey: 'studio.assets.kind.diagram',
                order: 10,
                iconName: 'network',
                iconClassName: 'border-sky-100 bg-sky-50 text-sky-700',
                create: {
                    href: DRAW_PATH,
                    labelKey: 'studio.assets.newDiagram',
                    order: 10,
                    iconName: 'network',
                },
                openAsset: (asset, { router, pathname, activeAsset }) => {
                    const nextHash = `load-diagram=${encodeURIComponent(asset.id)}`
                    if (pathname === DRAW_PATH && typeof window !== 'undefined') {
                        if (activeAsset?.kind === 'diagram' && activeAsset.id === asset.id) return
                        window.location.hash = nextHash
                        return
                    }
                    router.push(`${DRAW_PATH}#${nextHash}`)
                },
                activeAssetFromLocation: (location) => {
                    const match = location.hash.match(/(?:^|[#&])(?:load-)?diagram=([^&]+)/)
                    return match ? { kind: 'diagram', id: decodeURIComponent(match[1]) } : null
                },
                emptyDescription: (asset, t) => asset.engine || t('studio.assets.kind.diagram'),
                badgeLabel: (asset, t) => asset.engine || t('studio.assets.kind.diagram'),
                tags: (asset) =>
                    asset.engine
                        ? [{ key: 'engine', label: asset.engine, variant: 'engine', value: asset.engine }]
                        : [],
            },
        },
        {
            point: 'market.assetBehavior',
            value: {
                kind: 'diagram',
                order: 20,
                fullPageHref: (asset) => `/diagram-sets/${asset.id}`,
                fork: async (asset) => {
                    // POST /diagrams/:id/fork 返回 DiagramSetDetail（id 为必填字段）。
                    const forked = await api.diagramSets.fork(asset.id)
                    return forked && typeof forked.id === 'string' && forked.id ? { id: forked.id } : undefined
                },
            },
        },
    ],
} satisfies ModuleRuntime
