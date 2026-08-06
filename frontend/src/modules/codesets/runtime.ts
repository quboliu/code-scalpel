import type { ModuleRuntime } from '@/platform/modules/runtime-types'

export const codesetsRuntime = {
    moduleId: 'codesets',
    extensions: [
        {
            point: 'market.assetBehavior',
            value: {
                kind: 'codeset',
                order: 10,
                fullPageHref: (asset) => `/codesets/${asset.id}`,
            },
        },
    ],
} satisfies ModuleRuntime
