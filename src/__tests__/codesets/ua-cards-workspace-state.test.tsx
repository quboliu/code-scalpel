import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useCardsWorkspaceState } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsWorkspaceState'
import type { CardsGraphIssue } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import type { PathFinderRevealRequest } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes'

describe('useCardsWorkspaceState', () => {
    it('starts with the workspace defaults used by CardsGraphView', () => {
        const { result } = renderHook(() => useCardsWorkspaceState())

        expect(result.current.mobileTab).toBe('graph')
        expect(result.current.mobileDrawerOpen).toBe(false)
        expect(result.current.focusedNodeId).toBeNull()
        expect(result.current.showFunctionsInSymbolView).toBe(true)
        expect(result.current.pendingPathReveal).toBeNull()
        expect(result.current.runtimeIssues).toEqual([])
        expect(result.current.expandedLayerContainerIdsByLayer).toEqual({})
        expect(result.current.pendingContainerFocusId).toBeNull()
    })

    it('updates mobile chrome state through the exposed setters', () => {
        const { result } = renderHook(() => useCardsWorkspaceState())

        act(() => {
            result.current.setMobileTab('info')
            result.current.setMobileDrawerOpen(true)
        })

        expect(result.current.mobileTab).toBe('info')
        expect(result.current.mobileDrawerOpen).toBe(true)
    })

    it('toggles focused node state and clears it explicitly', () => {
        const { result } = renderHook(() => useCardsWorkspaceState())

        act(() => result.current.toggleFocusedNode('node:a'))
        expect(result.current.focusedNodeId).toBe('node:a')

        act(() => result.current.toggleFocusedNode('node:a'))
        expect(result.current.focusedNodeId).toBeNull()

        act(() => result.current.toggleFocusedNode('node:b'))
        expect(result.current.focusedNodeId).toBe('node:b')

        act(() => result.current.clearFocusedNode())
        expect(result.current.focusedNodeId).toBeNull()
    })

    it('toggles function symbols in symbol detail view', () => {
        const { result } = renderHook(() => useCardsWorkspaceState())

        act(() => result.current.toggleFunctionsInSymbolView())
        expect(result.current.showFunctionsInSymbolView).toBe(false)

        act(() => result.current.toggleFunctionsInSymbolView())
        expect(result.current.showFunctionsInSymbolView).toBe(true)
    })

    it('tracks and clears pending path reveal requests', () => {
        const { result } = renderHook(() => useCardsWorkspaceState())
        const reveal: PathFinderRevealRequest = {
            source: 'knowledge',
            nodeId: 'knowledge:topic',
        }

        act(() => result.current.setPendingPathReveal(reveal))
        expect(result.current.pendingPathReveal).toEqual(reveal)

        act(() => result.current.clearPendingPathReveal())
        expect(result.current.pendingPathReveal).toBeNull()
    })

    it('deduplicates appended runtime issues', () => {
        const { result } = renderHook(() => useCardsWorkspaceState())
        const fatalIssue: CardsGraphIssue = {
            level: 'fatal',
            category: 'cards-domain-elk-layout-failed',
            message: 'Cards domain detail layout failed; fallback positions were used.',
        }
        const correctedIssue: CardsGraphIssue = {
            level: 'auto-corrected',
            category: 'elk-missing-dimensions',
            message: 'Fallback dimensions were used.',
        }

        act(() => result.current.appendRuntimeIssues([fatalIssue]))
        act(() => result.current.appendRuntimeIssues([fatalIssue, correctedIssue]))

        expect(result.current.runtimeIssues).toEqual([fatalIssue, correctedIssue])
    })

    it('tracks layer container expansion and clears pending container focus', () => {
        const { result } = renderHook(() => useCardsWorkspaceState())

        act(() => {
            result.current.setExpandedLayerContainerIdsByLayer({
                'layer:runtime': ['container:api', 'container:workers'],
            })
            result.current.setPendingContainerFocusId('container:api')
        })

        expect(result.current.expandedLayerContainerIdsByLayer).toEqual({
            'layer:runtime': ['container:api', 'container:workers'],
        })
        expect(result.current.pendingContainerFocusId).toBe('container:api')

        act(() => result.current.clearPendingContainerFocus())
        expect(result.current.pendingContainerFocusId).toBeNull()
    })
})
