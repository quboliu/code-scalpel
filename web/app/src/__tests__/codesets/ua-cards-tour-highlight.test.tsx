import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useCardsTour } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTour'
import type { CardsGraphModel, CardsLayer } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { buildCardsTourSteps } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsTour'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('useCardsTour UA highlight parity', () => {
    it('tracks tour highlighted node ids separately from selected state', () => {
        const focusProjectNode = vi.fn()
        render(<TourProbe model={modelFixture()} focusProjectNode={focusProjectNode} />)

        expect(screen.getByTestId('tour-state').textContent).toBe('false:0:')

        fireEvent.click(screen.getByText('step-1'))

        expect(screen.getByTestId('tour-state').textContent).toBe('true:1:layer:Runtime agent')
        expect(focusProjectNode).toHaveBeenCalledWith('layer:Runtime agent')

        fireEvent.click(screen.getByText('end'))

        expect(screen.getByTestId('tour-state').textContent).toBe('false:0:')
        expect(focusProjectNode).toHaveBeenCalledWith(null)
    })
})

function TourProbe({
    model,
    focusProjectNode,
}: {
    model: CardsGraphModel
    focusProjectNode: (nodeId: string | null) => void
}) {
    const tour = useCardsTour(buildCardsTourSteps(model, getCardsLocale('zh')), focusProjectNode)
    return (
        <div>
            <span data-testid="tour-state">
                {String(tour.tourActive)}:{tour.tourIndex}:{tour.tourHighlightedNodeIds.join('|')}
            </span>
            <button type="button" onClick={() => tour.goTourStep(1)}>step-1</button>
            <button type="button" onClick={tour.endTour}>end</button>
        </div>
    )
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
