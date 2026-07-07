import type { CardsDomainGraph } from './cardsDomainGraph'
import type { CardsFlowNode, CardsGraphModel } from './cardsModel'
import type { CardsKnowledgeGraph } from './cardsKnowledgeGraph'
import {
    buildCardsDomainSearchResults,
    type CardsDomainSearchSource,
} from './cardsDomainSearch'
import {
    buildCardsKnowledgeSearchHits,
    buildCardsKnowledgeSearchResults,
} from './cardsKnowledgeSearch'
import type { CardsLocale } from './locales'
import {
    buildSearchHits,
    buildSearchResults,
} from './cardsVisibleGraph'
import {
    packageNodeIdForCardsSelection,
    propagateCardsContainerSearchHits,
} from './cardsContainerSearch'
import type {
    CardsGraphViewMode,
    CardsSearchResult,
    SearchMode,
} from './cardsViewTypes'

export type CardsSearchProjectionInput = {
    viewMode: CardsGraphViewMode
    model: CardsGraphModel
    locale: CardsLocale
    query: string
    searchMode: SearchMode
    activeLayerId: string | null
    activePackageId: string | null
    graphSliceNodes: CardsFlowNode[]
    visibleNodes: CardsFlowNode[]
    knowledgeGraph: CardsKnowledgeGraph
    domainGraph?: CardsDomainGraph | null
}

export type CardsSearchProjection = {
    normalizedQuery: string
    results: CardsSearchResult[]
    structuralResults: CardsSearchResult[]
    structuralHitIds: Set<string>
    containerHitCounts: Map<string, number>
    knowledgeHitIds: Set<string>
    domainResults: CardsSearchResult[]
}

export function buildCardsSearchProjection({
    viewMode,
    model,
    locale,
    query,
    searchMode,
    activeLayerId,
    activePackageId,
    graphSliceNodes,
    visibleNodes,
    knowledgeGraph,
    domainGraph,
}: CardsSearchProjectionInput): CardsSearchProjection {
    const normalizedQuery = query.trim().toLowerCase()
    const structuralResultLimit = Math.max(5, model.packages.length + model.files.length + model.symbols.length)
    const structuralResults = viewMode === 'structural'
        ? buildSearchResults(model, normalizedQuery, locale, searchMode, structuralResultLimit)
        : []
    const structuralState = buildStructuralSearchState({
        enabled: viewMode === 'structural',
        model,
        query: normalizedQuery,
        searchMode,
        activeLayerId,
        activePackageId,
        graphSliceNodes,
        visibleNodes,
        structuralResults,
    })
    const knowledgeHitIds = viewMode === 'knowledge'
        ? buildCardsKnowledgeSearchHits(knowledgeGraph, normalizedQuery, searchMode)
        : new Set<string>()
    const domainSource: CardsDomainSearchSource = { graph: domainGraph, model, locale }
    const domainResults = viewMode === 'domain'
        ? buildCardsDomainSearchResults(domainSource, normalizedQuery, searchMode)
        : []
    const results = viewMode === 'knowledge'
        ? buildCardsKnowledgeSearchResults(knowledgeGraph, normalizedQuery, locale, searchMode)
        : viewMode === 'domain'
            ? domainResults
            : structuralResults.slice(0, 5)

    return {
        normalizedQuery,
        results,
        structuralResults,
        structuralHitIds: structuralState.structuralHitIds,
        containerHitCounts: structuralState.containerHitCounts,
        knowledgeHitIds,
        domainResults,
    }
}

type StructuralSearchStateInput = {
    enabled: boolean
    model: CardsGraphModel
    query: string
    searchMode: SearchMode
    activeLayerId: string | null
    activePackageId: string | null
    graphSliceNodes: CardsFlowNode[]
    visibleNodes: CardsFlowNode[]
    structuralResults: CardsSearchResult[]
}

function buildStructuralSearchState({
    enabled,
    model,
    query,
    searchMode,
    activeLayerId,
    activePackageId,
    graphSliceNodes,
    visibleNodes,
    structuralResults,
}: StructuralSearchStateInput): Pick<CardsSearchProjection, 'structuralHitIds' | 'containerHitCounts'> {
    if (!enabled) {
        return {
            structuralHitIds: new Set<string>(),
            containerHitCounts: new Map<string, number>(),
        }
    }

    const visibleHits = buildSearchHits(model, query, visibleNodes, searchMode)
    if (!activeLayerId || activePackageId || query.length === 0) {
        return {
            structuralHitIds: visibleHits,
            containerHitCounts: new Map<string, number>(),
        }
    }

    const rawHitIds = buildSearchHits(model, query, graphSliceNodes, searchMode)
    for (const result of structuralResults) {
        const packageNodeId = packageNodeIdForCardsSelection(result.selection)
        if (packageNodeId) rawHitIds.add(packageNodeId)
    }
    const propagated = propagateCardsContainerSearchHits(visibleNodes, visibleHits, rawHitIds)
    return {
        structuralHitIds: propagated.hitIds,
        containerHitCounts: propagated.containerHitCounts,
    }
}
