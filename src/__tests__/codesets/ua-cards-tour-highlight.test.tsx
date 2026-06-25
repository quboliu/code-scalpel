import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useCardsTour } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTour'
import type { CardsGraphModel, CardsLayer } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { buildCardsTourSteps, type CardsTourNodeRef, type CardsTourStep } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsTour'
import type { CardsGraphViewMode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('useCardsTour UA highlight parity', () => {
    it('tracks tour highlighted node ids separately from selected state', () => {
        const focusTourNode = vi.fn()
        render(<TourProbe model={modelFixture()} focusTourNode={focusTourNode} />)

        expect(screen.getByTestId('tour-state').textContent).toBe('false:0:')

        fireEvent.click(screen.getByText('step-1'))

        expect(screen.getByTestId('tour-state').textContent).toBe('true:1:structural:layer:Runtime agent')
        expect(focusTourNode).toHaveBeenCalledWith({ source: 'structural', nodeId: 'layer:Runtime agent' })

        fireEvent.click(screen.getByText('end'))

        expect(screen.getByTestId('tour-state').textContent).toBe('false:0:')
        expect(focusTourNode).toHaveBeenCalledWith(null)
    })

    it('focuses knowledge and domain tour steps with source-aware targets', () => {
        for (const source of ['knowledge', 'domain'] as const) {
            const focusTourNode = vi.fn()
            const nodeId = `${source}:node-1`
            const { unmount } = render(
                <TourProbe
                    source={source}
                    steps={[tourStep(source, 0, nodeId)]}
                    focusTourNode={focusTourNode}
                />,
            )

            fireEvent.click(screen.getByText('step-0'))

            expect(screen.getByTestId('tour-state').textContent).toBe(`true:0:${source}:${nodeId}`)
            expect(focusTourNode).toHaveBeenCalledWith({ source, nodeId })
            unmount()
        }
    })

    it('clears active tour state when the active source changes', () => {
        const focusTourNode = vi.fn()
        const { rerender } = render(
            <TourProbe
                source="structural"
                steps={[tourStep('structural', 0, 'layer:Runtime graph')]}
                focusTourNode={focusTourNode}
            />,
        )

        fireEvent.click(screen.getByText('step-0'))
        expect(screen.getByTestId('tour-state').textContent).toBe('true:0:structural:layer:Runtime graph')

        rerender(
            <TourProbe
                source="knowledge"
                steps={[tourStep('knowledge', 0, 'knowledge:concept')]}
                focusTourNode={focusTourNode}
            />,
        )

        expect(screen.getByTestId('tour-state').textContent).toBe('false:0:')
        expect(focusTourNode).toHaveBeenCalledWith(null)
    })
})

function TourProbe({
    model,
    source = 'structural',
    steps,
    focusTourNode,
}: {
    model?: CardsGraphModel
    source?: CardsGraphViewMode
    steps?: CardsTourStep[]
    focusTourNode: (target: CardsTourNodeRef | null) => void
}) {
    const tour = useCardsTour(source, steps ?? buildCardsTourSteps(model ?? modelFixture(), getCardsLocale('zh')), focusTourNode)
    return (
        <div>
            <span data-testid="tour-state">
                {String(tour.tourActive)}:{tour.tourIndex}:{tour.tourHighlightedNodeRefs.map((ref) => `${ref.source}:${ref.nodeId}`).join('|')}
            </span>
            <button type="button" onClick={() => tour.goTourStep(0)}>step-0</button>
            <button type="button" onClick={() => tour.goTourStep(1)}>step-1</button>
            <button type="button" onClick={tour.endTour}>end</button>
        </div>
    )
}

function tourStep(source: CardsGraphViewMode, order: number, nodeId: string): CardsTourStep {
    return {
        source,
        order,
        title: `${source} step`,
        description: `${source} tour step`,
        languageLesson: `${source} lesson`,
        nodeIds: [nodeId],
        nodeRefs: [{ source, nodeId }],
        references: [{
            source,
            nodeId,
            title: nodeId,
            subtitle: source,
            kind: source === 'domain' ? 'domain' : source === 'knowledge' ? 'knowledge' : 'layer',
        }],
        packageCount: 0,
        fileCount: 0,
        symbolCount: 0,
    }
}

function modelFixture(): CardsGraphModel {
    const layers: CardsLayer[] = [
        {
            id: 'Shared Packages',
            nodeId: 'layer:Shared Packages',
            title: 'Shared Packages',
            color: '#d4a574',
            packageCount: 1,
            fileCount: 2,
            symbolCount: 3,
            packages: [],
        },
        {
            id: 'Runtime agent',
            nodeId: 'layer:Runtime agent',
            title: 'Runtime agent',
            color: '#5a9e6f',
            packageCount: 1,
            fileCount: 4,
            symbolCount: 5,
            packages: [],
        },
    ]
    return {
        nodes: [],
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map(),
        detailByPackage: new Map(),
        layers,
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
