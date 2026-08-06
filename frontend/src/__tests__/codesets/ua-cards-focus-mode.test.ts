import { describe, expect, it } from 'vitest'

import type { CardsFlowEdge, CardsFlowNode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { focusVisibleGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph'

describe('UA Cards focus mode', () => {
    it('narrows the visible graph to the focused node and its one-hop neighbors', () => {
        const nodes = ['a', 'b', 'c', 'd'].map(nodeFixture)
        const edges = [
            edgeFixture('a-b', 'a', 'b'),
            edgeFixture('b-c', 'b', 'c'),
            edgeFixture('c-d', 'c', 'd'),
        ]

        const focused = focusVisibleGraph(nodes, edges, 'b')

        expect(focused.focusedNodeVisible).toBe(true)
        expect(focused.nodes.filter((node) => !node.hidden).map((node) => node.id)).toEqual(['a', 'b', 'c'])
        expect(focused.edges.map((edge) => edge.id)).toEqual(['a-b', 'b-c'])
    })

    it('does not resurrect nodes that were already hidden by filters', () => {
        const nodes = [
            nodeFixture('a'),
            nodeFixture('b'),
            { ...nodeFixture('c'), hidden: true },
        ]
        const edges = [
            edgeFixture('a-b', 'a', 'b'),
            edgeFixture('b-c', 'b', 'c'),
        ]

        const focused = focusVisibleGraph(nodes, edges, 'b')

        expect(focused.nodes.filter((node) => !node.hidden).map((node) => node.id)).toEqual(['a', 'b'])
        expect(focused.edges.map((edge) => edge.id)).toEqual(['a-b'])
    })

    it('reports an invisible focus node without returning unrelated nodes', () => {
        const nodes = [nodeFixture('a'), nodeFixture('b')]
        const edges = [edgeFixture('a-b', 'a', 'b')]

        const focused = focusVisibleGraph(nodes, edges, 'missing')

        expect(focused.focusedNodeVisible).toBe(false)
        expect(focused.nodes.map((node) => node.id)).toEqual(['a', 'b'])
        expect(focused.edges.map((edge) => edge.id)).toEqual(['a-b'])
    })
})

function nodeFixture(id: string): CardsFlowNode {
    return {
        id,
        type: 'symbol-card',
        position: { x: 0, y: 0 },
        data: {
            kind: 'symbol',
            label: id,
            subtitle: '',
            detail: '',
            accent: '#d4a574',
            metric: '',
        },
    }
}

function edgeFixture(id: string, source: string, target: string): CardsFlowEdge {
    return {
        id,
        source,
        target,
        data: {
            kind: 'relation',
            relType: 'CALLS',
            sourceEntity: source,
            targetEntity: target,
        },
    }
}
