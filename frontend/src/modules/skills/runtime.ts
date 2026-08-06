import type { ModuleRuntime } from '@/platform/modules/runtime-types'

export const skillsRuntime = {
    moduleId: 'skills',
    extensions: [
        {
            point: 'market.assetBehavior',
            value: {
                kind: 'skill',
                order: 40,
                fullPageHref: () => '/tack/skills',
            },
        },
    ],
} satisfies ModuleRuntime
