import { defineModule } from '@/platform/modules/define'

export const docCollectionsModule = defineModule({
    id: 'doc-collections',
    labelKey: 'layout.docCollections',
    contributions: {
        nav: {
            href: '/doc-collections',
            labelKey: 'layout.docCollections',
            order: 20,
            iconId: 'article',
            tone: 'yellow',
        },
        routes: [{ path: '/doc-collections' }],
        extensions: [
            {
                point: 'market.assetType',
                value: {
                    assetType: 'doc',
                    labelKey: 'market.assets.type.doc',
                    kindLabelKey: 'market.assets.kind.doc',
                    order: 30,
                    iconName: 'book-open',
                    tone: 'violet',
                    facets: ['tag'],
                    tagLabelKey: 'market.assets.facet.tag',
                },
            },
            {
                point: 'workbench.launcher',
                value: {
                    launcher: 'doc',
                    href: '/workbench/doc',
                    titleKey: 'workbench.home.newDoc.title',
                    descriptionKey: 'workbench.home.newDoc.desc',
                    iconName: 'file-text',
                    iconClassName: 'text-emerald-700 bg-emerald-50 border-emerald-100',
                    order: 20,
                },
            },
        ],
    },
})
