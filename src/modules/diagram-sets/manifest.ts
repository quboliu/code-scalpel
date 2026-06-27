import { defineModule } from '@/platform/modules/define'

export const diagramSetsModule = defineModule({
    id: 'diagram-sets',
    labelKey: 'layout.graphTemplates',
    contributions: {
        nav: {
            href: '/diagram-sets',
            labelKey: 'layout.graphTemplates',
            order: 30,
            iconId: 'diagram',
            tone: 'blue',
        },
        routes: [
            {
                path: '/diagram-sets',
                implementation: 'module',
                appRoutes: [
                    'src/app/(dashboard)/diagram-sets/page.tsx',
                    'src/app/(dashboard)/diagram-sets/[id]/page.tsx',
                ],
            },
        ],
        extensions: [
            {
                point: 'market.assetType',
                value: {
                    assetType: 'diagram',
                    labelKey: 'market.assets.type.diagram',
                    kindLabelKey: 'market.assets.kind.diagram',
                    order: 20,
                    iconName: 'network',
                    tone: 'sky',
                    facets: ['engine', 'tag'],
                    engineOptions: ['mermaid', 'plantuml', 'graphviz', 'd2', 'markmap', 'excalidraw', 'drawio'],
                    tagLabelKey: 'market.assets.facet.tag',
                },
            },
            {
                point: 'market.assetType',
                value: {
                    assetType: 'diagram_paradigm',
                    labelKey: 'market.assets.type.diagram_paradigm',
                    kindLabelKey: 'market.assets.kind.diagram_paradigm',
                    order: 50,
                    iconName: 'palette',
                    tone: 'indigo',
                    facets: ['engine', 'tag'],
                    engineOptions: ['mermaid', 'plantuml', 'graphviz', 'd2', 'markmap', 'excalidraw', 'drawio'],
                    tagLabelKey: 'market.assets.facet.tag',
                },
            },
            {
                point: 'workbench.launcher',
                value: {
                    launcher: 'draw',
                    href: '/workbench/draw',
                    titleKey: 'workbench.home.newDraw.title',
                    descriptionKey: 'workbench.home.newDraw.desc',
                    iconName: 'sparkles',
                    iconClassName: 'text-violet-700 bg-violet-50 border-violet-100',
                    order: 10,
                },
            },
        ],
    },
})
