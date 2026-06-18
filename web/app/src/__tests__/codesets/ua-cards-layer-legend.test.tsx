import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { CardsLayerLegend } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsLayerLegend'
import type { CardsLayer } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('CardsLayerLegend', () => {
    const layers: CardsLayer[] = [
        layer('Runtime api', '#3b82f6', 12),
        layer('Shared Packages', '#d4a574', 8),
    ]

    it('renders layer count and layer items in overview mode', () => {
        render(<CardsLayerLegend layers={layers} activeLayer={null} locale={getCardsLocale('zh')} />)

        expect(screen.getByTestId('ua-cards-layer-legend').textContent).toContain('2 层')
        expect(screen.getByTestId('ua-cards-layer-legend').textContent).toContain('Runtime api')
        expect(screen.getAllByTestId('ua-cards-layer-legend-item')).toHaveLength(2)
    })

    it('highlights the active layer and dims inactive layers', () => {
        render(<CardsLayerLegend layers={layers} activeLayer={layers[1]} locale={getCardsLocale('en')} />)

        const items = screen.getAllByTestId('ua-cards-layer-legend-item')
        expect(items[0].className).toContain('layerLegendItemActive')
        expect(items[1].className).toContain('layerLegendItemDimmed')
        expect(screen.getByTestId('ua-cards-layer-legend').textContent).toContain('Shared Packages')
    })

    it('keeps the legend compact when the project has many layers', () => {
        const manyLayers = [
            ...layers,
            layer('Runtime agent', '#38bdf8', 7),
            layer('Internal Services', '#f4c430', 6),
            layer('Project Support', '#a855f7', 5),
        ]

        render(<CardsLayerLegend layers={manyLayers} activeLayer={manyLayers[4]} locale={getCardsLocale('zh')} />)

        expect(screen.getAllByTestId('ua-cards-layer-legend-item')).toHaveLength(3)
        expect(screen.getByTestId('ua-cards-layer-legend').textContent).toContain('Project Support')
        expect(screen.getByTestId('ua-cards-layer-legend').textContent).toContain('+2 层')
    })
})

function layer(title: string, color: string, fileCount: number): CardsLayer {
    return {
        id: title,
        nodeId: `layer:${title}`,
        title,
        color,
        packageCount: 1,
        fileCount,
        symbolCount: 20,
        packages: [],
    }
}
