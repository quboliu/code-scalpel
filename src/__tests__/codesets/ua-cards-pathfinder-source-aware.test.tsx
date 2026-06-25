import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsPathFinderModal } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsPathFinderModal'
import { useCardsPathFinder } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsPathFinder'
import type { CardsPathSource } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsPathFinder'
import type { CardsGraphViewMode, PathFinderResult } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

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
