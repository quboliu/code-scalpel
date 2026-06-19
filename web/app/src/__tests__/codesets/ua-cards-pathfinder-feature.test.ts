import { describe, expect, it } from 'vitest'

import {
    buildDomainPathSource,
    buildKnowledgePathSource,
    buildStructuralPathSource,
    buildUnsupportedPathSource,
    findShortestVisiblePath,
    nodeOptionLabel,
    selectablePathNodes,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsPathFinder'
import type { CardsFlowEdge, CardsFlowNode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { createCardsDomainGraph, type CardsDomainFlowEdge, type CardsDomainFlowNode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainGraph'
import { createCardsKnowledgeGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('cardsPathFinder', () => {
    const locale = getCardsLocale('zh')

    it('finds the shortest visible path and preserves edge order', () => {
        expect(findShortestVisiblePath(edges(), 'a', 'd')).toEqual({
            nodeIds: ['a', 'b', 'd'],
            edgeIds: ['edge-a-b', 'edge-b-d'],
        })
    })

    it('traverses edges in both directions like UA path finder', () => {
        expect(findShortestVisiblePath(edges(), 'd', 'a')).toEqual({
            nodeIds: ['d', 'b', 'a'],
            edgeIds: ['edge-b-d', 'edge-a-b'],
        })
    })

    it('returns null when no path can be found or endpoints are invalid', () => {
        expect(findShortestVisiblePath(edges(), 'a', 'missing')).toBeNull()
        expect(findShortestVisiblePath(edges(), 'a', 'a')).toBeNull()
        expect(findShortestVisiblePath([], 'a', 'd')).toBeNull()
    })

    it('builds selectable node labels and excludes hidden nodes', () => {
        const selectable = selectablePathNodes(nodes())

        expect(selectable.map((node) => node.id)).toEqual(['symbol', 'file', 'pkg'])
        expect(nodeOptionLabel(selectable[0])).toBe('Analyze (analyzer.ts) · 42 loc')
        expect(nodeOptionLabel(selectable[1])).toBe('analyzer.ts (file) · pkg/runtime/analyzer.ts')
    })

    it('builds a structural path source from visible ReactFlow nodes', () => {
        const source = buildStructuralPathSource(nodes(), [
            edge('edge-file-symbol', 'file', 'symbol'),
            edge('edge-hidden-file', 'hidden', 'file'),
        ], locale)

        expect(source.mode).toBe('structural')
        expect(source.label).toBe(locale.pathFinder.structuralSource)
        expect(source.nodes.map((node) => node.id)).toEqual(['symbol', 'file', 'pkg'])
        expect(source.edges).toEqual([{ id: 'edge-file-symbol', source: 'file', target: 'symbol' }])
    })

    it('builds a knowledge path source from the active KnowledgeGraph', () => {
        const graph = createCardsKnowledgeGraph([
            knowledgeNode('knowledge:file', 'article', 'analyzer.ts', 'pkg/runtime/analyzer.ts'),
            knowledgeNode('knowledge:symbol', 'entity', 'Analyze', '42 loc'),
        ], [{
            id: 'knowledge-edge',
            source: 'knowledge:file',
            target: 'knowledge:symbol',
            type: 'mentions',
            relType: 'CALLS',
            label: 'mentions',
            weight: 1,
            directed: true,
            visual: { stroke: '#d4a574', strokeWidth: 1, opacity: 0.5 },
        }])

        const source = buildKnowledgePathSource(graph, locale)

        expect(source.mode).toBe('knowledge')
        expect(source.label).toBe(locale.pathFinder.knowledgeSource)
        expect(source.nodes.map((node) => node.id)).toEqual(['knowledge:symbol', 'knowledge:file'])
        expect(source.edges).toEqual([{ id: 'knowledge-edge', source: 'knowledge:file', target: 'knowledge:symbol' }])
        expect(findShortestVisiblePath(source.edges, 'knowledge:symbol', 'knowledge:file')).toEqual({
            nodeIds: ['knowledge:symbol', 'knowledge:file'],
            edgeIds: ['knowledge-edge'],
        })
    })

    it('builds a domain path source from the active DomainGraph', () => {
        const graph = createCardsDomainGraph([
            domainNode('domain:runtime', 'domain', 'Runtime', '2 flows'),
            domainNode('flow:runtime', 'flow', 'Runtime flow', '1 step'),
            domainNode('step:analyzer', 'step', 'analyzer.ts', '2 symbols'),
        ], [
            domainEdge('domain-edge', 'domain:runtime', 'flow:runtime'),
            domainEdge('flow-edge', 'flow:runtime', 'step:analyzer'),
        ])

        const source = buildDomainPathSource(graph, locale)

        expect(source.mode).toBe('domain')
        expect(source.label).toBe(locale.pathFinder.domainSource)
        expect(source.nodes.map((nodeItem) => nodeItem.id)).toEqual(['step:analyzer', 'domain:runtime', 'flow:runtime'])
        expect(source.edges).toEqual([
            { id: 'domain-edge', source: 'domain:runtime', target: 'flow:runtime' },
            { id: 'flow-edge', source: 'flow:runtime', target: 'step:analyzer' },
        ])
        expect(findShortestVisiblePath(source.edges, 'domain:runtime', 'step:analyzer')).toEqual({
            nodeIds: ['domain:runtime', 'flow:runtime', 'step:analyzer'],
            edgeIds: ['domain-edge', 'flow-edge'],
        })
    })

    it('returns an explicit unsupported source for domain mode', () => {
        const source = buildUnsupportedPathSource('domain', locale.pathFinder.domainSource, locale.pathFinder.domainUnsupported)

        expect(source).toMatchObject({
            mode: 'domain',
            label: locale.pathFinder.domainSource,
            nodes: [],
            edges: [],
            disabledReason: locale.pathFinder.domainUnsupported,
        })
    })
})

function edges(): CardsFlowEdge[] {
    return [
        edge('edge-a-b', 'a', 'b'),
        edge('edge-a-c', 'a', 'c'),
        edge('edge-b-d', 'b', 'd'),
        edge('edge-c-d', 'c', 'd'),
    ]
}

function knowledgeNode(
    id: string,
    kind: 'article' | 'entity',
    label: string,
    detail: string,
) {
    return {
        id,
        sourceNodeId: id,
        kind,
        label,
        subtitle: kind,
        detail,
        communityId: 'runtime',
        color: '#d4a574',
        degree: 1,
        inDegree: 0,
        outDegree: 0,
        radius: 18,
    }
}

function domainNode(
    id: string,
    kind: CardsDomainFlowNode['data']['kind'],
    label: string,
    metric: string,
): CardsDomainFlowNode {
    return {
        id,
        type: `${kind}-card`,
        position: { x: 0, y: 0 },
        data: {
            kind,
            label,
            summary: `${label} summary`,
            metric,
            accent: '#d4a574',
            sourceNodeId: id,
        },
    }
}

function domainEdge(id: string, source: string, target: string): CardsDomainFlowEdge {
    return {
        id,
        source,
        target,
        data: {
            relType: 'flow_step',
        },
    }
}

function edge(id: string, source: string, target: string): CardsFlowEdge {
    return {
        id,
        source,
        target,
        data: {
            kind: 'relation',
            relType: 'calls',
            sourceEntity: source,
            targetEntity: target,
        },
    }
}

function nodes(): CardsFlowNode[] {
    return [
        node('hidden', 'Hidden', 'package', { hidden: true }),
        node('pkg', 'Runtime', 'package', { detail: '4 files' }),
        node('file', 'analyzer.ts', 'file', { subtitle: 'pkg/runtime/analyzer.ts' }),
        node('symbol', 'Analyze', 'symbol', { subtitle: 'analyzer.ts', detail: '42 loc' }),
    ]
}

function node(
    id: string,
    label: string,
    kind: CardsFlowNode['data']['kind'],
    options: Partial<CardsFlowNode> & { subtitle?: string; detail?: string } = {},
): CardsFlowNode {
    return {
        id,
        position: { x: 0, y: 0 },
        hidden: options.hidden,
        data: {
            kind,
            label,
            subtitle: options.subtitle ?? '',
            detail: options.detail ?? '',
            accent: '#d4a574',
            metric: '',
        },
    }
}
