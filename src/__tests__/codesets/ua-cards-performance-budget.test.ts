import { describe, expect, it } from 'vitest'

import {
    buildCardsActiveGraphSvg,
    buildCardsCleanSvg,
    getCardsActiveGraphSvgBudgetState,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsExportPayloads'
import type { CardsFlowNode, CardsGraphModel } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import {
    buildStructuralPathSource,
    findShortestVisiblePath,
    type CardsPathEdgeOption,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsPathFinder'
import {
    buildCardsKnowledgeSearchResults,
    getCardsKnowledgeSearchBudgetState,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeSearch'
import {
    cardsKnowledgeLayoutCacheKey,
    createCardsKnowledgeLayoutMemo,
    getCardsKnowledgeLayoutBudgetState,
    layoutCardsKnowledgeGraph,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeForceLayout'
import {
    createCardsKnowledgeGraph,
    type CardsKnowledgeEdge,
    type CardsKnowledgeNode,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import {
    createCardsDomainGraph,
    type CardsDomainFlowNode,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainGraph'
import {
    buildCardsDomainSearchResults,
    getCardsDomainSearchBudgetState,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainSearch'
import {
    CARDS_PERFORMANCE_BUDGETS,
    checkCardsGraphBudget,
    checkCardsSvgPixelBudget,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsPerformanceBudget'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('UA Cards performance budgets', () => {
    const locale = getCardsLocale('zh')

    it('keeps graph and SVG pixel budget boundaries explicit', () => {
        const budget = CARDS_PERFORMANCE_BUDGETS.svgExport

        expect(checkCardsGraphBudget({ nodes: budget.maxNodes, edges: budget.maxEdges }, budget)).toMatchObject({
            allowed: true,
            nodes: budget.maxNodes,
            edges: budget.maxEdges,
        })
        expect(checkCardsGraphBudget({ nodes: budget.maxNodes + 1, edges: budget.maxEdges }, budget)).toMatchObject({
            allowed: false,
            disabledReason: expect.stringContaining('SVG/PNG export disabled'),
        })
        expect(checkCardsSvgPixelBudget(4000, 4000)).toMatchObject({
            allowed: true,
            pixels: 16_000_000,
        })
        expect(checkCardsSvgPixelBudget(4001, 4000)).toMatchObject({
            allowed: false,
            disabledReason: expect.stringContaining('pixel budget'),
        })
    })

    it('disables PathFinder sources above budget and stops BFS at explicit limits', () => {
        const oversizedNodes = Array.from(
            { length: CARDS_PERFORMANCE_BUDGETS.pathSource.maxNodes + 1 },
            (_, index) => flowNode(`node-${index}`),
        )
        const source = buildStructuralPathSource(oversizedNodes, [], locale)

        expect(source).toMatchObject({
            mode: 'structural',
            nodes: [],
            edges: [],
            disabledReason: expect.stringContaining('Path finder disabled'),
        })

        const chain: CardsPathEdgeOption[] = [
            { id: 'edge-a-b', source: 'a', target: 'b' },
            { id: 'edge-b-c', source: 'b', target: 'c' },
            { id: 'edge-c-d', source: 'c', target: 'd' },
        ]
        expect(findShortestVisiblePath(chain, 'a', 'd', 'structural', { maxVisitedNodes: 8, maxEdges: 8 })).toEqual({
            source: 'structural',
            mode: 'structural',
            nodeIds: ['a', 'b', 'c', 'd'],
            edgeIds: ['edge-a-b', 'edge-b-c', 'edge-c-d'],
        })
        expect(findShortestVisiblePath(chain, 'a', 'd', 'structural', { maxVisitedNodes: 2, maxEdges: 8 })).toBeNull()
        expect(findShortestVisiblePath(chain, 'a', 'd', 'structural', { maxVisitedNodes: 8, maxEdges: 2 })).toBeNull()
    })

    it('fails search closed above knowledge and domain search budgets', () => {
        const knowledgeGraph = createCardsKnowledgeGraph(
            knowledgeNodes(CARDS_PERFORMANCE_BUDGETS.search.maxNodes + 1, 'Target Needle'),
            [],
        )
        expect(getCardsKnowledgeSearchBudgetState(knowledgeGraph)).toMatchObject({
            allowed: false,
            disabledReason: expect.stringContaining('Cards search disabled'),
        })
        expect(buildCardsKnowledgeSearchResults(knowledgeGraph, 'Target Needle', locale, 'semantic')).toEqual([])

        const domainGraph = createCardsDomainGraph(
            Array.from(
                { length: CARDS_PERFORMANCE_BUDGETS.search.maxNodes + 1 },
                (_, index) => domainNode(`domain-node-${index}`, index === 0 ? 'Target Needle' : `Domain ${index}`),
            ),
            [],
        )
        const domainSource = { graph: domainGraph, model: {} as CardsGraphModel, locale }

        expect(getCardsDomainSearchBudgetState(domainSource)).toMatchObject({
            allowed: false,
            disabledReason: expect.stringContaining('Cards search disabled'),
        })
        expect(buildCardsDomainSearchResults(domainSource, 'Target Needle', 'semantic')).toEqual([])
    })

    it('returns null for over-budget SVG/PNG export payloads', () => {
        const oversizedNodes = Array.from(
            { length: CARDS_PERFORMANCE_BUDGETS.svgExport.maxNodes + 1 },
            (_, index) => flowNode(`export-node-${index}`),
        )
        expect(buildCardsCleanSvg(oversizedNodes, [])).toBeNull()

        expect(buildCardsCleanSvg([
            flowNode('pixel-a', { x: 0, y: 0 }),
            flowNode('pixel-b', { x: 4100, y: 4100 }),
        ], [])).toBeNull()

        const knowledgeGraph = createCardsKnowledgeGraph(
            knowledgeNodes(CARDS_PERFORMANCE_BUDGETS.svgExport.maxNodes + 1),
            [],
        )
        const input = {
            source: 'knowledge' as const,
            structuralNodes: [],
            structuralEdges: [],
            knowledgeGraph,
            domainGraph: null,
        }

        expect(getCardsActiveGraphSvgBudgetState(input)).toMatchObject({
            allowed: false,
            disabledReason: expect.stringContaining('SVG/PNG export disabled'),
        })
        expect(buildCardsActiveGraphSvg(input)).toBeNull()
    })

    it('falls back deterministically when knowledge layout exceeds force budget', () => {
        const graph = createCardsKnowledgeGraph(
            knowledgeNodes(CARDS_PERFORMANCE_BUDGETS.knowledgeLayout.maxNodes + 1),
            [],
        )
        const result = layoutCardsKnowledgeGraph(graph, { width: 900, height: 620, seed: 41 })

        expect(getCardsKnowledgeLayoutBudgetState({ nodes: graph.stats.nodes, edges: graph.stats.edges }).allowed).toBe(false)
        expect(result.mode).toBe('fallback')
        expect(result.budget.allowed).toBe(false)
        expect(result.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y))).toBe(true)
    })

    it('memoizes knowledge layout by deterministic graph and option keys', () => {
        const graph = createCardsKnowledgeGraph([
            knowledgeNode('knowledge:b', 'Beta'),
            knowledgeNode('knowledge:a', 'Alpha'),
        ], [
            knowledgeEdge('knowledge-edge', 'knowledge:a', 'knowledge:b'),
        ])
        const sameGraphDifferentOrder = {
            nodes: graph.nodes.slice().reverse(),
            edges: graph.edges.slice().reverse(),
        }
        const options = { width: 900, height: 620, seed: 7, ticks: 90 }

        expect(cardsKnowledgeLayoutCacheKey(sameGraphDifferentOrder, options)).toBe(cardsKnowledgeLayoutCacheKey(graph, options))
        expect(cardsKnowledgeLayoutCacheKey(graph, { ...options, seed: 8 })).not.toBe(cardsKnowledgeLayoutCacheKey(graph, options))

        const memo = createCardsKnowledgeLayoutMemo({ maxEntries: 2 })
        const first = memo(graph, options)
        const second = memo(graph, options)
        const third = memo(graph, { ...options, seed: 8 })

        expect(second).toBe(first)
        expect(third).not.toBe(first)
        expect(memo.size()).toBe(2)
    })
})

function flowNode(id: string, position = { x: 0, y: 0 }): CardsFlowNode {
    return {
        id,
        type: 'cardsNode',
        position,
        width: 220,
        height: 112,
        data: {
            kind: 'file',
            label: id,
            subtitle: 'fixture.ts',
            detail: 'fixture detail',
            accent: '#d4a574',
            metric: 'fixture',
        },
    }
}

function knowledgeNodes(count: number, firstLabel = 'Node 0'): CardsKnowledgeNode[] {
    return Array.from({ length: count }, (_, index) => knowledgeNode(`knowledge:${index}`, index === 0 ? firstLabel : `Node ${index}`))
}

function knowledgeNode(id: string, label: string): CardsKnowledgeNode {
    return {
        id,
        sourceNodeId: id,
        kind: 'article',
        label,
        subtitle: 'article',
        detail: `${label} detail`,
        communityId: `community:${Number(id.split(':').pop() ?? 0) % 8}`,
        color: '#d4a574',
        degree: 0,
        inDegree: 0,
        outDegree: 0,
        radius: 12,
        tags: ['fixture'],
    }
}

function knowledgeEdge(id: string, source: string, target: string): CardsKnowledgeEdge {
    return {
        id,
        source,
        target,
        type: 'mentions',
        relType: 'MENTIONS',
        label: 'mentions',
        weight: 1,
        directed: true,
        visual: { stroke: '#d4a574', strokeWidth: 1, opacity: 0.5 },
    }
}

function domainNode(id: string, label: string): CardsDomainFlowNode {
    return {
        id,
        type: 'domain-card',
        position: { x: 0, y: 0 },
        data: {
            kind: 'domain',
            label,
            summary: `${label} summary`,
            metric: 'fixture',
            accent: '#d4a574',
            sourceNodeId: id,
        },
    }
}
