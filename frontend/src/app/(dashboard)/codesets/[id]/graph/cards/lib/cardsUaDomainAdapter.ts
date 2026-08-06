import {
    CARDS_DOMAIN_NODE_SIZE,
    createCardsDomainGraph,
    type CardsDomainFlowEdge,
    type CardsDomainFlowNode,
    type CardsDomainGraph,
    type CardsDomainGraphLayer,
    type CardsDomainNodeMetadata,
    type CardsDomainNodeSource,
    type CardsDomainTourStep,
} from './cardsDomainGraph'
import { parseCardsUaDomainGraph } from './cardsUaGraphGuards'
import type {
    CardsUaDomainEdge,
    CardsUaDomainEdgeType,
    CardsUaDomainGraph,
    CardsUaDomainNode,
    CardsUaDomainNodeType,
    CardsUaTourStep,
} from './cardsUaGraphTypes'
import { normalizeSourcePath } from './cardsViewUtils'

export type CardsUaDomainAdapterDiagnosticCode =
    | 'invalid_graph'
    | 'duplicate_node'
    | 'dangling_edge'
    | 'self_loop_edge'
    | 'dangling_tour_node'

export type CardsUaDomainAdapterDiagnostic = {
    code: CardsUaDomainAdapterDiagnosticCode
    message: string
    nodeId?: string
    edgeId?: string
    edgeType?: CardsUaDomainEdgeType
    source?: string
    target?: string
    missingEndpoint?: 'source' | 'target' | 'both'
    tourStepTitle?: string
    tourNodeId?: string
}

export type CardsUaDomainAdapterResult = {
    graph: CardsDomainGraph
    diagnostics: CardsUaDomainAdapterDiagnostic[]
}

const UA_DOMAIN_NODE_ORDER: Record<CardsUaDomainNodeType, number> = {
    domain: 0,
    flow: 1,
    step: 2,
}

const UA_DOMAIN_EDGE_ORDER: Record<CardsUaDomainEdgeType, number> = {
    contains_flow: 0,
    flow_step: 1,
    cross_domain: 2,
}

const UA_DOMAIN_NODE_COLORS: Record<CardsUaDomainNodeType, string> = {
    domain: '#d4a574',
    flow: '#7ba4c9',
    step: '#5a9e6f',
}

export function adaptCardsUaDomainGraph(value: unknown): CardsUaDomainAdapterResult {
    const graph = parseCardsUaDomainGraph(value)
    if (!graph) {
        return {
            graph: createCardsDomainGraph([], []),
            diagnostics: [{
                code: 'invalid_graph',
                message: 'Input is not a valid UA domain graph.',
            }],
        }
    }

    return adaptValidCardsUaDomainGraph(graph)
}

function adaptValidCardsUaDomainGraph(graph: CardsUaDomainGraph): CardsUaDomainAdapterResult {
    const diagnostics: CardsUaDomainAdapterDiagnostic[] = []
    const nodes = projectDomainNodes(graph.nodes, diagnostics)
    const nodeById = new Map(nodes.map((node) => [node.id, node]))
    const edges = projectDomainEdges(graph.edges, nodeById, diagnostics)
    const layers = projectDomainLayers(graph.layers, nodeById)
    const tour = projectDomainTour(graph.tour, nodeById, diagnostics)

    return {
        graph: createCardsDomainGraph(nodes, edges, layers, tour),
        diagnostics,
    }
}

function projectDomainNodes(
    nodes: CardsUaDomainNode[],
    diagnostics: CardsUaDomainAdapterDiagnostic[],
): CardsDomainFlowNode[] {
    const projected: CardsDomainFlowNode[] = []
    const seenNodeIds = new Set<string>()

    for (const node of sortedDomainNodes(nodes)) {
        if (seenNodeIds.has(node.id)) {
            diagnostics.push({
                code: 'duplicate_node',
                message: `Duplicate UA domain node skipped: ${node.id}.`,
                nodeId: node.id,
            })
            continue
        }
        seenNodeIds.add(node.id)
        projected.push(projectDomainNode(node, projected.length))
    }

    return projected
}

function projectDomainNode(node: CardsUaDomainNode, index: number): CardsDomainFlowNode {
    const size = CARDS_DOMAIN_NODE_SIZE[node.type]
    const meta = node.domainMeta ?? {}
    const packageId = readMetaString(meta, 'packageId')
    const fileId = readMetaString(meta, 'fileId')
    const filePath = node.filePath?.trim()
    const loc = readMetaNumber(meta, 'loc')
    const symbolCount = readMetaNumber(meta, 'symbolCount')
    const fileCount = readMetaNumber(meta, 'fileCount')
    const label = node.name.trim() || node.id
    const summary = node.summary.trim() || node.tags.join(', ') || node.type
    const metric = metricForDomainNode(node, { fileCount, loc, symbolCount })

    return {
        id: node.id,
        type: nodeTypeForDomainNode(node.type),
        position: seedPosition(index),
        data: {
            kind: node.type,
            label,
            summary,
            metric,
            accent: UA_DOMAIN_NODE_COLORS[node.type],
            sourceNodeId: sourceNodeIdForDomainNode(node, packageId, fileId),
            domainId: node.type === 'domain' ? node.id : readMetaString(meta, 'domainId'),
            flowId: node.type === 'flow' ? node.id : readMetaString(meta, 'flowId'),
            packageId,
            fileId,
            entryPoint: readMetaString(meta, 'entryPoint') || label,
            order: node.type === 'step' ? index + 1 : undefined,
            metadata: domainMetadataForNode(node, meta),
            source: domainSourceForNode(node, {
                fileId,
                filePath,
                packageId,
            }),
        },
        style: { width: size.width, height: size.height },
    }
}

function domainMetadataForNode(
    node: CardsUaDomainNode,
    meta: Record<string, unknown>,
): CardsDomainNodeMetadata {
    return {
        ...meta,
        tags: node.tags,
        complexity: node.complexity,
    }
}

function domainSourceForNode(
    node: CardsUaDomainNode,
    values: { fileId?: string; filePath?: string; packageId?: string },
): CardsDomainNodeSource {
    return {
        path: values.filePath || values.fileId,
        lineRange: node.lineRange,
        packageId: values.packageId,
        fileId: values.fileId,
        sourceNodeId: sourceNodeIdForDomainNode(node, values.packageId, values.fileId),
    }
}

function projectDomainEdges(
    edges: CardsUaDomainEdge[],
    nodeById: Map<string, CardsDomainFlowNode>,
    diagnostics: CardsUaDomainAdapterDiagnostic[],
): CardsDomainFlowEdge[] {
    const projected: CardsDomainFlowEdge[] = []
    const edgeIds = new Map<string, number>()

    for (const edge of sortedDomainEdges(edges)) {
        const endpoints = renderableEndpoints(edge)
        const edgeId = nextStableId(
            `domain:${edge.type}:${endpoints.source}:${endpoints.target}:${edge.direction}`,
            edgeIds,
        )
        const hasSource = nodeById.has(endpoints.source)
        const hasTarget = nodeById.has(endpoints.target)
        if (!hasSource || !hasTarget) {
            diagnostics.push({
                code: 'dangling_edge',
                message: `UA domain edge skipped because ${missingEndpointLabel(hasSource, hasTarget)} endpoint is missing.`,
                edgeId,
                edgeType: edge.type,
                source: endpoints.source,
                target: endpoints.target,
                missingEndpoint: missingEndpoint(hasSource, hasTarget),
            })
            continue
        }
        if (endpoints.source === endpoints.target) {
            diagnostics.push({
                code: 'self_loop_edge',
                message: `UA domain self-loop edge skipped: ${endpoints.source}.`,
                edgeId,
                edgeType: edge.type,
                source: endpoints.source,
                target: endpoints.target,
            })
            continue
        }

        const visual = domainEdgeVisual(edge.type, edge.weight)
        projected.push({
            id: edgeId,
            source: endpoints.source,
            target: endpoints.target,
            type: 'smoothstep',
            animated: edge.type === 'cross_domain',
            label: edge.type === 'cross_domain' ? String(Math.max(1, Math.round(edge.weight * 10))) : undefined,
            style: visual,
            labelStyle: { fill: 'rgba(245,240,235,.72)', fontSize: 10 },
            labelBgStyle: { fill: 'rgba(18,18,18,.88)', fillOpacity: 0.9 },
            labelBgPadding: [5, 3],
            labelBgBorderRadius: 4,
            data: {
                label: edge.description?.trim() || edge.type.replace(/_/g, ' '),
                relType: edge.type,
            },
        })
    }

    return projected.sort(compareCardsDomainEdges)
}

function projectDomainLayers(
    layers: CardsUaDomainGraph['layers'],
    nodeById: Map<string, CardsDomainFlowNode>,
): CardsDomainGraphLayer[] {
    if (layers.length > 0) {
        return layers
            .map((layer) => ({
                id: layer.id,
                name: layer.name,
                description: layer.description,
                nodeIds: layer.nodeIds.filter((nodeId) => nodeById.has(nodeId)),
            }))
            .filter((layer) => layer.nodeIds.length > 0)
    }

    return Array.from(nodeById.values())
        .filter((node) => node.data.kind === 'domain')
        .map((node) => ({
            id: node.id,
            name: node.data.label,
            description: node.data.summary,
            nodeIds: [node.id],
        }))
}

function projectDomainTour(
    tour: CardsUaTourStep[],
    nodeById: Map<string, CardsDomainFlowNode>,
    diagnostics: CardsUaDomainAdapterDiagnostic[],
): CardsDomainTourStep[] {
    return tour
        .slice()
        .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
        .map((step, index) => {
            const nodeIds: string[] = []
            for (const nodeId of step.nodeIds) {
                if (nodeById.has(nodeId)) {
                    nodeIds.push(nodeId)
                    continue
                }
                diagnostics.push({
                    code: 'dangling_tour_node',
                    message: `UA domain tour step references missing node: ${nodeId}.`,
                    tourStepTitle: step.title,
                    tourNodeId: nodeId,
                })
            }
            return {
                order: index,
                title: step.title,
                description: step.description,
                nodeIds,
                languageLesson: step.languageLesson,
            }
        })
        .filter((step) => step.nodeIds.length > 0)
}

function nodeTypeForDomainNode(type: CardsUaDomainNodeType): string {
    if (type === 'domain') return 'domain-cluster-card'
    if (type === 'flow') return 'domain-flow-card'
    return 'domain-step-card'
}

function sourceNodeIdForDomainNode(node: CardsUaDomainNode, packageId: string | undefined, fileId: string | undefined): string {
    if (node.type === 'flow' && packageId) return packageId
    if (node.type === 'step' && fileId) return fileId
    return node.id
}

function metricForDomainNode(
    node: CardsUaDomainNode,
    values: { fileCount?: number; loc?: number; symbolCount?: number },
): string {
    if (node.type === 'domain') {
        return `${node.tags.length || 1} domain`
    }
    if (node.type === 'flow') {
        return `${values.fileCount ?? 0} files`
    }
    const parts = [
        values.symbolCount !== undefined ? `${values.symbolCount} symbols` : '',
        values.loc !== undefined ? `${values.loc} LOC` : '',
    ].filter(Boolean)
    if (parts.length > 0) return parts.join(' · ')
    return normalizeSourcePath(node.filePath || node.id)
}

function domainEdgeVisual(type: CardsUaDomainEdgeType, weight: number): NonNullable<CardsDomainFlowEdge['style']> {
    const strokeWidth = Math.min(4.5, 1.1 + Math.log1p(Math.max(1, weight * 8)) * 0.9)
    if (type === 'contains_flow') {
        return { stroke: 'rgba(212,165,116,.42)', strokeWidth: 1.5, strokeDasharray: '7 5' }
    }
    if (type === 'flow_step') {
        return { stroke: 'rgba(90,158,111,.44)', strokeWidth: 1.35 }
    }
    return { stroke: 'rgba(167,139,250,.62)', strokeWidth, strokeDasharray: '8 5' }
}

function renderableEndpoints(edge: CardsUaDomainEdge): { source: string; target: string; directed: boolean } {
    if (edge.direction === 'backward') {
        return {
            source: edge.target,
            target: edge.source,
            directed: true,
        }
    }

    return {
        source: edge.source,
        target: edge.target,
        directed: edge.direction !== 'bidirectional',
    }
}

function sortedDomainNodes(nodes: CardsUaDomainNode[]): CardsUaDomainNode[] {
    return nodes.slice().sort(compareUaDomainNodes)
}

function sortedDomainEdges(edges: CardsUaDomainEdge[]): CardsUaDomainEdge[] {
    return edges.slice().sort(compareUaDomainEdges)
}

function compareUaDomainNodes(a: CardsUaDomainNode, b: CardsUaDomainNode): number {
    return UA_DOMAIN_NODE_ORDER[a.type] - UA_DOMAIN_NODE_ORDER[b.type]
        || a.name.localeCompare(b.name)
        || a.id.localeCompare(b.id)
}

function compareUaDomainEdges(a: CardsUaDomainEdge, b: CardsUaDomainEdge): number {
    const aEndpoints = renderableEndpoints(a)
    const bEndpoints = renderableEndpoints(b)
    return UA_DOMAIN_EDGE_ORDER[a.type] - UA_DOMAIN_EDGE_ORDER[b.type]
        || aEndpoints.source.localeCompare(bEndpoints.source)
        || aEndpoints.target.localeCompare(bEndpoints.target)
        || a.direction.localeCompare(b.direction)
        || (a.description ?? '').localeCompare(b.description ?? '')
        || a.weight - b.weight
}

function compareCardsDomainEdges(a: CardsDomainFlowEdge, b: CardsDomainFlowEdge): number {
    const aRelType = String(a.data?.relType ?? '')
    const bRelType = String(b.data?.relType ?? '')
    const aOrder = domainEdgeOrder(aRelType)
    const bOrder = domainEdgeOrder(bRelType)
    return aOrder - bOrder
        || a.source.localeCompare(b.source)
        || a.target.localeCompare(b.target)
        || a.id.localeCompare(b.id)
}

function domainEdgeOrder(value: string): number {
    return value === 'contains_flow'
        ? UA_DOMAIN_EDGE_ORDER.contains_flow
        : value === 'flow_step'
            ? UA_DOMAIN_EDGE_ORDER.flow_step
            : value === 'cross_domain'
                ? UA_DOMAIN_EDGE_ORDER.cross_domain
                : Number.MAX_SAFE_INTEGER
}

function readMetaString(meta: Record<string, unknown>, key: string): string | undefined {
    const value = meta[key]
    return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function readMetaNumber(meta: Record<string, unknown>, key: string): number | undefined {
    const value = meta[key]
    if (typeof value === 'number' && Number.isFinite(value)) return value
    return undefined
}

function seedPosition(index: number): { x: number; y: number } {
    const column = index % 4
    const row = Math.floor(index / 4)
    return { x: column * 340, y: row * 220 }
}

function missingEndpoint(hasSource: boolean, hasTarget: boolean): 'source' | 'target' | 'both' {
    if (!hasSource && !hasTarget) return 'both'
    return hasSource ? 'target' : 'source'
}

function missingEndpointLabel(hasSource: boolean, hasTarget: boolean): string {
    const missing = missingEndpoint(hasSource, hasTarget)
    return missing === 'both' ? 'source and target' : missing
}

function nextStableId(baseId: string, seenIds: Map<string, number>): string {
    const count = (seenIds.get(baseId) ?? 0) + 1
    seenIds.set(baseId, count)
    return count === 1 ? baseId : `${baseId}:${count}`
}
