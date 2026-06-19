import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsLearnPanel } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsLearnPanel'
import type { CardsGraphModel, CardsLayer, CardsPackage } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { buildCardsTourSteps } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsTour'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('Cards LearnPanel UA parity', () => {
    it('derives ordered tour steps with referenced layer and package components', () => {
        const steps = buildCardsTourSteps(modelFixture(), getCardsLocale('zh'))

        expect(steps).toHaveLength(2)
        expect(steps[0]).toMatchObject({
            order: 0,
            title: 'Runtime graph',
            nodeIds: ['layer:Runtime graph'],
            packageCount: 2,
        })
        expect(steps[0].references.map((ref) => ref.nodeId)).toEqual([
            'layer:Runtime graph',
            'pkg:pkg/graph',
            'pkg:pkg/map',
        ])
        expect(steps[0].description).toContain('2 包')
        expect(steps[0].languageLesson).toContain('pkg/graph')
    })

    it('renders UA active tour controls, dots, reference pills, and finish action', () => {
        const onTourEnd = vi.fn()
        const onReveal = vi.fn()
        render(
            <CardsLearnPanel
                model={modelFixture()}
                locale={getCardsLocale('zh')}
                tourActive
                tourIndex={1}
                onStartTour={vi.fn()}
                onTourStep={vi.fn()}
                onTourPrevious={vi.fn()}
                onTourNext={onTourEnd}
                onTourEnd={onTourEnd}
                onReveal={onReveal}
            />,
        )

        expect(screen.getByTestId('ua-cards-learn-active-step').textContent).toContain('Runtime agent')
        expect(screen.getAllByTestId('ua-cards-learn-dot')).toHaveLength(2)
        expect(screen.getByText('阅读提示')).toBeTruthy()

        fireEvent.click(screen.getAllByTestId('ua-cards-learn-reference')[0])
        expect(onReveal).toHaveBeenCalledWith('layer:Runtime agent')

        fireEvent.click(screen.getByTestId('ua-cards-learn-finish'))
        expect(onTourEnd).toHaveBeenCalled()
    })

    it('renders native knowledge tour steps when supplied by the current graph mode', () => {
        render(
            <CardsLearnPanel
                model={modelFixture()}
                locale={getCardsLocale('zh')}
                tourSteps={[{
                    order: 0,
                    title: 'Knowledge concepts',
                    description: 'Read the semantic assets that explain the graph.',
                    languageLesson: 'Knowledge nodes come from the UA read model.',
                    nodeIds: ['source:profile-card:fixture', 'claim:graph-summary'],
                    references: [
                        {
                            nodeId: 'source:profile-card:fixture',
                            title: 'Project Profile Card',
                            subtitle: 'source · 1 links',
                            kind: 'knowledge',
                        },
                    ],
                    packageCount: 0,
                    fileCount: 1,
                    symbolCount: 1,
                    metricLabel: '2 节点',
                }]}
                tourActive={false}
                tourIndex={0}
                onStartTour={vi.fn()}
                onTourStep={vi.fn()}
                onTourPrevious={vi.fn()}
                onTourNext={vi.fn()}
                onTourEnd={vi.fn()}
                onReveal={vi.fn()}
            />,
        )

        expect(screen.getByText('Knowledge concepts')).toBeTruthy()
        expect(screen.getByText('2 节点')).toBeTruthy()
    })

    it('renders active tour descriptions with UA markdown semantics', () => {
        render(
            <CardsLearnPanel
                model={modelFixture()}
                locale={getCardsLocale('zh')}
                tourSteps={[{
                    order: 0,
                    title: 'Markdown tour',
                    description: 'Read the **critical path** through `GraphService`.\n\n- Bootstrap\n- Route calls',
                    languageLesson: 'Markdown descriptions mirror UA native learn cards.',
                    nodeIds: [],
                    references: [],
                    packageCount: 0,
                    fileCount: 0,
                    symbolCount: 0,
                    metricLabel: '1 step',
                }]}
                tourActive
                tourIndex={0}
                onStartTour={vi.fn()}
                onTourStep={vi.fn()}
                onTourPrevious={vi.fn()}
                onTourNext={vi.fn()}
                onTourEnd={vi.fn()}
                onReveal={vi.fn()}
            />,
        )

        const markdown = screen.getByTestId('ua-cards-learn-markdown')
        expect(within(markdown).getByText('critical path').tagName).toBe('STRONG')
        expect(within(markdown).getByText('GraphService').tagName).toBe('CODE')
        expect(within(markdown).getByText('Bootstrap').tagName).toBe('LI')
        expect(markdown.textContent).not.toContain('**')
        expect(markdown.textContent).not.toContain('`GraphService`')
    })
})

function modelFixture(): CardsGraphModel {
    const graphPackage = packageFixture('pkg/graph', 8, 40)
    const mapPackage = packageFixture('pkg/map', 4, 12)
    const agentPackage = packageFixture('pkg/agent', 6, 18)
    const layers: CardsLayer[] = [
        {
            id: 'Runtime graph',
            nodeId: 'layer:Runtime graph',
            title: 'Runtime graph',
            color: '#d4a574',
            packageCount: 2,
            fileCount: 12,
            symbolCount: 52,
            packages: [mapPackage, graphPackage],
        },
        {
            id: 'Runtime agent',
            nodeId: 'layer:Runtime agent',
            title: 'Runtime agent',
            color: '#5a9e6f',
            packageCount: 1,
            fileCount: 6,
            symbolCount: 18,
            packages: [agentPackage],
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
        packages: [graphPackage, mapPackage, agentPackage],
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

function packageFixture(title: string, fileCount: number, symbolCount: number): CardsPackage {
    return {
        id: title,
        nodeId: `pkg:${title}`,
        title,
        color: '#d4a574',
        islandCount: 1,
        fileCount,
        spread: 0.1,
        files: [{
            id: `${title}/index.go`,
            nodeId: `file:${title}/index.go`,
            name: 'index.go',
            packageId: title,
            color: '#d4a574',
            loc: 100,
            symbolCount,
            renderedSymbolCount: symbolCount,
            hiddenSymbolCount: 0,
            symbols: [],
        }],
    }
}
