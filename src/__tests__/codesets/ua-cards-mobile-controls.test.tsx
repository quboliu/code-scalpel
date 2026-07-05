import { ReactFlowProvider } from '@xyflow/react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsMobileControls } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsMobileControls'
import type { CardsGraphModel, CardsLayer } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import type { CardsDiffOverlay } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDiffOverlay'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'
import type { CardsGraphViewMode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes'
import { CARDS_THEME_PRESETS } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTheme'

describe('CardsMobileControls', () => {
    it('renders UA-style mobile drawer sections and routes key actions', () => {
        const onLearn = vi.fn()
        const onGraphViewModeChange = vi.fn()
        const onOpenPathFinder = vi.fn()

        renderControls({
            onLearn,
            onGraphViewModeChange,
            onOpenPathFinder,
        })

        const controls = screen.getByTestId('ua-cards-mobile-controls')
        expect(controls.textContent).toContain('阅读模式')
        expect(controls.textContent).toContain('视图')
        expect(controls.textContent).toContain('细节层级')
        expect(controls.textContent).toContain('差异覆盖')
        expect(controls.textContent).toContain('节点类型')
        expect(controls.textContent).toContain('层级')
        expect(controls.textContent).toContain('工具')

        fireEvent.click(screen.getByTestId('ua-cards-mobile-persona-learn'))
        expect(onLearn).toHaveBeenCalledTimes(1)

        fireEvent.click(screen.getByTestId('ua-cards-mobile-mode-domain'))
        expect(onGraphViewModeChange).toHaveBeenCalledWith('domain')

        fireEvent.click(screen.getByTestId('ua-cards-mobile-mode-knowledge'))
        expect(onGraphViewModeChange).toHaveBeenCalledWith('knowledge')

        fireEvent.click(screen.getByTestId('ua-cards-mobile-path-button'))
        expect(onOpenPathFinder).toHaveBeenCalledTimes(1)
    })
})

function renderControls(overrides?: {
    onLearn?: () => void
    onGraphViewModeChange?: (mode: CardsGraphViewMode) => void
    onOpenPathFinder?: () => void
}) {
    const activePreset = CARDS_THEME_PRESETS[0]
    const activeAccent = activePreset.accentSwatches[0]

    render(
        <ReactFlowProvider>
            <CardsMobileControls
                model={modelFixture()}
                locale={getCardsLocale('zh')}
                localeCode="zh"
                themeConfig={{ presetId: activePreset.id, accentId: activeAccent.id, headingFont: 'serif' }}
                activePreset={activePreset}
                activeAccent={activeAccent}
                themePresets={CARDS_THEME_PRESETS}
                activeLayer={null}
                graphViewMode="structural"
                personaMode="overview"
                tourActive={false}
                filters={{
                    nodeKinds: { container: true, package: true, file: true, symbol: true, portal: true },
                    complexities: { simple: true, moderate: true, complex: true },
                    layerIds: new Set(['Runtime']),
                    edgeCategories: {
                        structural: true,
                        behavioral: true,
                        'data-flow': true,
                        dependencies: true,
                        semantic: true,
                        infrastructure: true,
                        domain: true,
                        knowledge: true,
                    },
                }}
                availableEdgeCategories={[]}
                filterPanelOpen={false}
                exportMenuOpen={false}
                hasActiveFilters={false}
                detailLevel="symbol"
                diffMode={false}
                diffOverlay={diffOverlayFixture()}
                changedCount={0}
                affectedCount={0}
                changedFiles={[]}
                onOverview={vi.fn()}
                onLearn={overrides?.onLearn ?? vi.fn()}
                onDeepDive={vi.fn()}
                onGraphViewModeChange={overrides?.onGraphViewModeChange ?? vi.fn()}
                onDetailLevelChange={vi.fn()}
                onToggleDiffMode={vi.fn()}
                onApplyChangedFiles={vi.fn()}
                onClearChangedFiles={vi.fn()}
                onToggleNodeKind={vi.fn()}
                onFilterPanelOpenChange={vi.fn()}
                onFilterUpdate={vi.fn()}
                onFilterReset={vi.fn()}
                onOpenPathFinder={overrides?.onOpenPathFinder ?? vi.fn()}
                onExportMenuOpenChange={vi.fn()}
                onLocaleChange={vi.fn()}
                onPresetChange={vi.fn()}
                onAccentChange={vi.fn()}
                onHeadingFontChange={vi.fn()}
                onOpenHelp={vi.fn()}
            />
        </ReactFlowProvider>,
    )
}

function diffOverlayFixture(): CardsDiffOverlay {
    return {
        changedFiles: [],
        mappedFiles: [],
        unmappedFiles: [],
        changedNodeIds: new Set(),
        affectedNodeIds: new Set(),
        impactedRelationIds: new Set(),
    }
}

function modelFixture(): CardsGraphModel {
    const layer: CardsLayer = {
        id: 'Runtime',
        nodeId: 'layer:Runtime',
        title: 'Runtime',
        color: '#d4a574',
        packageCount: 1,
        fileCount: 2,
        symbolCount: 3,
        packages: [],
    }
    return {
        nodes: [],
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map(),
        detailByPackage: new Map(),
        layers: [layer],
        packages: [],
        files: [],
        symbols: [],
        relations: [],
        nodeToSelection: new Map(),
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 0,
            files: 0,
            symbols: 0,
            renderedSymbols: 0,
            hiddenSymbols: 0,
            relations: 0,
            renderedRelations: 0,
        },
        issues: [],
    }
}
