import { useCallback, useEffect, useMemo, useState } from 'react'

import type { CardsDomainGraph } from '../../lib/cardsDomainGraph'
import type { CardsFlowEdge, CardsFlowNode } from '../../lib/cardsModel'
import type { CardsKnowledgeGraph } from '../../lib/cardsKnowledgeGraph'
import {
    buildDomainPathSource,
    buildKnowledgePathSource,
    buildStructuralPathSource,
    buildUnsupportedPathSource,
    resolveSelectedPathNodeId,
    type CardsPathSource,
} from '../../lib/cardsPathFinder'
import type { CardsLocale } from '../../lib/locales'
import type { CardsGraphViewMode, PathFinderResult, PathFinderRevealRequest } from '../../lib/cardsViewTypes'

export type CardsPathFinderSession = ReturnType<typeof useCardsPathFinder>

export type CardsPathFinderControllerOptions = {
    session: CardsPathFinderSession
    activeSource: CardsGraphViewMode
    locale: CardsLocale
    structuralNodes: CardsFlowNode[]
    structuralEdges: CardsFlowEdge[]
    knowledgeGraph: CardsKnowledgeGraph
    domainGraph?: CardsDomainGraph | null
    selectedNodeId: string | null
    focusedNodeId: string | null
    sliceKey: string
    changeGraphViewMode: (mode: CardsGraphViewMode) => void
    revealStructuralNode: (nodeId: string) => void
    revealProjectNode: (nodeId: string) => void
}

export function useCardsPathFinder(activeSource: CardsGraphViewMode = 'structural') {
    const [pathFinderOpen, setPathFinderOpen] = useState(false)
    const [pathFinderResultState, setPathFinderResultState] = useState<PathFinderResult | null>(null)
    const pathFinderResult = pathFinderResultState?.source === activeSource ? pathFinderResultState : null
    const pathFinderNodeIds = useMemo(() => new Set(pathFinderResult?.nodeIds ?? []), [pathFinderResult])
    const pathFinderEdgeIds = useMemo(() => new Set(pathFinderResult?.edgeIds ?? []), [pathFinderResult])

    useEffect(() => {
        setPathFinderResultState((current) => current?.source === activeSource ? current : null)
    }, [activeSource])

    const openPathFinder = useCallback(() => setPathFinderOpen(true), [])
    const closePathFinder = useCallback(() => {
        setPathFinderOpen(false)
        setPathFinderResultState(null)
    }, [])
    const resetPathFinder = useCallback(() => {
        setPathFinderResultState(null)
    }, [])
    const resetPathFinderView = useCallback(() => {
        setPathFinderResultState(null)
        setPathFinderOpen(false)
    }, [])
    const setPathFinderResult = useCallback((result: PathFinderResult | null) => {
        setPathFinderResultState(result?.source === activeSource ? result : null)
    }, [activeSource])

    return {
        pathFinderOpen,
        pathFinderResult,
        pathFinderNodeIds,
        pathFinderEdgeIds,
        openPathFinder,
        closePathFinder,
        resetPathFinder,
        resetPathFinderView,
        setPathFinderResult,
    }
}

export function useCardsPathFinderController({
    session,
    activeSource,
    locale,
    structuralNodes,
    structuralEdges,
    knowledgeGraph,
    domainGraph,
    selectedNodeId,
    focusedNodeId,
    sliceKey,
    changeGraphViewMode,
    revealStructuralNode,
    revealProjectNode,
}: CardsPathFinderControllerOptions) {
    const [pendingReveal, setPendingReveal] = useState<PathFinderRevealRequest | null>(null)
    const { resetPathFinderView } = session
    const pathFinderSource = useMemo<CardsPathSource>(() => {
        if (activeSource === 'knowledge') return buildKnowledgePathSource(knowledgeGraph, locale)
        if (activeSource === 'domain' && domainGraph) return buildDomainPathSource(domainGraph, locale)
        if (activeSource === 'domain') {
            return buildUnsupportedPathSource(
                'domain',
                locale.pathFinder.domainSource,
                locale.pathFinder.domainUnsupported,
            )
        }
        return buildStructuralPathSource(structuralNodes, structuralEdges, locale)
    }, [activeSource, domainGraph, knowledgeGraph, locale, structuralEdges, structuralNodes])

    const pathFinderSelectedNodeId = useMemo(
        () => resolveSelectedPathNodeId(pathFinderSource, selectedNodeId),
        [pathFinderSource, selectedNodeId],
    )

    useEffect(() => {
        resetPathFinderView()
    }, [activeSource, focusedNodeId, resetPathFinderView, sliceKey])

    const handlePathFinderReveal = useCallback((request: PathFinderRevealRequest) => {
        setPendingReveal(request)
        if (activeSource !== request.source) changeGraphViewMode(request.source)
    }, [activeSource, changeGraphViewMode])

    useEffect(() => {
        if (!pendingReveal || activeSource !== pendingReveal.source) return

        setPendingReveal(null)
        if (pendingReveal.source === 'structural') {
            revealStructuralNode(pendingReveal.nodeId)
            return
        }
        revealProjectNode(pendingReveal.nodeId)
    }, [activeSource, pendingReveal, revealProjectNode, revealStructuralNode])

    return {
        ...session,
        pathFinderSource,
        pathFinderSelectedNodeId,
        handlePathFinderReveal,
    }
}
