import type { Node } from '@xyflow/react'

import type { CardsFlowEdge, CardsNodeData } from './cardsModel'
import type { CardsDomainGraph } from './cardsDomainGraph'
import type { CardsKnowledgeGraph } from './cardsKnowledgeGraph'
import type { CardsLocale } from './locales'
import type { CardsGraphViewMode, PathFinderResult } from './cardsViewTypes'
import { normalizeSourcePath } from './cardsViewUtils'
import {
    CARDS_PERFORMANCE_BUDGETS,
    checkCardsGraphBudget,
    checkCardsPathBfsBudget,
} from './cardsPerformanceBudget'

export type CardsPathNodeOption = {
    id: string
    sourceNodeId?: string
    label: string
    kindLabel: string
    detail: string
    accent?: string
}

export type CardsPathEdgeOption = {
    id: string
    source: string
    target: string
}

export type CardsPathSource = {
    mode: CardsGraphViewMode
    label: string
    nodes: CardsPathNodeOption[]
    edges: CardsPathEdgeOption[]
    disabledReason?: string
}

export type CardsShortestPathOptions = {
    maxVisitedNodes?: number
    maxEdges?: number
}

export function selectablePathNodes(nodes: Node<CardsNodeData>[]): Node<CardsNodeData>[] {
    return [...nodes]
        .filter((node) => !node.hidden)
        .sort((a, b) => nodeOptionLabel(a).localeCompare(nodeOptionLabel(b)))
}

export function buildStructuralPathSource(
    nodes: Node<CardsNodeData>[],
    edges: CardsFlowEdge[],
    locale: CardsLocale,
): CardsPathSource {
    const selectableNodes = selectablePathNodes(nodes).map(structuralPathNodeOption)
    const visibleNodeIds = new Set(selectableNodes.map((node) => node.id))
    const pathEdges = edges
        .filter((edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target))
        .map((edge) => ({ id: edge.id, source: edge.source, target: edge.target }))
    const budget = checkPathSourceBudget(selectableNodes.length, pathEdges.length)
    if (!budget.allowed) {
        return buildUnsupportedPathSource('structural', locale.pathFinder.structuralSource, budget.disabledReason ?? '')
    }
    return {
        mode: 'structural',
        label: locale.pathFinder.structuralSource,
        nodes: selectableNodes,
        edges: pathEdges,
    }
}

export function buildKnowledgePathSource(graph: CardsKnowledgeGraph, locale: CardsLocale): CardsPathSource {
    const budget = checkPathSourceBudget(graph.stats.nodes, graph.stats.edges)
    if (!budget.allowed) {
        return buildUnsupportedPathSource('knowledge', locale.pathFinder.knowledgeSource, budget.disabledReason ?? '')
    }
    return {
        mode: 'knowledge',
        label: locale.pathFinder.knowledgeSource,
        nodes: graph.nodes
            .map((node) => ({
                id: node.id,
                sourceNodeId: node.sourceNodeId,
                label: node.label,
                kindLabel: node.kind,
                detail: normalizeSourcePath(node.detail || node.subtitle),
                accent: node.color,
            }))
            .sort((a, b) => pathNodeOptionLabel(a).localeCompare(pathNodeOptionLabel(b))),
        edges: graph.edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target })),
    }
}

export function buildDomainPathSource(graph: CardsDomainGraph, locale: CardsLocale): CardsPathSource {
    const budget = checkPathSourceBudget(graph.stats.nodes, graph.stats.edges)
    if (!budget.allowed) {
        return buildUnsupportedPathSource('domain', locale.pathFinder.domainSource, budget.disabledReason ?? '')
    }
    return {
        mode: 'domain',
        label: locale.pathFinder.domainSource,
        nodes: graph.nodes
            .map((node) => ({
                id: node.id,
                sourceNodeId: node.data.sourceNodeId,
                label: node.data.label,
                kindLabel: node.data.kind,
                detail: node.data.summary || node.data.metric,
                accent: node.data.accent,
            }))
            .sort((a, b) => pathNodeOptionLabel(a).localeCompare(pathNodeOptionLabel(b))),
        edges: graph.edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target })),
    }
}

export function buildUnsupportedPathSource(mode: CardsGraphViewMode, label: string, reason: string): CardsPathSource {
    return {
        mode,
        label,
        nodes: [],
        edges: [],
        disabledReason: reason,
    }
}

export function findShortestVisiblePath(
    edges: CardsPathEdgeOption[],
    fromNodeId: string,
    toNodeId: string,
    source: CardsGraphViewMode,
    options: CardsShortestPathOptions = {},
): PathFinderResult | null {
    if (!fromNodeId || !toNodeId || fromNodeId === toNodeId) return null
    const maxEdges = options.maxEdges ?? CARDS_PERFORMANCE_BUDGETS.pathBfs.maxEdges
    if (!checkCardsPathBfsBudget(edges.length, {
        ...CARDS_PERFORMANCE_BUDGETS.pathBfs,
        maxEdges,
    }).allowed) return null
    const maxVisitedNodes = options.maxVisitedNodes ?? CARDS_PERFORMANCE_BUDGETS.pathBfs.maxVisitedNodes

    const adjacency = new Map<string, Array<{ nodeId: string; edgeId: string }>>()
    for (const edge of edges) {
        addPathNeighbor(adjacency, edge.source, edge.target, edge.id)
        addPathNeighbor(adjacency, edge.target, edge.source, edge.id)
    }

    const queue = [fromNodeId]
    const visited = new Set<string>([fromNodeId])
    const parentByNode = new Map<string, { prevNodeId: string; edgeId: string }>()
    for (let cursor = 0; cursor < queue.length; cursor++) {
        const nodeId = queue[cursor]
        if (nodeId === toNodeId) break
        for (const next of adjacency.get(nodeId) ?? []) {
            if (visited.has(next.nodeId)) continue
            if (visited.size >= maxVisitedNodes) return null
            visited.add(next.nodeId)
            parentByNode.set(next.nodeId, { prevNodeId: nodeId, edgeId: next.edgeId })
            queue.push(next.nodeId)
        }
    }

    if (!visited.has(toNodeId)) return null

    const nodeIds = [toNodeId]
    const edgeIds: string[] = []
    let current = toNodeId
    while (current !== fromNodeId) {
        const parent = parentByNode.get(current)
        if (!parent) return null
        edgeIds.unshift(parent.edgeId)
        nodeIds.unshift(parent.prevNodeId)
        current = parent.prevNodeId
    }
    return { source, mode: source, nodeIds, edgeIds }
}

export function nodeOptionLabel(node: Node<CardsNodeData>): string {
    return pathNodeOptionLabel(structuralPathNodeOption(node))
}

export function resolveSelectedPathNodeId(source: CardsPathSource, selectedNodeId: string | null): string | null {
    if (!selectedNodeId || source.disabledReason) return null

    const direct = source.nodes.find((node) => node.id === selectedNodeId)
    if (direct) return direct.id

    const sourceMatches = source.nodes.filter((node) => node.sourceNodeId === selectedNodeId)
    return sourceMatches.length === 1 ? sourceMatches[0].id : null
}

export function pathNodeOptionLabel(node: CardsPathNodeOption): string {
    return node.detail ? `${node.label} (${node.kindLabel}) · ${node.detail}` : `${node.label} (${node.kindLabel})`
}

function structuralPathNodeOption(node: Node<CardsNodeData>): CardsPathNodeOption {
    const kind = node.data.eyebrow || (node.data.kind === 'symbol' && node.data.subtitle ? node.data.subtitle : node.data.kind)
    const detail = nodeOptionDetail(node)
    return {
        id: node.id,
        sourceNodeId: node.id,
        label: node.data.label,
        kindLabel: kind,
        detail,
        accent: node.data.accent,
    }
}

function nodeOptionDetail(node: Node<CardsNodeData>): string {
    const rawDetail = node.data.kind === 'file'
        ? node.data.subtitle
        : node.data.detail || node.data.subtitle
    return rawDetail ? normalizeSourcePath(rawDetail) : ''
}

function addPathNeighbor(map: Map<string, Array<{ nodeId: string; edgeId: string }>>, source: string, target: string, edgeId: string) {
    const list = map.get(source) ?? []
    list.push({ nodeId: target, edgeId })
    map.set(source, list)
}

function checkPathSourceBudget(nodes: number, edges: number) {
    return checkCardsGraphBudget({ nodes, edges }, CARDS_PERFORMANCE_BUDGETS.pathSource)
}
