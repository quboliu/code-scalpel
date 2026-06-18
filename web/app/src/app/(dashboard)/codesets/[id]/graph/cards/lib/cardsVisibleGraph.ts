import type { Edge, Node } from '@xyflow/react'

import type { CardsLocale } from './locales'
import {
    type CardsEdgeData,
    type CardsFile,
    type CardsFlowEdge,
    type CardsFlowNode,
    type CardsGraphModel,
    type CardsNodeData,
    type CardsSelection,
    type CardsSymbol,
} from './cardsModel'
import {
    FILE_CARD_H,
    FILE_CARD_W,
    INITIAL_COMPLEXITY_FILTERS,
    INITIAL_NODE_KIND_FILTERS,
    SYMBOL_CARD_H,
    SYMBOL_CARD_W,
    type CardsComplexity,
    type CardsFilterState,
    type CardsSearchResult,
    type PathFinderResult,
} from './cardsViewTypes'
import { normalizeSourcePath } from './cardsViewUtils'

type ProjectedEdgeBucket = {
    key: string
    source: string
    target: string
    count: number
    projected: boolean
    relTypes: Set<string>
    scopes: Set<string>
    baseEdge: CardsFlowEdge
}

export function createInitialFilterState(model: CardsGraphModel): CardsFilterState {
    return {
        nodeKinds: { ...INITIAL_NODE_KIND_FILTERS },
        complexities: { ...INITIAL_COMPLEXITY_FILTERS },
        layerIds: new Set<string>(),
        edgeTypes: Object.fromEntries(allEdgeTypes(model).map((type) => [type, true])),
    }
}

export function allEdgeTypes(model: CardsGraphModel): string[] {
    const types = new Set<string>(['contains'])
    for (const relation of model.relations) types.add(relation.relType)
    const slices = [
        { edges: model.overviewEdges },
        ...Array.from(model.packageOverviewByLayer.values()),
        ...Array.from(model.detailByPackage.values()),
    ]
    for (const slice of slices) {
        for (const edge of slice.edges) {
            for (const type of splitEdgeTypes(edge.data?.relType)) types.add(type)
        }
    }
    return Array.from(types).filter(Boolean).sort((a, b) => a.localeCompare(b))
}

export function areFiltersActive(filters: CardsFilterState, model: CardsGraphModel): boolean {
    return Object.values(filters.nodeKinds).some((enabled) => !enabled)
        || Object.values(filters.complexities).some((enabled) => !enabled)
        || filters.layerIds.size > 0
        || allEdgeTypes(model).some((type) => filters.edgeTypes[type] === false)
}

export function isNodeAllowedByFilters(
    node: CardsFlowNode,
    selection: CardsSelection | undefined,
    filters: CardsFilterState,
    model: CardsGraphModel,
): boolean {
    if (!filters.nodeKinds[node.data.kind]) return false
    const complexity = complexityForNode(node, selection)
    if (!filters.complexities[complexity]) return false
    if (filters.layerIds.size === 0) return true
    const layerId = layerIdForNode(node, selection, model)
    return !!layerId && filters.layerIds.has(layerId)
}

export function isEdgeAllowedByFilters(edge: CardsFlowEdge, filters: CardsFilterState): boolean {
    const edgeTypes = splitEdgeTypes(edge.data?.relType)
    if (edgeTypes.length === 0) return true
    return edgeTypes.some((type) => filters.edgeTypes[type] !== false)
}

function splitEdgeTypes(relType: string | undefined): string[] {
    if (!relType) return []
    return relType.split(',').map((item) => item.trim()).filter(Boolean)
}

function layerIdForNode(
    node: CardsFlowNode,
    selection: CardsSelection | undefined,
    model: CardsGraphModel,
): string | null {
    if (selection?.kind === 'layer') return selection.id
    if (selection?.kind === 'package') return model.layerByPackage.get(selection.id)?.id ?? null
    if (selection?.kind === 'file') return model.layerByPackage.get(selection.file.packageId)?.id ?? null
    if (selection?.kind === 'symbol') {
        const packageId = selection.file?.packageId ?? selection.pkg?.id
        return packageId ? model.layerByPackage.get(packageId)?.id ?? null : null
    }
    if (node.id.startsWith('portal:')) {
        const packageId = node.id.slice('portal:'.length)
        return model.layerByPackage.get(packageId)?.id ?? null
    }
    return null
}

function complexityForNode(node: CardsFlowNode, selection: CardsSelection | undefined): CardsComplexity {
    if (selection?.kind === 'layer') {
        if (selection.layer.symbolCount > 1200 || selection.layer.packageCount > 20) return 'complex'
        if (selection.layer.symbolCount > 250 || selection.layer.packageCount > 6) return 'moderate'
        return 'simple'
    }
    if (selection?.kind === 'package') {
        const symbolCount = selection.pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)
        if (symbolCount > 350 || selection.pkg.files.length > 24 || selection.pkg.spread > 0.7) return 'complex'
        if (symbolCount > 80 || selection.pkg.files.length > 8 || selection.pkg.spread > 0.35) return 'moderate'
        return 'simple'
    }
    if (selection?.kind === 'file') {
        if (selection.file.loc > 420 || selection.file.symbolCount > 28) return 'complex'
        if (selection.file.loc > 120 || selection.file.symbolCount > 8) return 'moderate'
        return 'simple'
    }
    if (selection?.kind === 'symbol') {
        if (selection.symbol.degree > 12 || selection.symbol.loc > 90) return 'complex'
        if (selection.symbol.degree > 3 || selection.symbol.loc > 30) return 'moderate'
        return 'simple'
    }
    if (node.id.startsWith('portal:')) return 'moderate'
    return 'moderate'
}

export function isNodeVisibleInPackageDetail(
    node: CardsFlowNode,
    selection: CardsSelection | undefined,
    isPackageDetail: boolean,
    expandedFileIds: Set<string>,
): boolean {
    if (!isPackageDetail) return true
    if (node.data.kind !== 'symbol') return true
    return selection?.kind === 'symbol' ? expandedFileIds.has(selection.symbol.fileId) : false
}

export function buildVisibleEdges(
    edges: CardsFlowEdge[],
    model: CardsGraphModel,
    expandedFileIds: Set<string>,
    visibleNodeIds: Set<string>,
    isPackageDetail: boolean,
): CardsFlowEdge[] {
    if (!isPackageDetail) {
        return edges.filter((edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target))
    }

    const hierarchyEdges: CardsFlowEdge[] = []
    const buckets = new Map<string, ProjectedEdgeBucket>()
    for (const edge of edges) {
        const kind = edge.data?.kind ?? 'relation'
        if (kind === 'hierarchy') {
            if (visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)) hierarchyEdges.push(edge)
            continue
        }

        const projectedSource = projectEdgeEndpoint(edge.source, model, expandedFileIds)
        const projectedTarget = projectEdgeEndpoint(edge.target, model, expandedFileIds)
        if (!projectedSource || !projectedTarget || projectedSource === projectedTarget) continue
        if (!visibleNodeIds.has(projectedSource) || !visibleNodeIds.has(projectedTarget)) continue

        const [source, target] = stableEdgeEndpoints(projectedSource, projectedTarget)
        const key = `${source}\u0000${target}`
        const current = buckets.get(key)
        if (current) {
            current.count += 1
            current.projected = current.projected || projectedSource !== edge.source || projectedTarget !== edge.target
            if (edge.data?.relType) current.relTypes.add(edge.data.relType)
            if (edge.data?.scope) current.scopes.add(edge.data.scope)
        } else {
            buckets.set(key, {
                key,
                source,
                target,
                count: 1,
                projected: projectedSource !== edge.source || projectedTarget !== edge.target,
                relTypes: new Set(edge.data?.relType ? [edge.data.relType] : []),
                scopes: new Set(edge.data?.scope ? [edge.data.scope] : []),
                baseEdge: edge,
            })
        }
    }

    const projectedEdges = Array.from(buckets.values()).map((bucket) => {
        const relType = Array.from(bucket.relTypes).sort().join(', ') || bucket.baseEdge.data?.relType || 'relation'
        const aggregated = bucket.count > 1 || bucket.projected || bucket.baseEdge.data?.kind === 'aggregated'
        const strokeWidth = aggregated ? Math.min(1 + Math.log2(bucket.count + 1), 5) : numericStrokeWidth(bucket.baseEdge.style?.strokeWidth, 1.5)
        const scope = bucket.scopes.size === 1 ? Array.from(bucket.scopes)[0] : undefined
        return {
            ...bucket.baseEdge,
            id: aggregated ? `projected:${bucket.key}:${bucket.count}:${relType}` : bucket.baseEdge.id,
            source: bucket.source,
            target: bucket.target,
            label: bucket.count > 1 ? String(bucket.count) : bucket.baseEdge.label,
            data: {
                ...(bucket.baseEdge.data ?? {}),
                kind: aggregated ? 'aggregated' : 'relation',
                relType,
                scope,
                sourceEntity: bucket.baseEdge.data?.sourceEntity ?? bucket.source,
                targetEntity: bucket.baseEdge.data?.targetEntity ?? bucket.target,
            },
            style: {
                ...(bucket.baseEdge.style ?? {}),
                stroke: aggregated ? 'rgba(212,165,116,0.32)' : (bucket.baseEdge.style?.stroke ?? 'rgba(212,165,116,0.42)'),
                strokeWidth,
                strokeDasharray: bucket.projected ? undefined : bucket.baseEdge.style?.strokeDasharray,
            },
            labelStyle: bucket.count > 1
                ? { fill: '#a39787', fontSize: 11, fontWeight: 700 }
                : bucket.baseEdge.labelStyle,
        } satisfies CardsFlowEdge
    })

    return [...hierarchyEdges, ...projectedEdges]
}

function projectEdgeEndpoint(nodeId: string, model: CardsGraphModel, expandedFileIds: Set<string>): string {
    const selection = model.nodeToSelection.get(nodeId)
    if (selection?.kind !== 'symbol') return nodeId
    if (expandedFileIds.has(selection.symbol.fileId)) return nodeId
    return selection.file?.nodeId ?? nodeId
}

function stableEdgeEndpoints(source: string, target: string): [string, string] {
    return source.localeCompare(target) <= 0 ? [source, target] : [target, source]
}

function numericStrokeWidth(value: unknown, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function expandedSymbolPosition(symbol: CardsSymbol, file: CardsFile, fileNode: CardsFlowNode | undefined): { x: number; y: number } {
    if (!fileNode) return { x: 0, y: 0 }
    const renderedSymbols = file.symbols.filter((item) => item.rendered)
    const index = Math.max(0, renderedSymbols.findIndex((item) => item.id === symbol.id))
    const fileCenterX = fileNode.position.x + FILE_CARD_W / 2
    const fileCenterY = fileNode.position.y + FILE_CARD_H / 2
    const angle = deterministicAngle(file.id) + index * 2.399963229728653
    const radius = 280 + Math.sqrt(index) * 82
    return {
        x: fileCenterX + Math.cos(angle) * radius - SYMBOL_CARD_W / 2,
        y: fileCenterY + Math.sin(angle) * radius - SYMBOL_CARD_H / 2,
    }
}

function deterministicAngle(id: string): number {
    let hash = 2166136261
    for (let i = 0; i < id.length; i++) {
        hash ^= id.charCodeAt(i)
        hash = Math.imul(hash, 16777619)
    }
    return (((hash >>> 0) % 6283) / 1000)
}

export function decorateEdge(edge: CardsFlowEdge, hasSelection: boolean, selected: boolean, pathHit: boolean): Edge<CardsEdgeData> {
    if (pathHit) {
        return {
            ...edge,
            animated: true,
            style: { ...(edge.style ?? {}), stroke: 'rgba(117, 214, 169, 0.95)', strokeWidth: Math.max(numericStrokeWidth(edge.style?.strokeWidth, 1.5), 3.2) },
            labelStyle: { fill: '#75d6a9', fontSize: 11, fontWeight: 800 },
        }
    }
    if (!hasSelection) return edge
    if (selected) {
        return {
            ...edge,
            animated: true,
            style: { ...(edge.style ?? {}), stroke: 'rgba(212,165,116,0.88)', strokeWidth: 2.6 },
            labelStyle: { fill: '#d4a574', fontSize: 11, fontWeight: 700 },
        }
    }
    return {
        ...edge,
        animated: false,
        style: { ...(edge.style ?? {}), stroke: 'rgba(212,165,116,0.08)', strokeWidth: 1 },
        labelStyle: { fill: 'rgba(163,151,135,0.2)', fontSize: 10 },
    }
}

export function buildSearchHits(model: CardsGraphModel, query: string, nodes: CardsFlowNode[]): Set<string> {
    if (!query) return new Set()
    const hits = new Set<string>()
    for (const node of nodes) {
        const haystack = `${node.data.label} ${node.data.subtitle} ${node.data.detail} ${node.data.metric}`.toLowerCase()
        if (haystack.includes(query)) {
            hits.add(node.id)
            const selection = model.nodeToSelection.get(node.id)
            if (selection?.kind === 'file') hits.add(selection.file.packageId ? `pkg:${selection.file.packageId}` : '')
            if (selection?.kind === 'symbol') {
                if (selection.file) hits.add(selection.file.nodeId)
                if (selection.pkg) hits.add(selection.pkg.nodeId)
            }
        }
    }
    hits.delete('')
    return hits
}

export function buildSearchResults(model: CardsGraphModel, query: string, locale: CardsLocale): CardsSearchResult[] {
    if (!query) return []
    const seen = new Set<string>()
    const results: CardsSearchResult[] = []
    for (const selection of Array.from(model.nodeToSelection.values())) {
        if (seen.has(selection.nodeId)) continue
        seen.add(selection.nodeId)
        const label = selectionLabel(selection)
        const detail = selectionDetail(selection, locale)
        const type = selectionKind(selection, locale)
        const haystack = `${label} ${detail} ${type} ${selection.id}`.toLowerCase()
        if (!haystack.includes(query)) continue
        const starts = label.toLowerCase().startsWith(query)
        const exact = label.toLowerCase() === query || selection.id.toLowerCase() === query
        results.push({
            nodeId: selection.nodeId,
            label,
            type,
            detail,
            relevance: exact ? 99 : starts ? 86 : Math.max(42, 78 - haystack.indexOf(query)),
            selection,
        })
    }
    const fileSelectionById = new Map<string, Extract<CardsSelection, { kind: 'file' }>>()
    for (const selection of Array.from(model.nodeToSelection.values())) {
        if (selection.kind === 'file') fileSelectionById.set(selection.id, selection)
    }
    for (const symbol of model.symbols) {
        if (seen.has(symbol.nodeId)) continue
        const fileSelection = fileSelectionById.get(symbol.fileId)
        if (!fileSelection) continue
        const haystack = `${symbol.name} ${symbol.kind} ${symbol.fileId} ${symbol.id}`.toLowerCase()
        if (!haystack.includes(query)) continue
        const starts = symbol.name.toLowerCase().startsWith(query)
        const exact = symbol.name.toLowerCase() === query || symbol.id.toLowerCase() === query
        seen.add(symbol.nodeId)
        results.push({
            nodeId: symbol.rendered ? symbol.nodeId : fileSelection.nodeId,
            label: symbol.name,
            type: symbol.kind || locale.nodeKinds.symbol,
            detail: symbol.rendered ? symbol.fileId : `${symbol.fileId} · ${locale.panel.aggregated}`,
            relevance: exact ? 98 : starts ? 84 : Math.max(40, 74 - haystack.indexOf(query)),
            selection: symbol.rendered ? model.nodeToSelection.get(symbol.nodeId) ?? fileSelection : fileSelection,
        })
    }
    return results
        .sort((a, b) => b.relevance - a.relevance || kindRank(a.selection.kind) - kindRank(b.selection.kind) || a.label.localeCompare(b.label))
        .slice(0, 5)
}

function kindRank(kind: string): number {
    if (kind === 'layer') return 0
    if (kind === 'package') return 1
    if (kind === 'file') return 2
    return 3
}

function selectionKind(selection: CardsSelection, locale: CardsLocale): string {
    if (selection.kind === 'layer') return locale.nodeKinds.layer
    if (selection.kind === 'package') return locale.nodeKinds.package
    if (selection.kind === 'file') return locale.nodeKinds.file
    return selection.symbol.kind || locale.nodeKinds.symbol
}

export function selectionLabel(selection: CardsSelection): string {
    if (selection.kind === 'layer') return selection.layer.title
    if (selection.kind === 'package') return selection.pkg.title
    if (selection.kind === 'file') return selection.file.name
    return selection.symbol.name
}

function selectionDetail(selection: CardsSelection, locale: CardsLocale): string {
    if (selection.kind === 'layer') return `${selection.layer.packageCount} ${locale.common.packages} · ${selection.layer.fileCount} ${locale.common.files}`
    if (selection.kind === 'package') return `${selection.pkg.files.length} ${locale.common.files}`
    if (selection.kind === 'file') return normalizeSourcePath(selection.file.id)
    return normalizeSourcePath(selection.symbol.fileId)
}

export function buildAdjacency(edges: CardsFlowEdge[]) {
    const neighborsByNode = new Map<string, Set<string>>()
    const edgeIdsByNode = new Map<string, Set<string>>()
    for (const edge of edges) {
        addSet(neighborsByNode, edge.source, edge.target)
        addSet(neighborsByNode, edge.target, edge.source)
        addSet(edgeIdsByNode, edge.source, edge.id)
        addSet(edgeIdsByNode, edge.target, edge.id)
    }
    return { neighborsByNode, edgeIdsByNode }
}

export function findShortestVisiblePath(edges: CardsFlowEdge[], fromNodeId: string, toNodeId: string): PathFinderResult | null {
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
    return { nodeIds, edgeIds }
}

function addPathNeighbor(map: Map<string, Array<{ nodeId: string; edgeId: string }>>, source: string, target: string, edgeId: string) {
    const list = map.get(source) ?? []
    list.push({ nodeId: target, edgeId })
    map.set(source, list)
}

export function nodeOptionLabel(node: Node<CardsNodeData>): string {
    const kind = node.data.eyebrow || (node.data.kind === 'symbol' && node.data.subtitle ? node.data.subtitle : node.data.kind)
    const detail = nodeOptionDetail(node)
    return detail ? `${node.data.label} (${kind}) · ${detail}` : `${node.data.label} (${kind})`
}

function nodeOptionDetail(node: Node<CardsNodeData>): string {
    const rawDetail = node.data.kind === 'file'
        ? node.data.subtitle
        : node.data.detail || node.data.subtitle
    return rawDetail ? normalizeSourcePath(rawDetail) : ''
}

export function localSelectedNodes(neighborsByNode: Map<string, Set<string>>, selectedNodeId: string | null): Set<string> {
    if (!selectedNodeId) return new Set()
    return new Set([selectedNodeId, ...Array.from(neighborsByNode.get(selectedNodeId) ?? new Set<string>())])
}

export function localSelectedEdges(edgeIdsByNode: Map<string, Set<string>>, selectedNodeId: string | null): Set<string> {
    if (!selectedNodeId) return new Set()
    return new Set(Array.from(edgeIdsByNode.get(selectedNodeId) ?? new Set<string>()))
}

function addSet(map: Map<string, Set<string>>, key: string, value: string) {
    const set = map.get(key) ?? new Set<string>()
    set.add(value)
    map.set(key, set)
}
