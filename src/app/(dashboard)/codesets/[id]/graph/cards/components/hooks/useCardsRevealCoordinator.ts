import { useCallback } from 'react'

import type { CardsDomainGraph } from '../../lib/cardsDomainGraph'
import type { CardsGraphModel, CardsSelection } from '../../lib/cardsModel'
import type { CardsKnowledgeGraph } from '../../lib/cardsKnowledgeGraph'
import type { CardsTourReference } from '../../lib/cardsTour'
import type { CardsDetailLevel } from '../../lib/cardsDetailLevel'
import { shouldPromoteRevealToSymbolDetailLevel } from '../../lib/cardsDetailLevel'
import type { CardsGraphViewMode, CardsSearchResult } from '../../lib/cardsViewTypes'

export type CardsRevealCoordinatorOptions = {
    model: CardsGraphModel
    graphViewMode: CardsGraphViewMode
    knowledgeGraph: CardsKnowledgeGraph
    domainGraph?: CardsDomainGraph | null
    applyDetailLevel: (level: CardsDetailLevel) => void
    expandLayerContainerForSelection: (selection: CardsSelection) => void
    revealSelection: (selection: CardsSelection, nodeId?: string) => void
    revealNode: (nodeId: string) => void
    focusProjectNode: (nodeId: string | null) => void
    closeSearch: () => void
}

export function useCardsRevealCoordinator({
    model,
    graphViewMode,
    knowledgeGraph,
    domainGraph,
    applyDetailLevel,
    expandLayerContainerForSelection,
    revealSelection,
    revealNode,
    focusProjectNode,
    closeSearch,
}: CardsRevealCoordinatorOptions) {
    const revealProjectNode = useCallback((nodeId: string | null) => {
        focusProjectNode(nodeId)
    }, [focusProjectNode])

    const revealKnowledgeNode = useCallback((nodeId: string) => {
        focusProjectNode(nodeId)
    }, [focusProjectNode])

    const revealDomainNode = useCallback((nodeId: string) => {
        focusProjectNode(nodeId)
    }, [focusProjectNode])

    const revealSelectionWithDetail = useCallback((selection: CardsSelection, nodeId = selection.nodeId) => {
        if (shouldPromoteRevealToSymbolDetailLevel(selection)) applyDetailLevel('symbol')
        expandLayerContainerForSelection(selection)
        revealSelection(selection, nodeId)
    }, [applyDetailLevel, expandLayerContainerForSelection, revealSelection])

    const revealNodeWithDetail = useCallback((nodeId: string) => {
        const selection = model.nodeToSelection.get(nodeId)
        if (selection) {
            revealSelectionWithDetail(selection, nodeId)
            return
        }
        revealNode(nodeId)
    }, [model.nodeToSelection, revealNode, revealSelectionWithDetail])

    const revealTourReference = useCallback((reference: CardsTourReference) => {
        if (reference.source !== graphViewMode) return
        if (reference.source === 'structural') {
            revealNodeWithDetail(reference.nodeId)
            return
        }
        if (reference.source === 'knowledge') {
            if (knowledgeGraph.nodeById.has(reference.nodeId)) focusProjectNode(reference.nodeId)
            return
        }
        if (domainGraph?.nodeById.has(reference.nodeId)) focusProjectNode(reference.nodeId)
    }, [domainGraph, focusProjectNode, graphViewMode, knowledgeGraph.nodeById, revealNodeWithDetail])

    const revealSearchResult = useCallback((result: CardsSearchResult) => {
        if (result.selection) {
            revealSelectionWithDetail(result.selection, result.nodeId)
        } else if (result.scope === 'knowledge') {
            focusProjectNode(result.revealNodeId ?? result.nodeId)
        } else if (result.scope === 'domain') {
            const revealNodeId = result.revealNodeId ?? result.nodeId
            if (domainGraph?.nodeById.has(revealNodeId)) {
                focusProjectNode(revealNodeId)
            } else {
                revealNodeWithDetail(revealNodeId)
            }
        }
        closeSearch()
    }, [closeSearch, domainGraph, focusProjectNode, revealNodeWithDetail, revealSelectionWithDetail])

    return {
        revealProjectNode,
        revealKnowledgeNode,
        revealDomainNode,
        revealSelectionWithDetail,
        revealNodeWithDetail,
        revealTourReference,
        revealSearchResult,
    }
}
