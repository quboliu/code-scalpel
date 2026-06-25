import type {
    CardsFile,
    CardsGraphModel,
    CardsLayer,
    CardsPackage,
    CardsRelation,
    CardsSelection,
    CardsSymbol,
} from './cardsModel'

export type CardsKnowledgeNodeKind =
    | 'layer'
    | 'package'
    | 'file'
    | 'symbol'
    | 'article'
    | 'entity'
    | 'topic'
    | 'claim'
    | 'source'

export type CardsKnowledgeNodeMeta = Record<string, unknown> & {
    category?: string
    content?: string
    excerpt?: string
    assetKind?: string
    path?: string
    sourceKind?: string
    locale?: string
    revisionId?: string
}

export type CardsKnowledgeEdgeType =
    | 'contains'
    | 'defines'
    | 'calls'
    | 'references'
    | 'reads'
    | 'writes'
    | 'cfg'
    | 'related'
    | 'cites'
    | 'contradicts'
    | 'builds_on'
    | 'exemplifies'
    | 'categorized_under'
    | 'authored_by'
    | 'mentions'
    | 'links_to'

export type CardsKnowledgeEdgeVisual = {
    stroke: string
    strokeWidth: number
    strokeDasharray?: string
    opacity: number
}

export type CardsKnowledgeNode = {
    id: string
    sourceNodeId: string
    kind: CardsKnowledgeNodeKind
    label: string
    subtitle: string
    detail: string
    communityId: string
    layerId?: string
    packageId?: string
    fileId?: string
    symbolId?: string
    color: string
    degree: number
    inDegree: number
    outDegree: number
    radius: number
    meta?: CardsKnowledgeNodeMeta
    tags?: string[]
}

export type CardsKnowledgeEdge = {
    id: string
    source: string
    target: string
    type: CardsKnowledgeEdgeType
    relType: string
    label: string
    weight: number
    directed: boolean
    aggregated?: boolean
    visual: CardsKnowledgeEdgeVisual
}

export type CardsKnowledgeTourStep = {
    order: number
    title: string
    description: string
    nodeIds: string[]
    languageLesson?: string
}

export type CardsKnowledgeRenderableNode = CardsKnowledgeNode & {
    isSelected: boolean
    isNeighbor: boolean
    isPathHit: boolean
    isDimmed: boolean
}

export type CardsKnowledgeRenderableEdge = CardsKnowledgeEdge & {
    isHighlighted: boolean
    isDimmed: boolean
}

export type CardsKnowledgeGraph = {
    nodes: CardsKnowledgeNode[]
    edges: CardsKnowledgeEdge[]
    nodeById: Map<string, CardsKnowledgeNode>
    adjacencyByNode: Map<string, Set<string>>
    edgeIdsByNode: Map<string, Set<string>>
    communityIds: string[]
    tour: CardsKnowledgeTourStep[]
    stats: {
        nodes: number
        edges: number
        communities: number
    }
}

export type CardsKnowledgeGraphInput = {
    nodes: CardsKnowledgeNode[]
    edges: CardsKnowledgeEdge[]
    nodeById?: Map<string, CardsKnowledgeNode>
    tour?: CardsKnowledgeTourStep[]
}

export type CardsKnowledgeBuildOptions = {
    includeHiddenSymbols?: boolean
    includeHierarchyEdges?: boolean
}

export type CardsKnowledgeSelectionState = {
    selectedNodeId: string | null
    neighborIds: Set<string>
    highlightedEdgeIds: Set<string>
    dimmedNodeIds: Set<string>
}

const DEFAULT_COLOR = '#d4a574'

const NODE_KIND_ORDER: Record<CardsKnowledgeNodeKind, number> = {
    layer: 0,
    package: 1,
    file: 2,
    symbol: 3,
    article: 4,
    entity: 5,
    topic: 6,
    claim: 7,
    source: 8,
}

const EDGE_TYPE_ORDER: Record<CardsKnowledgeEdgeType, number> = {
    contains: 0,
    defines: 1,
    calls: 2,
    references: 3,
    reads: 4,
    writes: 5,
    cfg: 6,
    related: 7,
    cites: 8,
    contradicts: 9,
    builds_on: 10,
    exemplifies: 11,
    categorized_under: 12,
    authored_by: 13,
    mentions: 14,
    links_to: 15,
}

const NODE_RADIUS_BASE: Record<CardsKnowledgeNodeKind, number> = {
    layer: 26,
    package: 22,
    file: 17,
    symbol: 12,
    article: 20,
    entity: 16,
    topic: 22,
    claim: 14,
    source: 13,
}

export function buildCardsKnowledgeGraph(
    model: CardsGraphModel,
    options: CardsKnowledgeBuildOptions = {},
): CardsKnowledgeGraph {
    const includeHierarchyEdges = options.includeHierarchyEdges ?? true
    const nodes = new Map<string, CardsKnowledgeNode>()
    const edgeAccumulator = new Map<string, CardsKnowledgeEdge>()
    const packageById = new Map(model.packages.map((pkg) => [pkg.id, pkg]))
    const fileById = new Map(model.files.map((file) => [file.id, file]))
    const layerByPackage = buildLayerByPackage(model)

    for (const layer of sortedLayers(model.layers)) {
        addNode(nodes, layerKnowledgeNode(layer))
    }

    for (const pkg of sortedPackages(model.packages)) {
        const layer = layerByPackage.get(pkg.id)
        addNode(nodes, packageKnowledgeNode(pkg, layer))
        if (includeHierarchyEdges && layer) {
            accumulateEdge(edgeAccumulator, hierarchyEdge(layer.nodeId, pkg.nodeId, 'contains', 'contains package', layer.packageCount))
        }
    }

    for (const file of sortedFiles(model.files)) {
        const pkg = packageById.get(file.packageId)
        const layer = pkg ? layerByPackage.get(pkg.id) : undefined
        addNode(nodes, fileKnowledgeNode(file, pkg, layer))
        if (includeHierarchyEdges && pkg) {
            accumulateEdge(edgeAccumulator, hierarchyEdge(pkg.nodeId, file.nodeId, 'contains', 'contains file', pkg.fileCount))
        }
    }

    for (const symbol of sortedSymbols(model.symbols)) {
        if (!options.includeHiddenSymbols && !symbol.rendered) continue
        const file = fileById.get(symbol.fileId)
        const pkg = file ? packageById.get(file.packageId) : undefined
        const layer = pkg ? layerByPackage.get(pkg.id) : undefined
        addNode(nodes, symbolKnowledgeNode(symbol, file, pkg, layer))
        if (includeHierarchyEdges && file) {
            accumulateEdge(edgeAccumulator, hierarchyEdge(file.nodeId, symbol.nodeId, 'defines', 'defines symbol', file.symbolCount))
        }
    }

    model.relations
        .slice()
        .sort(compareRelations)
        .forEach((relation, index) => {
            const source = projectRelationEndpoint(model, relation.sourceNodeId, nodes)
            const target = projectRelationEndpoint(model, relation.targetNodeId, nodes)
            if (!source || !target || source === target) return

            const type = edgeTypeForRelType(relation.relType)
            accumulateEdge(edgeAccumulator, {
                id: `knowledge:${type}:${source}:${target}:${relation.relType}:${index}`,
                source,
                target,
                type,
                relType: relation.relType,
                label: relation.relType,
                weight: relation.aggregated ? 2 : 1,
                directed: true,
                aggregated: relation.aggregated,
                visual: cardsKnowledgeEdgeVisual(type, relation.aggregated ? 2 : 1),
            })
        })

    const edges = Array.from(edgeAccumulator.values()).sort(compareEdges)
    const degreeByNode = computeDegree(edges)
    const enrichedNodes = Array.from(nodes.values()).map((node) => {
        const degree = degreeByNode.get(node.id) ?? { inDegree: 0, outDegree: 0 }
        const totalDegree = degree.inDegree + degree.outDegree
        return {
            ...node,
            degree: totalDegree,
            inDegree: degree.inDegree,
            outDegree: degree.outDegree,
            radius: cardsKnowledgeNodeRadius(node.kind, totalDegree),
        }
    }).sort(compareNodes)

    return createCardsKnowledgeGraph(enrichedNodes, edges)
}

export function createCardsKnowledgeGraph(
    nodes: CardsKnowledgeNode[],
    edges: CardsKnowledgeEdge[],
    tour: CardsKnowledgeTourStep[] = [],
): CardsKnowledgeGraph {
    const nodeById = new Map(nodes.map((node) => [node.id, node]))
    const adjacencyByNode = new Map<string, Set<string>>()
    const edgeIdsByNode = new Map<string, Set<string>>()

    for (const node of nodes) {
        adjacencyByNode.set(node.id, new Set())
        edgeIdsByNode.set(node.id, new Set())
    }

    for (const edge of edges) {
        if (!nodeById.has(edge.source) || !nodeById.has(edge.target)) continue
        adjacencyByNode.get(edge.source)?.add(edge.target)
        adjacencyByNode.get(edge.target)?.add(edge.source)
        edgeIdsByNode.get(edge.source)?.add(edge.id)
        edgeIdsByNode.get(edge.target)?.add(edge.id)
    }

    const communityIds = Array.from(new Set(nodes.map((node) => node.communityId))).sort((a, b) => a.localeCompare(b))
    const renderableTour = normalizeCardsKnowledgeTour(tour, nodeById)

    return {
        nodes,
        edges,
        nodeById,
        adjacencyByNode,
        edgeIdsByNode,
        communityIds,
        tour: renderableTour,
        stats: {
            nodes: nodes.length,
            edges: edges.length,
            communities: communityIds.length,
        },
    }
}

function normalizeCardsKnowledgeTour(
    tour: CardsKnowledgeTourStep[],
    nodeById: Map<string, CardsKnowledgeNode>,
): CardsKnowledgeTourStep[] {
    return tour
        .slice()
        .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
        .map((step, index) => ({
            ...step,
            order: index + 1,
            nodeIds: step.nodeIds.filter((nodeId) => nodeById.has(nodeId)),
        }))
        .filter((step) => step.nodeIds.length > 0)
}

export function cardsKnowledgeEdgeVisual(type: CardsKnowledgeEdgeType, weight = 1): CardsKnowledgeEdgeVisual {
    const strokeWidth = Math.min(5, 1.1 + Math.log1p(Math.max(1, weight)) * 1.25)
    switch (type) {
        case 'contains':
            return { stroke: '#7ba4c9', strokeWidth, strokeDasharray: '7 5', opacity: 0.62 }
        case 'defines':
            return { stroke: '#5a9e6f', strokeWidth, strokeDasharray: '4 4', opacity: 0.7 }
        case 'calls':
            return { stroke: '#d4a574', strokeWidth, opacity: 0.84 }
        case 'references':
            return { stroke: '#a78bfa', strokeWidth, strokeDasharray: '6 4', opacity: 0.78 }
        case 'reads':
            return { stroke: '#7dd3fc', strokeWidth, strokeDasharray: '3 3', opacity: 0.76 }
        case 'writes':
            return { stroke: '#fdba74', strokeWidth, strokeDasharray: '3 3', opacity: 0.8 }
        case 'cfg':
            return { stroke: '#94a3b8', strokeWidth, strokeDasharray: '2 5', opacity: 0.68 }
        case 'cites':
            return { stroke: '#7ba4c9', strokeWidth, strokeDasharray: '5 4', opacity: 0.82 }
        case 'contradicts':
            return { stroke: '#ef7373', strokeWidth, strokeDasharray: '2 4', opacity: 0.9 }
        case 'builds_on':
            return { stroke: '#5a9e6f', strokeWidth, opacity: 0.84 }
        case 'exemplifies':
            return { stroke: '#d4a574', strokeWidth, opacity: 0.82 }
        case 'categorized_under':
            return { stroke: '#a78bfa', strokeWidth, strokeDasharray: '7 5', opacity: 0.78 }
        case 'authored_by':
            return { stroke: '#f4d29a', strokeWidth, strokeDasharray: '4 5', opacity: 0.8 }
        case 'mentions':
            return { stroke: '#7dd3fc', strokeWidth, strokeDasharray: '3 3', opacity: 0.76 }
        case 'links_to':
            return { stroke: '#d1d5db', strokeWidth, opacity: 0.66 }
        case 'related':
        default:
            return { stroke: '#d1d5db', strokeWidth, opacity: 0.54 }
    }
}

export function deriveCardsKnowledgeSelection(
    graph: CardsKnowledgeGraphInput,
    selectedNodeId: string | null | undefined,
): CardsKnowledgeSelectionState {
    const nodeById = graph.nodeById ?? new Map(graph.nodes.map((node) => [node.id, node]))
    const normalizedSelection = selectedNodeId && nodeById.has(selectedNodeId) ? selectedNodeId : null
    const neighborIds = new Set<string>()
    const highlightedEdgeIds = new Set<string>()
    const dimmedNodeIds = new Set<string>()

    if (!normalizedSelection) {
        return {
            selectedNodeId: null,
            neighborIds,
            highlightedEdgeIds,
            dimmedNodeIds,
        }
    }

    neighborIds.add(normalizedSelection)
    for (const edge of graph.edges) {
        if (edge.source === normalizedSelection) {
            neighborIds.add(edge.target)
            highlightedEdgeIds.add(edge.id)
        } else if (edge.target === normalizedSelection) {
            neighborIds.add(edge.source)
            highlightedEdgeIds.add(edge.id)
        }
    }

    for (const node of graph.nodes) {
        if (!neighborIds.has(node.id)) dimmedNodeIds.add(node.id)
    }

    return {
        selectedNodeId: normalizedSelection,
        neighborIds,
        highlightedEdgeIds,
        dimmedNodeIds,
    }
}

export function applyCardsKnowledgeSelection(
    graph: CardsKnowledgeGraphInput,
    selectedNodeId: string | null | undefined,
): { nodes: CardsKnowledgeRenderableNode[]; edges: CardsKnowledgeRenderableEdge[]; selection: CardsKnowledgeSelectionState } {
    const selection = deriveCardsKnowledgeSelection(graph, selectedNodeId)
    const hasSelection = !!selection.selectedNodeId
    return {
        selection,
        nodes: graph.nodes.map((node) => ({
            ...node,
            isSelected: node.id === selection.selectedNodeId,
            isNeighbor: hasSelection && selection.neighborIds.has(node.id) && node.id !== selection.selectedNodeId,
            isPathHit: false,
            isDimmed: selection.dimmedNodeIds.has(node.id),
        })),
        edges: graph.edges.map((edge) => ({
            ...edge,
            isHighlighted: selection.highlightedEdgeIds.has(edge.id),
            isDimmed: hasSelection && !selection.highlightedEdgeIds.has(edge.id),
        })),
    }
}

function layerKnowledgeNode(layer: CardsLayer): CardsKnowledgeNode {
    return baseKnowledgeNode({
        id: layer.nodeId,
        kind: 'layer',
        label: layer.title,
        subtitle: `${layer.packageCount} packages`,
        detail: `${layer.fileCount} files / ${layer.symbolCount} symbols`,
        communityId: layer.id,
        layerId: layer.id,
        color: layer.color,
    })
}

function packageKnowledgeNode(pkg: CardsPackage, layer?: CardsLayer): CardsKnowledgeNode {
    return baseKnowledgeNode({
        id: pkg.nodeId,
        kind: 'package',
        label: pkg.title,
        subtitle: `${pkg.fileCount} files`,
        detail: `${pkg.islandCount} islands / spread ${pkg.spread.toFixed(2)}`,
        communityId: layer?.id ?? pkg.id,
        layerId: layer?.id,
        packageId: pkg.id,
        color: pkg.color,
    })
}

function fileKnowledgeNode(file: CardsFile, pkg?: CardsPackage, layer?: CardsLayer): CardsKnowledgeNode {
    return baseKnowledgeNode({
        id: file.nodeId,
        kind: 'file',
        label: file.name,
        subtitle: pkg?.title ?? file.packageId,
        detail: `${file.symbolCount} symbols / ${file.loc} LOC`,
        communityId: layer?.id ?? pkg?.id ?? file.packageId,
        layerId: layer?.id,
        packageId: pkg?.id ?? file.packageId,
        fileId: file.id,
        color: file.color,
    })
}

function symbolKnowledgeNode(symbol: CardsSymbol, file?: CardsFile, pkg?: CardsPackage, layer?: CardsLayer): CardsKnowledgeNode {
    return baseKnowledgeNode({
        id: symbol.nodeId,
        kind: 'symbol',
        label: symbol.name,
        subtitle: symbol.kind,
        detail: symbol.startLine && symbol.endLine ? `L${symbol.startLine}-L${symbol.endLine}` : `${symbol.loc} LOC`,
        communityId: layer?.id ?? pkg?.id ?? file?.packageId ?? symbol.fileId,
        layerId: layer?.id,
        packageId: pkg?.id ?? file?.packageId,
        fileId: file?.id ?? symbol.fileId,
        symbolId: symbol.id,
        color: file?.color ?? pkg?.color ?? layer?.color ?? DEFAULT_COLOR,
    })
}

function baseKnowledgeNode(input: Omit<CardsKnowledgeNode, 'sourceNodeId' | 'degree' | 'inDegree' | 'outDegree' | 'radius'>): CardsKnowledgeNode {
    return {
        ...input,
        sourceNodeId: input.id,
        color: input.color || DEFAULT_COLOR,
        degree: 0,
        inDegree: 0,
        outDegree: 0,
        radius: cardsKnowledgeNodeRadius(input.kind, 0),
    }
}

function hierarchyEdge(
    source: string,
    target: string,
    type: Extract<CardsKnowledgeEdgeType, 'contains' | 'defines'>,
    label: string,
    parentWeight: number,
): CardsKnowledgeEdge {
    const weight = Math.max(1, Math.min(8, Math.log1p(parentWeight)))
    return {
        id: `knowledge:${type}:${source}:${target}`,
        source,
        target,
        type,
        relType: type.toUpperCase(),
        label,
        weight,
        directed: true,
        visual: cardsKnowledgeEdgeVisual(type, weight),
    }
}

function accumulateEdge(edges: Map<string, CardsKnowledgeEdge>, next: CardsKnowledgeEdge) {
    const key = `${next.type}|${next.source}|${next.target}|${next.relType}`
    const current = edges.get(key)
    if (!current) {
        edges.set(key, next)
        return
    }
    const weight = current.weight + next.weight
    edges.set(key, {
        ...current,
        weight,
        label: current.label === next.label ? current.label : `${current.label}, ${next.label}`,
        aggregated: current.aggregated || next.aggregated,
        visual: cardsKnowledgeEdgeVisual(current.type, weight),
    })
}

function addNode(nodes: Map<string, CardsKnowledgeNode>, node: CardsKnowledgeNode) {
    if (!nodes.has(node.id)) nodes.set(node.id, node)
}

function buildLayerByPackage(model: CardsGraphModel): Map<string, CardsLayer> {
    if (model.layerByPackage.size > 0) return new Map(model.layerByPackage)
    const layerByPackage = new Map<string, CardsLayer>()
    for (const layer of model.layers) {
        for (const pkg of layer.packages) layerByPackage.set(pkg.id, layer)
    }
    return layerByPackage
}

function projectRelationEndpoint(
    model: CardsGraphModel,
    nodeId: string,
    nodes: Map<string, CardsKnowledgeNode>,
): string | null {
    if (nodes.has(nodeId)) return nodeId

    const selection = model.nodeToSelection.get(nodeId)
    if (!selection) return null
    return sourceNodeIdForSelection(selection, nodes)
}

function sourceNodeIdForSelection(selection: CardsSelection, nodes: Map<string, CardsKnowledgeNode>): string | null {
    if (nodes.has(selection.nodeId)) return selection.nodeId
    if (selection.kind === 'symbol' && selection.file && nodes.has(selection.file.nodeId)) return selection.file.nodeId
    if (selection.kind === 'file' && selection.pkg && nodes.has(selection.pkg.nodeId)) return selection.pkg.nodeId
    if (selection.kind === 'package' && nodes.has(selection.pkg.nodeId)) return selection.pkg.nodeId
    if (selection.kind === 'layer' && nodes.has(selection.layer.nodeId)) return selection.layer.nodeId
    return null
}

function edgeTypeForRelType(relType: string): CardsKnowledgeEdgeType {
    const normalized = relType.toUpperCase()
    if (normalized.includes('CALL')) return 'calls'
    if (normalized.includes('REFERENCE') || normalized.includes('IMPORT') || normalized.includes('USE')) return 'references'
    if (normalized.includes('READ')) return 'reads'
    if (normalized.includes('WRITE') || normalized.includes('MUTATE')) return 'writes'
    if (normalized.startsWith('CFG') || normalized.includes('CONTROL')) return 'cfg'
    return 'related'
}

function computeDegree(edges: CardsKnowledgeEdge[]): Map<string, { inDegree: number; outDegree: number }> {
    const degrees = new Map<string, { inDegree: number; outDegree: number }>()
    for (const edge of edges) {
        const source = degrees.get(edge.source) ?? { inDegree: 0, outDegree: 0 }
        source.outDegree += edge.weight
        degrees.set(edge.source, source)

        const target = degrees.get(edge.target) ?? { inDegree: 0, outDegree: 0 }
        target.inDegree += edge.weight
        degrees.set(edge.target, target)
    }
    return degrees
}

export function cardsKnowledgeNodeRadius(kind: CardsKnowledgeNodeKind, degree: number): number {
    const base = NODE_RADIUS_BASE[kind]
    return Math.round((base + Math.min(22, Math.sqrt(Math.max(0, degree)) * 3.4)) * 10) / 10
}

function compareNodes(a: CardsKnowledgeNode, b: CardsKnowledgeNode): number {
    return NODE_KIND_ORDER[a.kind] - NODE_KIND_ORDER[b.kind]
        || a.communityId.localeCompare(b.communityId)
        || a.label.localeCompare(b.label)
        || a.id.localeCompare(b.id)
}

function compareEdges(a: CardsKnowledgeEdge, b: CardsKnowledgeEdge): number {
    return EDGE_TYPE_ORDER[a.type] - EDGE_TYPE_ORDER[b.type]
        || a.source.localeCompare(b.source)
        || a.target.localeCompare(b.target)
        || a.relType.localeCompare(b.relType)
}

function compareRelations(a: CardsRelation, b: CardsRelation): number {
    return a.sourceNodeId.localeCompare(b.sourceNodeId)
        || a.targetNodeId.localeCompare(b.targetNodeId)
        || a.relType.localeCompare(b.relType)
        || a.id.localeCompare(b.id)
}

function sortedLayers(layers: CardsLayer[]): CardsLayer[] {
    return layers.slice().sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
}

function sortedPackages(packages: CardsPackage[]): CardsPackage[] {
    return packages.slice().sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
}

function sortedFiles(files: CardsFile[]): CardsFile[] {
    return files.slice().sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}

function sortedSymbols(symbols: CardsSymbol[]): CardsSymbol[] {
    return symbols.slice().sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}
