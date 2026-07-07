import type { Edge } from '@xyflow/react'
import Fuse, { type IFuseOptions } from 'fuse.js'

import type { CardsLocale } from './locales'
import {
    type CardsEdgeData,
    type CardsFile,
    type CardsFlowEdge,
    type CardsFlowNode,
    type CardsGraphModel,
    type CardsPackage,
    type CardsSelection,
    type CardsSymbol,
} from './cardsModel'
import {
    FILE_CARD_H,
    FILE_CARD_W,
    ALL_CARDS_EDGE_CATEGORIES,
    CARDS_EDGE_CATEGORY_MAP,
    INITIAL_COMPLEXITY_FILTERS,
    INITIAL_EDGE_CATEGORY_FILTERS,
    INITIAL_NODE_KIND_FILTERS,
    SYMBOL_CARD_H,
    SYMBOL_CARD_W,
    type CardsComplexity,
    type CardsEdgeCategory,
    type CardsFilterState,
    type CardsSearchResult,
    type SearchMode,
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

type SearchContextIndexes = {
    packageById: Map<string, CardsPackage>
    fileById: Map<string, CardsFile>
    symbolById: Map<string, CardsSymbol>
}

type SearchCandidate = {
    id: string
    nodeId: string
    selection?: CardsSelection
    label: string
    type: string
    detail: string
    name: string
    tags: string[]
    summary: string
    languageNotes: string
    directText: string
    semanticText: string
    centrality: number
}

type SearchScore = {
    matched: boolean
    relevance: number
}

type SearchLocale = {
    nodeKinds: Pick<CardsLocale['nodeKinds'], 'layer' | 'package' | 'file' | 'symbol' | 'container' | 'portal'>
    common: Pick<CardsLocale['common'], 'packages' | 'files'>
    panel: Pick<CardsLocale['panel'], 'aggregated'>
}

const CARDS_FUSE_OPTIONS: IFuseOptions<SearchCandidate> = {
    keys: [
        { name: 'name', weight: 0.4 },
        { name: 'tags', weight: 0.3 },
        { name: 'summary', weight: 0.2 },
        { name: 'languageNotes', weight: 0.1 },
    ],
    threshold: 0.4,
    includeScore: true,
    ignoreLocation: true,
    useExtendedSearch: true,
}

export function createInitialFilterState(model: CardsGraphModel): CardsFilterState {
    return {
        nodeKinds: { ...INITIAL_NODE_KIND_FILTERS },
        complexities: { ...INITIAL_COMPLEXITY_FILTERS },
        layerIds: new Set<string>(),
        edgeCategories: { ...INITIAL_EDGE_CATEGORY_FILTERS },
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

export function allEdgeCategories(): CardsEdgeCategory[] {
    return [...ALL_CARDS_EDGE_CATEGORIES]
}

export function areFiltersActive(filters: CardsFilterState, _model: CardsGraphModel): boolean {
    return Object.values(filters.nodeKinds).some((enabled) => !enabled)
        || Object.values(filters.complexities).some((enabled) => !enabled)
        || filters.layerIds.size > 0
        || allEdgeCategories().some((category) => !filters.edgeCategories[category])
}

export function isNodeAllowedByFilters(
    node: CardsFlowNode,
    selection: CardsSelection | undefined,
    filters: CardsFilterState,
    model: CardsGraphModel,
): boolean {
    if (!filters.nodeKinds[node.data.kind]) return false
    const complexity = cardsComplexityForNode(node, selection)
    if (!filters.complexities[complexity]) return false
    if (filters.layerIds.size === 0) return true
    const layerId = layerIdForNode(node, selection, model)
    return !!layerId && filters.layerIds.has(layerId)
}

export function isEdgeAllowedByFilters(edge: CardsFlowEdge, filters: CardsFilterState): boolean {
    const edgeTypes = splitEdgeTypes(edge.data?.relType)
    if (edgeTypes.length === 0) return true
    let sawKnownCategory = false
    for (const edgeType of edgeTypes) {
        const categories = edgeCategoriesForRelType(edgeType)
        if (categories.length === 0) return true
        sawKnownCategory = true
        if (categories.some((category) => filters.edgeCategories[category])) return true
    }
    return !sawKnownCategory
}

function splitEdgeTypes(relType: string | undefined): string[] {
    if (!relType) return []
    return relType.split(',').map((item) => item.trim()).filter(Boolean)
}

export function edgeCategoriesForRelType(relType: string): CardsEdgeCategory[] {
    const normalized = relType.trim().toLowerCase()
    if (!normalized) return []
    return ALL_CARDS_EDGE_CATEGORIES.filter((category) => CARDS_EDGE_CATEGORY_MAP[category].includes(normalized))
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
    if (node.data.kind === 'portal' && typeof node.data.targetLayerId === 'string') {
        return node.data.targetLayerId
    }
    if (node.data.kind === 'container' && typeof node.data.subtitle === 'string' && node.data.subtitle) {
        return node.data.subtitle
    }
    if (node.id.startsWith('portal:')) {
        const packageId = node.id.slice('portal:'.length)
        return model.layerByPackage.get(packageId)?.id ?? null
    }
    return null
}

export function cardsComplexityForSelection(selection: CardsSelection | undefined, nodeId?: string): CardsComplexity {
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
    if (nodeId?.startsWith('portal:') || nodeId?.startsWith('container:')) return 'moderate'
    return 'moderate'
}

export function cardsComplexityForNode(node: CardsFlowNode, selection: CardsSelection | undefined): CardsComplexity {
    return cardsComplexityForSelection(selection, node.id)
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

export function focusVisibleGraph(
    nodes: CardsFlowNode[],
    edges: CardsFlowEdge[],
    focusedNodeId: string | null,
): { nodes: CardsFlowNode[]; edges: CardsFlowEdge[]; focusedNodeVisible: boolean } {
    if (!focusedNodeId) return { nodes, edges, focusedNodeVisible: true }

    const visibleNodeIds = new Set(nodes.filter((node) => !node.hidden).map((node) => node.id))
    if (!visibleNodeIds.has(focusedNodeId)) {
        return { nodes, edges, focusedNodeVisible: false }
    }

    const focusNodeIds = new Set<string>([focusedNodeId])
    for (const edge of edges) {
        if (!visibleNodeIds.has(edge.source) || !visibleNodeIds.has(edge.target)) continue
        if (edge.source === focusedNodeId) focusNodeIds.add(edge.target)
        if (edge.target === focusedNodeId) focusNodeIds.add(edge.source)
    }

    return {
        nodes: nodes.filter((node) => node.hidden || focusNodeIds.has(node.id)),
        edges: edges.filter((edge) => focusNodeIds.has(edge.source) && focusNodeIds.has(edge.target)),
        focusedNodeVisible: true,
    }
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

export function buildSearchHits(model: CardsGraphModel, query: string, nodes: CardsFlowNode[], mode: SearchMode = 'fuzzy'): Set<string> {
    const normalizedQuery = normalizeSearchText(query)
    if (!normalizedQuery) return new Set()
    const hits = new Set<string>()
    const indexes = buildSearchContextIndexes(model)
    if (mode === 'fuzzy') {
        const candidates = nodes.map((node) => {
            const selection = model.nodeToSelection.get(node.id)
            return selection
                ? candidateFromSelection(selection, model, fallbackCardsLocale, indexes)
                : candidateFromNode(node)
        })
        for (const result of searchFuseCandidates(candidates, normalizedQuery)) {
            hits.add(result.candidate.nodeId)
            addSearchAncestors(hits, result.candidate.selection)
        }
        hits.delete('')
        return hits
    }

    for (const node of nodes) {
        const selection = model.nodeToSelection.get(node.id)
        const candidate = selection
            ? candidateFromSelection(selection, model, fallbackCardsLocale, indexes)
            : candidateFromNode(node)
        if (semanticScore(candidate, normalizedQuery).matched) {
            hits.add(node.id)
            addSearchAncestors(hits, selection)
        }
    }
    hits.delete('')
    return hits
}

export function buildSearchResults(model: CardsGraphModel, query: string, locale: CardsLocale, mode: SearchMode = 'fuzzy', limit = 5): CardsSearchResult[] {
    const normalizedQuery = normalizeSearchText(query)
    if (!normalizedQuery) return []
    const indexes = buildSearchContextIndexes(model)
    const candidates = buildSearchResultCandidates(model, locale, indexes)
    const results = mode === 'fuzzy'
        ? searchFuseCandidates(candidates, normalizedQuery)
        : candidates
            .map((candidate) => ({ candidate, score: semanticScore(candidate, normalizedQuery) }))
            .filter((result) => result.score.matched)

    return results
        .filter(({ candidate }) => !!candidate.selection)
        .map(({ candidate, score }) => ({
            nodeId: candidate.nodeId,
            label: candidate.label,
            type: candidate.type,
            detail: candidate.detail,
            relevance: score.relevance,
            revealNodeId: candidate.nodeId,
            scope: 'structure' as const,
            source: 'structural' as const,
            selection: candidate.selection as CardsSelection,
        }))
        .sort((a, b) => b.relevance - a.relevance || kindRank(a.selection.kind) - kindRank(b.selection.kind) || a.label.localeCompare(b.label))
        .slice(0, limit)
}

function buildSearchResultCandidates(model: CardsGraphModel, locale: CardsLocale, indexes: SearchContextIndexes): SearchCandidate[] {
    const seen = new Set<string>()
    const candidates: SearchCandidate[] = []
    for (const selection of Array.from(model.nodeToSelection.values())) {
        if (seen.has(selection.nodeId)) continue
        seen.add(selection.nodeId)
        candidates.push(candidateFromSelection(selection, model, locale, indexes))
    }
    const fileSelectionById = new Map<string, Extract<CardsSelection, { kind: 'file' }>>()
    for (const selection of Array.from(model.nodeToSelection.values())) {
        if (selection.kind === 'file') fileSelectionById.set(selection.id, selection)
    }
    for (const symbol of model.symbols) {
        if (seen.has(symbol.nodeId)) continue
        const fileSelection = fileSelectionById.get(symbol.fileId)
        if (!fileSelection) continue
        seen.add(symbol.nodeId)
        const selection = symbol.rendered ? model.nodeToSelection.get(symbol.nodeId) ?? fileSelection : fileSelection
        const nodeId = symbol.rendered ? symbol.nodeId : fileSelection.nodeId
        const candidate = candidateFromSymbol(symbol, fileSelection.file, fileSelection.pkg, model, locale, indexes, selection, nodeId)
        candidates.push({
            ...candidate,
            detail: symbol.rendered ? symbol.fileId : `${symbol.fileId} · ${locale.panel.aggregated}`,
        })
    }
    return candidates
}

const fallbackCardsLocale: SearchLocale = {
    nodeKinds: {
        layer: 'layer',
        package: 'package',
        file: 'file',
        symbol: 'symbol',
        container: 'container',
        portal: 'portal',
    },
    common: {
        packages: 'packages',
        files: 'files',
    },
    panel: {
        aggregated: 'aggregated',
    },
}

function buildSearchContextIndexes(model: CardsGraphModel): SearchContextIndexes {
    return {
        packageById: new Map(model.packages.map((pkg) => [pkg.id, pkg])),
        fileById: new Map(model.files.map((file) => [file.id, file])),
        symbolById: new Map(model.symbols.map((symbol) => [symbol.id, symbol])),
    }
}

function candidateFromNode(node: CardsFlowNode): SearchCandidate {
    const directText = [
        node.id,
        node.data.label,
        node.data.subtitle,
        node.data.detail,
        node.data.metric,
        node.data.mutedMetric,
        node.data.eyebrow,
        node.data.kind,
    ].filter(Boolean).join(' ')
    return {
        id: node.id,
        nodeId: node.id,
        label: String(node.data.label ?? node.id),
        type: String(node.data.kind ?? ''),
        detail: String(node.data.detail ?? node.data.subtitle ?? ''),
        name: String(node.data.label ?? node.id),
        tags: [String(node.data.kind ?? '')].filter(Boolean),
        summary: [node.data.subtitle, node.data.detail, node.data.metric, node.data.mutedMetric].filter(Boolean).join(' '),
        languageNotes: String(node.data.eyebrow ?? ''),
        directText,
        semanticText: directText,
        centrality: 0,
    }
}

function candidateFromSelection(
    selection: CardsSelection,
    model: CardsGraphModel,
    locale: SearchLocale,
    indexes: SearchContextIndexes,
): SearchCandidate {
    if (selection.kind === 'symbol') {
        return candidateFromSymbol(selection.symbol, selection.file, selection.pkg, model, locale, indexes, selection, selection.nodeId)
    }

    const label = selectionLabel(selection)
    const detail = selectionDetail(selection, locale)
    const type = selectionKind(selection, locale)
    const directParts = [label, detail, type, selection.id, selection.nodeId]
    const semanticParts = [...directParts]
    const tags = [selection.kind, type]
    const summaryParts = [detail]
    const languageNoteParts: string[] = []

    if (selection.kind === 'layer') {
        summaryParts.push(`${selection.layer.packageCount} packages`, `${selection.layer.fileCount} files`, `${selection.layer.symbolCount} symbols`)
        semanticParts.push(
            `${selection.layer.packageCount} packages`,
            `${selection.layer.fileCount} files`,
            `${selection.layer.symbolCount} symbols`,
            ...limited(selection.layer.packages.map((pkg) => pkg.title), 120),
            ...limited(selection.layer.packages.flatMap((pkg) => pkg.files.map((file) => file.name)), 160),
        )
    } else if (selection.kind === 'package') {
        const layer = model.layerByPackage.get(selection.pkg.id)
        if (layer?.title) {
            tags.push(layer.title)
            languageNoteParts.push(layer.title)
            semanticParts.push(layer.title)
        }
        summaryParts.push(`${selection.pkg.files.length} files`, `${selection.pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)} symbols`)
        semanticParts.push(
            `${selection.pkg.files.length} files`,
            `${selection.pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)} symbols`,
            ...limited(selection.pkg.files.flatMap((file) => [file.name, file.id]), 160),
            ...limited(selection.pkg.files.flatMap((file) => file.symbols.map((symbol) => `${symbol.name} ${symbol.kind}`)), 180),
        )
    } else if (selection.kind === 'file') {
        const pkg = selection.pkg ?? indexes.packageById.get(selection.file.packageId)
        if (pkg?.title) {
            tags.push(pkg.title)
            languageNoteParts.push(pkg.title)
            semanticParts.push(pkg.title)
        }
        summaryParts.push(`${selection.file.symbolCount} symbols`, `${selection.file.loc} loc`)
        semanticParts.push(
            `${selection.file.symbolCount} symbols`,
            `${selection.file.loc} loc`,
            ...limited(selection.file.symbols.flatMap((symbol) => [symbol.name, symbol.kind]), 180),
        )
    }

    const semanticText = semanticParts.filter(Boolean).join(' ')
    return {
        id: selection.id,
        nodeId: selection.nodeId,
        selection,
        label,
        type,
        detail,
        name: label,
        tags: tags.filter(Boolean),
        summary: summaryParts.filter(Boolean).join(' '),
        languageNotes: languageNoteParts.filter(Boolean).join(' '),
        directText: directParts.filter(Boolean).join(' '),
        semanticText,
        centrality: semanticCentrality(selection),
    }
}

function candidateFromSymbol(
    symbol: CardsSymbol,
    file: CardsFile | undefined,
    pkg: CardsPackage | undefined,
    model: CardsGraphModel,
    locale: SearchLocale,
    indexes: SearchContextIndexes,
    selection?: CardsSelection,
    nodeId = symbol.nodeId,
): SearchCandidate {
    const fileFromIndex = file ?? indexes.fileById.get(symbol.fileId)
    const pkgFromIndex = pkg ?? (fileFromIndex ? indexes.packageById.get(fileFromIndex.packageId) : undefined)
    const label = symbol.name
    const type = symbol.kind || locale.nodeKinds.symbol
    const detail = normalizeSourcePath(symbol.fileId)
    const directParts = [label, detail, type, symbol.id, symbol.nodeId, symbol.fileId]
    const relationParts = symbolRelationTerms(symbol, indexes)
    const semanticParts = [
        ...directParts,
        fileFromIndex?.name,
        fileFromIndex?.id,
        pkgFromIndex?.title,
        `${symbol.degree} links`,
        `${symbol.loc} loc`,
        ...relationParts,
    ]
    return {
        id: symbol.id,
        nodeId,
        selection,
        label,
        type,
        detail,
        name: label,
        tags: [type, fileFromIndex?.name, pkgFromIndex?.title].filter(Boolean) as string[],
        summary: [detail, `${symbol.degree} links`, `${symbol.loc} loc`].filter(Boolean).join(' '),
        languageNotes: [fileFromIndex?.id, pkgFromIndex?.title].filter(Boolean).join(' '),
        directText: directParts.filter(Boolean).join(' '),
        semanticText: semanticParts.filter(Boolean).join(' '),
        centrality: symbol.degree,
    }
}

function symbolRelationTerms(symbol: CardsSymbol, indexes: SearchContextIndexes): string[] {
    const terms: string[] = []
    for (const relation of [...symbol.incoming, ...symbol.outgoing]) {
        const otherId = relation.source === symbol.id ? relation.target : relation.source
        const other = indexes.symbolById.get(otherId)
        const otherFile = other ? indexes.fileById.get(other.fileId) : undefined
        const otherPackage = otherFile ? indexes.packageById.get(otherFile.packageId) : undefined
        terms.push(relation.relType)
        if (relation.scope) terms.push(relation.scope)
        if (other?.name) terms.push(other.name)
        if (other?.kind) terms.push(other.kind)
        if (otherFile?.name) terms.push(otherFile.name)
        if (otherPackage?.title) terms.push(otherPackage.title)
    }
    return terms.filter(Boolean) as string[]
}

function searchFuseCandidates(candidates: SearchCandidate[], query: string): Array<{ candidate: SearchCandidate; score: SearchScore }> {
    if (candidates.length === 0) return []
    const fuse = new Fuse(candidates, CARDS_FUSE_OPTIONS)
    return fuse.search(fuseExtendedQuery(query)).map((result) => ({
        candidate: result.item,
        score: {
            matched: true,
            relevance: fuseScoreToRelevance(result.score),
        },
    }))
}

function directTextScore(candidate: SearchCandidate, query: string): SearchScore {
    const directText = normalizeSearchText(candidate.directText)
    const index = directText.indexOf(query)
    if (index < 0) return { matched: false, relevance: 0 }
    const label = normalizeSearchText(candidate.label)
    const exact = label === query || normalizeSearchText(candidate.id) === query
    const starts = label.startsWith(query)
    return {
        matched: true,
        relevance: clampRelevance(exact ? 99 : starts ? 86 : Math.max(42, 78 - index)),
    }
}

function semanticScore(candidate: SearchCandidate, query: string): SearchScore {
    const direct = directTextScore(candidate, query)
    const tokens = tokenizeSearch(query)
    const semanticText = normalizeSearchText(candidate.semanticText)
    const directText = normalizeSearchText(candidate.directText)
    const label = normalizeSearchText(candidate.label)
    const detail = normalizeSearchText(candidate.detail)
    const type = normalizeSearchText(candidate.type)
    const queryParts = tokens.length > 0 ? tokens : [query]
    let weightedMatches = 0
    for (const token of queryParts) {
        if (label.includes(token)) weightedMatches += 1
        else if (detail.includes(token) || type.includes(token)) weightedMatches += 0.82
        else if (directText.includes(token)) weightedMatches += 0.72
        else if (semanticText.includes(token)) weightedMatches += 0.5
    }
    if (!direct.matched && weightedMatches === 0) return { matched: false, relevance: 0 }

    const coverage = weightedMatches / queryParts.length
    const directBoost = direct.matched ? Math.max(8, direct.relevance - 70) : 0
    const labelBoost = label.includes(query) ? 14 : queryParts.some((token) => label.includes(token)) ? 8 : 0
    const contextBoost = !direct.matched && semanticText.includes(query) ? 14 : semanticText.includes(query) ? 5 : 0
    const centralityBoost = Math.min(8, Math.log2(Math.max(0, candidate.centrality) + 1) * 2)
    const rawRelevance = 43 + coverage * 34 + directBoost + labelBoost + contextBoost + centralityBoost
    const exact = label === query || normalizeSearchText(candidate.id) === query
    const starts = label.startsWith(query)
    const relevanceCap = exact ? 99 : starts ? 96 : direct.matched ? 90 : 84
    return {
        matched: true,
        relevance: clampRelevance(Math.min(rawRelevance, relevanceCap)),
    }
}

function fuseExtendedQuery(query: string): string {
    return query.trim().split(/\s+/).filter(Boolean).join(' | ')
}

function fuseScoreToRelevance(score: number | undefined): number {
    return clampRelevance((1 - Math.min(1, Math.max(0, score ?? 1))) * 99)
}

function normalizeSearchText(value: unknown): string {
    return String(value ?? '').trim().toLowerCase()
}

function tokenizeSearch(value: string): string[] {
    const expanded = String(value)
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/[_./:#-]+/g, ' ')
    const tokens = expanded.toLowerCase().match(/[a-z0-9]+/g) ?? []
    return Array.from(new Set(tokens.filter((token) => token.length > 1)))
}

function clampRelevance(value: number): number {
    return Math.max(1, Math.min(99, Math.round(value)))
}

function limited<T>(items: T[], limit: number): T[] {
    return items.slice(0, limit)
}

function semanticCentrality(selection: CardsSelection): number {
    if (selection.kind === 'symbol') return selection.symbol.degree
    if (selection.kind === 'file') return selection.file.symbolCount
    if (selection.kind === 'package') return selection.pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)
    return selection.layer.symbolCount
}

function addSearchAncestors(hits: Set<string>, selection: CardsSelection | undefined) {
    if (selection?.kind === 'file') hits.add(selection.file.packageId ? `pkg:${selection.file.packageId}` : '')
    if (selection?.kind === 'symbol') {
        if (selection.file) hits.add(selection.file.nodeId)
        if (selection.pkg) hits.add(selection.pkg.nodeId)
    }
}

function kindRank(kind: string): number {
    if (kind === 'layer') return 0
    if (kind === 'package') return 1
    if (kind === 'file') return 2
    return 3
}

function selectionKind(selection: CardsSelection, locale: SearchLocale): string {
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

function selectionDetail(selection: CardsSelection, locale: SearchLocale): string {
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
