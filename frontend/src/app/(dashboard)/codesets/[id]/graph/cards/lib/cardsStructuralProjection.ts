import type { CardsLocale } from './locales'
import type { CardsFlowEdge, CardsFlowNode, CardsGraphModel } from './cardsModel'
import type { CardsFilterState } from './cardsViewTypes'
import { isFunctionSymbolKind } from './cardsDetailLevel'
import { localizedNodeData } from './cardsNodeLocalization'
import {
    buildAdjacency,
    buildVisibleEdges,
    decorateEdge,
    expandedSymbolPosition,
    focusVisibleGraph,
    isEdgeAllowedByFilters,
    isNodeAllowedByFilters,
    isNodeVisibleInPackageDetail,
    localSelectedEdges,
    localSelectedNodes,
} from './cardsVisibleGraph'

export type CardsStructuralProjectionOptions = {
    model: CardsGraphModel
    locale: CardsLocale
    visibleNodes: CardsFlowNode[]
    visibleEdges: CardsFlowEdge[]
    filters: CardsFilterState
    activePackageId: string | null
    detailExpandedFileIds: Set<string>
    showFunctionsInSymbolView: boolean
    containerSearchHitCounts: Map<string, number>
    focusedNodeId: string | null
    selectedNodeId: string | null
    normalizedQuery: string
    searchHitIds: Set<string>
    pathNodeIds: Set<string>
    pathEdgeIds: Set<string>
    tourHighlightedNodeIds: Set<string>
    diffMode: boolean
    changedNodeIds: Set<string>
    affectedNodeIds: Set<string>
}

export type CardsStructuralBaseProjectionOptions = {
    model: CardsGraphModel
    locale: CardsLocale
    visibleNodes: CardsFlowNode[]
    visibleEdges: CardsFlowEdge[]
    filters: CardsFilterState
    activePackageId: string | null
    detailExpandedFileIds: Set<string>
    showFunctionsInSymbolView: boolean
    containerSearchHitCounts: Map<string, number>
    focusedNodeId: string | null
}

export type CardsStructuralDecorationOptions = {
    base: CardsStructuralBaseProjection
    selectedNodeId: string | null
    normalizedQuery: string
    searchHitIds: Set<string>
    pathNodeIds: Set<string>
    pathEdgeIds: Set<string>
    tourHighlightedNodeIds: Set<string>
    diffMode: boolean
    changedNodeIds: Set<string>
    affectedNodeIds: Set<string>
}

export type CardsStructuralBaseProjection = {
    visibleNodeIds: Set<string>
    focusedNodeVisible: boolean
    viewNodes: CardsFlowNode[]
    viewEdges: CardsFlowEdge[]
    pathFinderCandidates: CardsFlowNode[]
}

export type CardsStructuralDecoration = {
    nodes: CardsFlowNode[]
    edges: CardsFlowEdge[]
    selectedEdgeCount: number
}

export type CardsStructuralProjection = CardsStructuralBaseProjection & CardsStructuralDecoration

export function buildCardsStructuralBaseProjection({
    model,
    locale,
    visibleNodes,
    visibleEdges,
    filters,
    activePackageId,
    detailExpandedFileIds,
    showFunctionsInSymbolView,
    containerSearchHitCounts,
    focusedNodeId,
}: CardsStructuralBaseProjectionOptions): CardsStructuralBaseProjection {
    const graphNodeById = new Map(visibleNodes.map((node) => [node.id, node]))
    const baseNodes = visibleNodes.map((node) => {
        const selection = model.nodeToSelection.get(node.id)
        const visibleByFilter = isNodeAllowedByFilters(node, selection, filters, model)
        const visibleByContainer = isNodeVisibleInPackageDetail(node, selection, !!activePackageId, detailExpandedFileIds)
        const hiddenByFnToggle = !showFunctionsInSymbolView
            && node.data.kind === 'symbol'
            && selection?.kind === 'symbol'
            && isFunctionSymbolKind(selection.symbol.kind)
        const isExpandedFile = selection?.kind === 'file' && detailExpandedFileIds.has(selection.file.id)
        const isExpanded = node.data.kind === 'container' ? Boolean(node.data.isExpanded) : isExpandedFile
        const searchHitCount = containerSearchHitCounts.get(node.id) ?? 0
        const position = selection?.kind === 'symbol' && selection.file && detailExpandedFileIds.has(selection.file.id)
            ? expandedSymbolPosition(selection.symbol, selection.file, graphNodeById.get(selection.file.nodeId))
            : node.position

        return {
            ...node,
            position,
            hidden: !visibleByFilter || !visibleByContainer || hiddenByFnToggle,
            selected: false,
            data: {
                ...localizedNodeData(node, selection, locale, {
                    isExpanded,
                    isPackageDetail: !!activePackageId,
                }),
                isExpanded,
                isSelected: false,
                isNeighbor: false,
                isSearchHit: false,
                isPathHit: false,
                isTourHit: false,
                isDiffChanged: false,
                isDiffAffected: false,
                isDimmed: false,
                searchHitCount,
            },
        } satisfies CardsFlowNode
    })

    const visibleNodeIds = new Set(baseNodes.filter((node) => !node.hidden).map((node) => node.id))
    const edgeFilteredGraphEdges = visibleEdges.filter((edge) => isEdgeAllowedByFilters(edge, filters))
    const displayGraphEdges = buildVisibleEdges(edgeFilteredGraphEdges, model, detailExpandedFileIds, visibleNodeIds, !!activePackageId)
    const focusedGraph = focusVisibleGraph(baseNodes, displayGraphEdges, focusedNodeId)
    const viewNodes = focusedGraph.nodes
    const viewEdges = focusedGraph.edges
    return {
        visibleNodeIds,
        focusedNodeVisible: focusedGraph.focusedNodeVisible,
        viewNodes,
        viewEdges,
        pathFinderCandidates: viewNodes.filter((node) => !node.hidden),
    }
}

export function decorateCardsStructuralProjection({
    base,
    selectedNodeId,
    normalizedQuery,
    searchHitIds,
    pathNodeIds,
    pathEdgeIds,
    tourHighlightedNodeIds,
    diffMode,
    changedNodeIds,
    affectedNodeIds,
}: CardsStructuralDecorationOptions): CardsStructuralDecoration {
    const localAdjacency = buildAdjacency(base.viewEdges)
    const selectionNodes = localSelectedNodes(localAdjacency.neighborsByNode, selectedNodeId)
    const selectionEdges = localSelectedEdges(localAdjacency.edgeIdsByNode, selectedNodeId)
    const hasSelection = !!selectedNodeId
    const hasSearch = normalizedQuery.length > 0

    return {
        nodes: base.viewNodes.map((node) => {
            const kind = node.data.kind
            const isSelected = node.id === selectedNodeId
            const isNeighbor = !isSelected && selectionNodes.has(node.id)
            const isSearchHit = hasSearch && searchHitIds.has(node.id)
            const isPathHit = pathNodeIds.has(node.id)
            const isTourHit = tourHighlightedNodeIds.has(node.id)
            const isDiffChanged = diffMode && changedNodeIds.has(node.id)
            const isDiffAffected = diffMode && !isDiffChanged && affectedNodeIds.has(node.id)
            const isSearchDimmed = hasSearch && !searchHitIds.has(node.id) && kind !== 'package'
            const isSelectionDimmed = hasSelection && !selectionNodes.has(node.id)
            const isDiffDimmed = diffMode && !isDiffChanged && !isDiffAffected
            return {
                ...node,
                selected: isSelected,
                data: {
                    ...node.data,
                    isSelected,
                    isNeighbor,
                    isSearchHit,
                    isPathHit,
                    isTourHit,
                    isDiffChanged,
                    isDiffAffected,
                    isDimmed: isSearchDimmed || isSelectionDimmed || isDiffDimmed,
                },
            }
        }),
        edges: base.viewEdges.map((edge) => decorateEdge(edge, hasSelection, selectionEdges.has(edge.id), pathEdgeIds.has(edge.id))),
        selectedEdgeCount: selectionEdges.size,
    }
}

export function buildCardsStructuralProjection(options: CardsStructuralProjectionOptions): CardsStructuralProjection {
    const base = buildCardsStructuralBaseProjection(options)
    return {
        ...base,
        ...decorateCardsStructuralProjection({
            base,
            selectedNodeId: options.selectedNodeId,
            normalizedQuery: options.normalizedQuery,
            searchHitIds: options.searchHitIds,
            pathNodeIds: options.pathNodeIds,
            pathEdgeIds: options.pathEdgeIds,
            tourHighlightedNodeIds: options.tourHighlightedNodeIds,
            diffMode: options.diffMode,
            changedNodeIds: options.changedNodeIds,
            affectedNodeIds: options.affectedNodeIds,
        }),
    }
}
