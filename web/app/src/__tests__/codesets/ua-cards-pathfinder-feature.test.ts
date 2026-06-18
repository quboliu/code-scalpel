import { describe, expect, it } from 'vitest'

import {
    findShortestVisiblePath,
    nodeOptionLabel,
    selectablePathNodes,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsPathFinder'
import type { CardsFlowEdge, CardsFlowNode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'

describe('cardsPathFinder', () => {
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
})

function edges(): CardsFlowEdge[] {
    return [
        edge('edge-a-b', 'a', 'b'),
        edge('edge-a-c', 'a', 'c'),
        edge('edge-b-d', 'b', 'd'),
        edge('edge-c-d', 'c', 'd'),
    ]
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
