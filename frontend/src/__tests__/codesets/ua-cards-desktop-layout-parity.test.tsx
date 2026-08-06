import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsShellMessage } from '@/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage'
import { CardsHeader } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHeader'
import { getCardsAccent, getCardsThemePreset } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTheme'
import type { CardsDiffOverlay } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDiffOverlay'
import type { CardsGraphModel, CardsLayer, CardsPackage } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from './helpers/cardsLocale'
import {
    ALL_CARDS_EDGE_CATEGORIES,
    INITIAL_COMPLEXITY_FILTERS,
    INITIAL_EDGE_CATEGORY_FILTERS,
    INITIAL_NODE_KIND_FILTERS,
    type CardsFilterState,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes'

vi.mock('@xyflow/react', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@xyflow/react')>()
    return {
        ...actual,
        useReactFlow: () => ({
            getEdges: () => [],
            getNodes: () => [],
            getViewport: () => ({ x: 0, y: 0, zoom: 1 }),
        }),
    }
})

describe('Cards desktop layout parity', () => {
    it('renders header current source information without dropping desktop actions', () => {
        const locale = getCardsLocale('zh')
        const model = makeModel()
        const activeLayer = model.layers[0]
        const activePackage = model.packages[0]
        const preset = getCardsThemePreset('dark-gold')
        const accent = getCardsAccent(preset, preset.defaultAccentId)

        render(
            <CardsHeader
                model={model}
                locale={locale}
                localeCode="zh"
                themeConfig={{ presetId: preset.id, accentId: accent.id, headingFont: 'serif' }}
                activePreset={preset}
                activeAccent={accent}
                themePresets={[preset]}
                activeLayer={activeLayer}
                activePackage={activePackage}
                graphViewMode="structural"
                knowledgeGraph={null}
                domainGraph={null}
                personaMode="overview"
                tourActive={false}
                filters={makeFilters(activeLayer)}
                availableEdgeCategories={ALL_CARDS_EDGE_CATEGORIES}
                filterPanelOpen={false}
                exportMenuOpen={false}
                hasActiveFilters={false}
                detailLevel="file"
                diffMode={false}
                diffOverlay={emptyDiffOverlay()}
                changedCount={0}
                affectedCount={0}
                changedFiles={[]}
                onOverview={vi.fn()}
                onLearn={vi.fn()}
                onDeepDive={vi.fn()}
                onGraphViewModeChange={vi.fn()}
                onBack={vi.fn()}
                onHistoryBack={vi.fn()}
                canGoHistoryBack={true}
                onFitView={vi.fn()}
                onDetailLevelChange={vi.fn()}
                onToggleDiffMode={vi.fn()}
                onApplyChangedFiles={vi.fn()}
                onClearChangedFiles={vi.fn()}
                onToggleNodeKind={vi.fn()}
                onFilterPanelOpenChange={vi.fn()}
                onFilterUpdate={vi.fn()}
                onFilterReset={vi.fn()}
                onOpenPathFinder={vi.fn()}
                onExportMenuOpenChange={vi.fn()}
                onLocaleChange={vi.fn()}
                onPresetChange={vi.fn()}
                onAccentChange={vi.fn()}
                onHeadingFontChange={vi.fn()}
                onOpenCommandPalette={vi.fn()}
                onOpenHelp={vi.fn()}
            />,
        )

        expect(screen.getByTestId('ua-cards-current-source').textContent).toContain('包详情')
        expect(screen.getByTestId('ua-cards-current-source').textContent).toContain('Core Package')
        expect(screen.getByTestId('ua-cards-current-source').textContent).toContain('2 文件')
        expect(screen.getByTestId('ua-cards-header-toolbar')).toBeTruthy()
        expect(screen.getByTestId('ua-cards-command-button')).toBeTruthy()
        expect(screen.getByTestId('ua-cards-path-button')).toBeTruthy()
        expect(screen.getByTestId('ua-cards-history-back')).toBeTruthy()
    })

    it('uses the dashboard shell treatment for loading, empty, and error states', () => {
        const locale = getCardsLocale('zh')
        document.cookie = 'cs_theme=dark; path=/'
        const { rerender } = render(<CardsShellMessage locale={locale} title={locale.common.loading} />)

        expect(screen.getByTestId('ua-cards-status-shell').getAttribute('data-theme-preset')).toBe('dark-gold')
        expect(screen.getByTestId('ua-cards-status-main').getAttribute('data-state')).toBe('loading')
        expect(screen.getByTestId('ua-cards-status-panel').textContent).toContain(locale.common.loading)
        expect(screen.getByTestId('ua-cards-status-panel').textContent).toContain(locale.common.statusGraph)
        expect(screen.getByTestId('ua-cards-status-shell').textContent).toContain(locale.common.appName)

        rerender(<CardsShellMessage locale={locale} title={locale.common.emptyTitle} body={locale.common.emptyBody} />)

        expect(screen.getByTestId('ua-cards-status-main').getAttribute('data-state')).toBe('empty')
        expect(screen.getByTestId('ua-cards-status-panel').textContent).toContain(locale.common.statusWaiting)
        expect(screen.getByTestId('ua-cards-status-panel').textContent).toContain(locale.common.emptyBody)

        rerender(<CardsShellMessage locale={locale} title={locale.common.errorTitle} body="network down" danger />)

        expect(screen.getByTestId('ua-cards-status-main').getAttribute('data-state')).toBe('error')
        expect(screen.getByTestId('ua-cards-status-panel').textContent).toContain(locale.common.statusUnavailable)
        expect(screen.getByTestId('ua-cards-status-panel').textContent).toContain('network down')

        document.cookie = 'cs_theme=; path=/; max-age=0'
    })
})

function makeModel(): CardsGraphModel {
    const pkg: CardsPackage = {
        id: 'pkg:core',
        nodeId: 'node:pkg:core',
        title: 'Core Package',
        color: '#d4a574',
        islandCount: 1,
        fileCount: 2,
        spread: 1,
        files: [
            {
                id: 'pkg/core/a.ts',
                nodeId: 'node:file:a',
                name: 'a.ts',
                packageId: 'pkg:core',
                color: '#4a7c9b',
                loc: 20,
                symbolCount: 3,
                renderedSymbolCount: 3,
                hiddenSymbolCount: 0,
                symbols: [],
            },
            {
                id: 'pkg/core/b.ts',
                nodeId: 'node:file:b',
                name: 'b.ts',
                packageId: 'pkg:core',
                color: '#4a7c9b',
                loc: 30,
                symbolCount: 4,
                renderedSymbolCount: 4,
                hiddenSymbolCount: 0,
                symbols: [],
            },
        ],
    }
    const layer: CardsLayer = {
        id: 'layer:app',
        nodeId: 'node:layer:app',
        title: 'Application',
        color: '#d4a574',
        packageCount: 1,
        fileCount: 2,
        symbolCount: 7,
        packages: [pkg],
    }

    return {
        nodes: [],
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map([[pkg.id, layer]]),
        detailByPackage: new Map(),
        layers: [layer],
        packages: [pkg],
        files: pkg.files,
        symbols: [],
        relations: [],
        nodeToSelection: new Map(),
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 1,
            files: 2,
            symbols: 7,
            renderedSymbols: 7,
            hiddenSymbols: 0,
            relations: 0,
            renderedRelations: 0,
        },
        issues: [],
        project: { name: 'Desktop Parity', description: 'Test graph', languages: [], frameworks: [] },
    }
}

function makeFilters(layer: CardsLayer): CardsFilterState {
    return {
        nodeKinds: { ...INITIAL_NODE_KIND_FILTERS },
        complexities: { ...INITIAL_COMPLEXITY_FILTERS },
        layerIds: new Set([layer.id]),
        edgeCategories: { ...INITIAL_EDGE_CATEGORY_FILTERS },
    }
}

function emptyDiffOverlay(): CardsDiffOverlay {
    return {
        changedFiles: [],
        mappedFiles: [],
        unmappedFiles: [],
        changedNodeIds: new Set(),
        affectedNodeIds: new Set(),
        impactedRelationIds: new Set(),
    }
}
