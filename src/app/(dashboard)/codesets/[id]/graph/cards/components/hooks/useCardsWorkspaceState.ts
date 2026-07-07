import { useCallback, useState } from 'react'

import type { CardsMobileTab } from '../CardsMobileDashboardShell'
import type { CardsGraphIssue } from '../../lib/cardsModel'
import { appendCardsRuntimeIssues } from '../../lib/cardsRuntimeIssues'
import type { PathFinderRevealRequest } from '../../lib/cardsViewTypes'

export type CardsLayerContainerExpansionState = Record<string, string[]>

export function useCardsWorkspaceState() {
    const [mobileTab, setMobileTab] = useState<CardsMobileTab>('graph')
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
    const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null)
    const [showFunctionsInSymbolView, setShowFunctionsInSymbolView] = useState(true)
    const [pendingPathReveal, setPendingPathReveal] = useState<PathFinderRevealRequest | null>(null)
    const [runtimeIssues, setRuntimeIssues] = useState<CardsGraphIssue[]>([])
    const [expandedLayerContainerIdsByLayer, setExpandedLayerContainerIdsByLayer] = useState<CardsLayerContainerExpansionState>({})
    const [pendingContainerFocusId, setPendingContainerFocusId] = useState<string | null>(null)

    const toggleFocusedNode = useCallback((nodeId: string) => {
        setFocusedNodeId((current) => current === nodeId ? null : nodeId)
    }, [])

    const clearFocusedNode = useCallback(() => {
        setFocusedNodeId(null)
    }, [])

    const toggleFunctionsInSymbolView = useCallback(() => {
        setShowFunctionsInSymbolView((current) => !current)
    }, [])

    const clearPendingPathReveal = useCallback(() => {
        setPendingPathReveal(null)
    }, [])

    const appendRuntimeIssues = useCallback((issues: CardsGraphIssue[]) => {
        setRuntimeIssues((current) => appendCardsRuntimeIssues(current, issues))
    }, [])

    const clearPendingContainerFocus = useCallback(() => {
        setPendingContainerFocusId(null)
    }, [])

    return {
        mobileTab,
        setMobileTab,
        mobileDrawerOpen,
        setMobileDrawerOpen,
        focusedNodeId,
        toggleFocusedNode,
        clearFocusedNode,
        showFunctionsInSymbolView,
        toggleFunctionsInSymbolView,
        pendingPathReveal,
        setPendingPathReveal,
        clearPendingPathReveal,
        runtimeIssues,
        appendRuntimeIssues,
        expandedLayerContainerIdsByLayer,
        setExpandedLayerContainerIdsByLayer,
        pendingContainerFocusId,
        setPendingContainerFocusId,
        clearPendingContainerFocus,
    }
}
