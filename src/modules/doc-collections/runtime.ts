import { api } from '@/lib/api'
import type { ModuleRuntime } from '@/platform/modules/runtime-types'

export const docCollectionsRuntime = {
    moduleId: 'doc-collections',
    extensions: [
        {
            point: 'studio.assetType',
            value: {
                kind: 'doc',
                labelKey: 'studio.assets.type.doc',
                kindLabelKey: 'studio.assets.kind.doc',
                order: 20,
                iconName: 'file-text',
                iconClassName: 'border-violet-100 bg-violet-50 text-violet-700',
                create: {
                    href: '/workbench/doc',
                    labelKey: 'studio.assets.newDoc',
                    order: 20,
                    iconName: 'file-text',
                },
                openAsset: (asset, { router }) => {
                    router.push(`/workbench/doc?doc=${encodeURIComponent(asset.id)}`)
                },
                activeAssetFromLocation: (location) => {
                    const doc = new URLSearchParams(location.search).get('doc')
                    return doc ? { kind: 'doc', id: doc } : null
                },
                emptyDescription: (_asset, t) => t('studio.assets.kind.doc'),
                badgeLabel: (_asset, t) => t('studio.assets.kind.doc'),
            },
        },
        {
            point: 'market.assetBehavior',
            value: {
                kind: 'doc',
                order: 30,
                fullPageHref: (asset) => `/doc-collections/${asset.id}`,
                fork: async (asset) => {
                    await api.documents.fork(asset.id)
                },
            },
        },
    ],
} satisfies ModuleRuntime
