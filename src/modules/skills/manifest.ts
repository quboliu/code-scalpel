import { defineModule } from '@/platform/modules/define'

export const skillsModule = defineModule({
    id: 'skills',
    labelKey: 'layout.skills',
    contributions: {
        nav: {
            href: '/skills',
            labelKey: 'layout.skills',
            order: 40,
            iconId: 'skills',
            tone: 'red',
        },
        routes: [{ path: '/skills' }],
        extensions: [
            {
                point: 'market.assetType',
                value: {
                    assetType: 'skill',
                    labelKey: 'market.assets.type.skill',
                    kindLabelKey: 'market.assets.kind.skill',
                    order: 40,
                    iconName: 'clipboard-list',
                    tone: 'fuchsia',
                    facets: ['category', 'tag'],
                    tagLabelKey: 'market.assets.facet.category',
                },
            },
            { point: 'task.kind', value: { kind: 'skill-run', order: 40 } },
        ],
    },
})
