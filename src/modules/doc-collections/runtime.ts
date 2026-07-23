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
                    href: '/studio',
                    labelKey: 'studio.assets.newDoc',
                    order: 20,
                    iconName: 'file-text',
                },
                openAsset: (asset, { router }) => {
                    router.push('/studio')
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
                    // POST /documents/:id/fork 返回 DocumentItem（id 为必填字段）。
                    const forked = await api.documents.fork(asset.id)
                    return forked && typeof forked.id === 'string' && forked.id ? { id: forked.id } : undefined
                },
            },
        },
    ],
} satisfies ModuleRuntime
