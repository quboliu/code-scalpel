import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsPathFinderModal } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsPathFinderModal'
import {
    useCardsPathFinder,
    useCardsPathFinderController,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsPathFinder'
import type { CardsPathSource } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsPathFinder'
import type {
    CardsFlowEdge,
    CardsFlowNode,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import type {
    CardsKnowledgeEdge,
    CardsKnowledgeGraph,
    CardsKnowledgeNode,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import type { CardsGraphViewMode, PathFinderResult } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes'
import { getCardsLocale } from './helpers/cardsLocale'

describe('Cards PathFinder source-aware contract', () => {
    const locale = getCardsLocale('en')

    it('clears path highlights when the active source no longer matches the result source', () => {
        const { result, rerender } = renderHook(
            ({ activeSource }: { activeSource: CardsGraphViewMode }) => useCardsPathFinder(activeSource),
            { initialProps: { activeSource: 'structural' as CardsGraphViewMode } },
        )

        act(() => {
            result.current.setPathFinderResult(pathResult('structural'))
        })

        expect(result.current.pathFinderResult?.source).toBe('structural')
        expect(Array.from(result.current.pathFinderNodeIds)).toEqual(['structural:a', 'structural:b'])
        expect(Array.from(result.current.pathFinderEdgeIds)).toEqual(['structural-edge'])

        rerender({ activeSource: 'knowledge' })

        expect(result.current.pathFinderResult).toBeNull()
        expect(result.current.pathFinderNodeIds.size).toBe(0)
        expect(result.current.pathFinderEdgeIds.size).toBe(0)
    })

    it('rejects a result for a different source instead of exposing stale highlights', () => {
        const { result } = renderHook(() => useCardsPathFinder('domain'))

        act(() => {
            result.current.setPathFinderResult(pathResult('knowledge'))
        })

        expect(result.current.pathFinderResult).toBeNull()
        expect(result.current.pathFinderNodeIds.size).toBe(0)
        expect(result.current.pathFinderEdgeIds.size).toBe(0)
    })

    it('builds the current source and selected path node through the controller', () => {
        const { result } = renderHook(() => usePathFinderControllerFixture('structural', {
            selectedNodeId: 'structural:a',
        }))

        expect(result.current.pathFinderSource.mode).toBe('structural')
        expect(result.current.pathFinderSource.nodes.map((node) => node.id)).toEqual(['structural:a', 'structural:b'])
        expect(result.current.pathFinderSelectedNodeId).toBe('structural:a')
    })

    it('closes the controller session when the focused node key changes', async () => {
        const { result, rerender } = renderHook(
            ({ focusedNodeId }: { focusedNodeId: string | null }) => usePathFinderControllerFixture('structural', { focusedNodeId }),
            { initialProps: { focusedNodeId: null as string | null } },
        )

        act(() => result.current.openPathFinder())
        expect(result.current.pathFinderOpen).toBe(true)

        rerender({ focusedNodeId: 'structural:a' })

        await waitFor(() => expect(result.current.pathFinderOpen).toBe(false))
    })

    it('queues cross-source reveal until the target source becomes active', async () => {
        const changeGraphViewMode = vi.fn()
        const revealProjectNode = vi.fn()
        const { result, rerender } = renderHook(
            ({ activeSource }: { activeSource: CardsGraphViewMode }) => usePathFinderControllerFixture(activeSource, {
                changeGraphViewMode,
                revealProjectNode,
            }),
            { initialProps: { activeSource: 'structural' as CardsGraphViewMode } },
        )

        act(() => result.current.handlePathFinderReveal({ source: 'knowledge', nodeId: 'knowledge:b' }))

        expect(changeGraphViewMode).toHaveBeenCalledWith('knowledge')
        expect(revealProjectNode).not.toHaveBeenCalled()

        rerender({ activeSource: 'knowledge' })

        await waitFor(() => expect(revealProjectNode).toHaveBeenCalledWith('knowledge:b'))
    })

    it('returns source and node id when revealing a path result step', () => {
        const onClose = vi.fn()
        const onReveal = vi.fn()
        const onResult = vi.fn()

        render(
            <CardsPathFinderModal
                source={pathSource('knowledge')}
                locale={locale}
                selectedNodeId="knowledge:a"
                onClose={onClose}
                onReveal={onReveal}
                onResult={onResult}
            />,
        )

        fireEvent.change(screen.getByTestId('ua-cards-path-to'), { target: { value: 'knowledge:b' } })
        fireEvent.click(screen.getByTestId('ua-cards-path-find'))

        expect(onResult).toHaveBeenLastCalledWith({
            source: 'knowledge',
            mode: 'knowledge',
            nodeIds: ['knowledge:a', 'knowledge:b'],
            edgeIds: ['knowledge-edge'],
        })

        fireEvent.click(screen.getByText('Knowledge B'))

        expect(onReveal).toHaveBeenCalledWith({ source: 'knowledge', nodeId: 'knowledge:b' })
        expect(onClose).toHaveBeenCalledTimes(1)
    })
})

function pathResult(source: CardsGraphViewMode): PathFinderResult {
    return {
        source,
        mode: source,
        nodeIds: [`${source}:a`, `${source}:b`],
        edgeIds: [`${source}-edge`],
    }
}

function usePathFinderControllerFixture(
    activeSource: CardsGraphViewMode,
    overrides: {
        selectedNodeId?: string | null
        focusedNodeId?: string | null
        sliceKey?: string
        changeGraphViewMode?: (mode: CardsGraphViewMode) => void
        revealStructuralNode?: (nodeId: string) => void
        revealProjectNode?: (nodeId: string) => void
    } = {},
) {
    const session = useCardsPathFinder(activeSource)
    return useCardsPathFinderController({
        session,
        activeSource,
        locale: getCardsLocale('en'),
        structuralNodes: structuralNodesFixture(),
        structuralEdges: [pathEdge('structural-edge', 'structural:a', 'structural:b')],
        knowledgeGraph: knowledgeGraphFixture(),
        domainGraph: null,
        selectedNodeId: overrides.selectedNodeId ?? null,
        focusedNodeId: overrides.focusedNodeId ?? null,
        sliceKey: overrides.sliceKey ?? 'slice:a',
        changeGraphViewMode: overrides.changeGraphViewMode ?? vi.fn(),
        revealStructuralNode: overrides.revealStructuralNode ?? vi.fn(),
        revealProjectNode: overrides.revealProjectNode ?? vi.fn(),
    })
}

function pathSource(mode: CardsGraphViewMode): CardsPathSource {
    return {
        mode,
        label: `${mode} source`,
        nodes: [
            {
                id: `${mode}:a`,
                sourceNodeId: `${mode}:a`,
                label: mode === 'knowledge' ? 'Knowledge A' : 'A',
                kindLabel: 'node',
                detail: '',
            },
            {
                id: `${mode}:b`,
                sourceNodeId: `${mode}:b`,
                label: mode === 'knowledge' ? 'Knowledge B' : 'B',
                kindLabel: 'node',
                detail: '',
            },
        ],
        edges: [{ id: `${mode}-edge`, source: `${mode}:a`, target: `${mode}:b` }],
    }
}

function structuralNodesFixture(): CardsFlowNode[] {
    return [
        structuralNode('structural:a', 'Structural A'),
        structuralNode('structural:b', 'Structural B'),
    ]
}

function structuralNode(id: string, label: string): CardsFlowNode {
    return {
        id,
        type: 'package-card',
        position: { x: 0, y: 0 },
        data: {
            kind: 'package',
            label,
            subtitle: '',
            detail: '',
            accent: '#4f46e5',
            metric: '',
        },
    }
}

function pathEdge(id: string, source: string, target: string): CardsFlowEdge {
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

function knowledgeGraphFixture(): CardsKnowledgeGraph {
    const nodes = [
        knowledgeNode('knowledge:a', 'Knowledge A'),
        knowledgeNode('knowledge:b', 'Knowledge B'),
    ]
    const edges: CardsKnowledgeEdge[] = [{
        id: 'knowledge-edge',
        source: 'knowledge:a',
        target: 'knowledge:b',
        type: 'related',
        relType: 'RELATED',
        label: 'related',
        weight: 1,
        directed: false,
        visual: {
            stroke: '#4f46e5',
            strokeWidth: 1,
            opacity: 1,
        },
    }]
    return {
        nodes,
        edges,
        nodeById: new Map(nodes.map((node) => [node.id, node])),
        adjacencyByNode: new Map([
            ['knowledge:a', new Set(['knowledge:b'])],
            ['knowledge:b', new Set(['knowledge:a'])],
        ]),
        edgeIdsByNode: new Map([
            ['knowledge:a', new Set(['knowledge-edge'])],
            ['knowledge:b', new Set(['knowledge-edge'])],
        ]),
        communityIds: ['test'],
        tour: [],
        stats: {
            nodes: nodes.length,
            edges: edges.length,
            communities: 1,
        },
    }
}

function knowledgeNode(id: string, label: string): CardsKnowledgeNode {
    return {
        id,
        sourceNodeId: id,
        kind: 'topic',
        label,
        subtitle: '',
        detail: '',
        communityId: 'test',
        color: '#4f46e5',
        degree: 1,
        inDegree: 0,
        outDegree: 1,
        radius: 24,
    }
}
