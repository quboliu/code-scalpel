import { defineModule } from '@/platform/modules/define'

export const codesetsModule = defineModule({
    id: 'codesets',
    labelKey: 'layout.codesets',
    contributions: {
        nav: {
            href: '/codesets',
            labelKey: 'layout.codesets',
            order: 10,
            iconId: 'code',
            tone: 'indigo',
        },
        routes: [{ path: '/codesets' }],
        extensions: [
            {
                point: 'market.assetType',
                value: {
                    assetType: 'codeset',
                    labelKey: 'market.assets.type.codeset',
                    kindLabelKey: 'market.assets.kind.codeset',
                    order: 10,
                    iconName: 'folder-git-2',
                    tone: 'emerald',
                    facets: ['language', 'tag'],
                    tagLabelKey: 'market.assets.facet.language',
                },
            },
            {
                point: 'workbench.launcher',
                value: {
                    launcher: 'code',
                    href: '/workbench/code',
                    titleKey: 'workbench.home.newCode.title',
                    descriptionKey: 'workbench.home.newCode.desc',
                    iconName: 'code-2',
                    iconClassName: 'text-sky-700 bg-sky-50 border-sky-100',
                    order: 30,
                },
            },
            { point: 'task.kind', value: { kind: 'analysis', order: 10 } },
            { point: 'task.kind', value: { kind: 'agent', order: 20 } },
            { point: 'task.kind', value: { kind: 'qa', order: 30 } },
        ],
    },
})
