import {
    cardsKnowledgeEdgeVisual,
    cardsKnowledgeNodeRadius,
    createCardsKnowledgeGraph,
    type CardsKnowledgeEdge,
    type CardsKnowledgeGraph,
    type CardsKnowledgeNode,
    type CardsKnowledgeTourStep,
} from './cardsKnowledgeGraph'
import { parseCardsUaKnowledgeGraph } from './cardsUaGraphGuards'
import type {
    CardsUaKnowledgeEdge,
    CardsUaKnowledgeEdgeType,
    CardsUaKnowledgeGraph,
    CardsUaKnowledgeNode,
    CardsUaKnowledgeNodeType,
    CardsUaTourStep,
} from './cardsUaGraphTypes'

export type CardsUaKnowledgeAdapterDiagnosticCode =
    | 'invalid_graph'
    | 'duplicate_node'
    | 'dangling_edge'
    | 'self_loop_edge'
    | 'dangling_tour_node'

export type CardsUaKnowledgeAdapterDiagnostic = {
    code: CardsUaKnowledgeAdapterDiagnosticCode
    message: string
    nodeId?: string
    edgeId?: string
    edgeType?: CardsUaKnowledgeEdgeType
    source?: string
    target?: string
    missingEndpoint?: 'source' | 'target' | 'both'
    tourStepTitle?: string
    tourNodeId?: string
}

export type CardsUaKnowledgeAdapterResult = {
    graph: CardsKnowledgeGraph
    diagnostics: CardsUaKnowledgeAdapterDiagnostic[]
}

const UA_KNOWLEDGE_NODE_ORDER: Record<CardsUaKnowledgeNodeType, number> = {
    article: 0,
    entity: 1,
    topic: 2,
    claim: 3,
    source: 4,
}

const UA_KNOWLEDGE_EDGE_ORDER: Record<CardsUaKnowledgeEdgeType, number> = {
    cites: 0,
    contradicts: 1,
    builds_on: 2,
    exemplifies: 3,
    categorized_under: 4,
    authored_by: 5,
    related: 6,
    mentions: 7,
    links_to: 8,
}

const UA_KNOWLEDGE_NODE_COLORS: Record<CardsUaKnowledgeNodeType, string> = {
    article: '#7ba4c9',
    entity: '#d4a574',
    topic: '#5a9e6f',
    claim: '#ef7373',
    source: '#94a3b8',
}

export function adaptCardsUaKnowledgeGraph(value: unknown): CardsUaKnowledgeAdapterResult {
    const graph = parseCardsUaKnowledgeGraph(value)
    if (!graph) {
        return {
            graph: emptyCardsKnowledgeGraph(),
            diagnostics: [{
                code: 'invalid_graph',
                message: 'Input is not a valid UA knowledge graph.',
            }],
        }
    }

    return adaptValidCardsUaKnowledgeGraph(graph)
}

function adaptValidCardsUaKnowledgeGraph(graph: CardsUaKnowledgeGraph): CardsUaKnowledgeAdapterResult {
    const diagnostics: CardsUaKnowledgeAdapterDiagnostic[] = []
    const nodes = projectKnowledgeNodes(graph.nodes, diagnostics)
    const nodeById = new Map(nodes.map((node) => [node.id, node]))
    const edges = projectKnowledgeEdges(graph.edges, nodeById, diagnostics)
    const enrichedNodes = applyKnowledgeDegrees(nodes, edges)
    const enrichedNodeById = new Map(enrichedNodes.map((node) => [node.id, node]))
    const tour = projectKnowledgeTour(graph.tour, enrichedNodeById, diagnostics)

    return {
        graph: createCardsKnowledgeGraph(enrichedNodes, edges, tour),
        diagnostics,
    }
}

function projectKnowledgeNodes(
    nodes: CardsUaKnowledgeNode[],
    diagnostics: CardsUaKnowledgeAdapterDiagnostic[],
): CardsKnowledgeNode[] {
    const projected: CardsKnowledgeNode[] = []
    const seenNodeIds = new Set<string>()

    for (const node of sortedKnowledgeNodes(nodes)) {
        if (seenNodeIds.has(node.id)) {
            diagnostics.push({
                code: 'duplicate_node',
                message: `Duplicate UA knowledge node skipped: ${node.id}.`,
                nodeId: node.id,
            })
            continue
        }
        seenNodeIds.add(node.id)

        projected.push({
            id: node.id,
            sourceNodeId: node.id,
            kind: node.type,
            label: node.name,
            subtitle: subtitleForKnowledgeNode(node),
            detail: detailForKnowledgeNode(node),
            communityId: communityIdForKnowledgeNode(node),
            color: UA_KNOWLEDGE_NODE_COLORS[node.type],
            degree: 0,
            inDegree: 0,
            outDegree: 0,
            radius: cardsKnowledgeNodeRadius(node.type, 0),
            meta: node.knowledgeMeta,
            tags: node.tags,
        })
    }

    return projected
}

function projectKnowledgeEdges(
    edges: CardsUaKnowledgeEdge[],
    nodeById: Map<string, CardsKnowledgeNode>,
    diagnostics: CardsUaKnowledgeAdapterDiagnostic[],
): CardsKnowledgeEdge[] {
    const projected: CardsKnowledgeEdge[] = []
    const edgeIds = new Map<string, number>()

    for (const edge of sortedKnowledgeEdges(edges)) {
        const endpoints = renderableEndpoints(edge)
        const edgeId = nextStableId(
            `knowledge:${edge.type}:${endpoints.source}:${endpoints.target}:${edge.direction}`,
            edgeIds,
        )
        const hasSource = nodeById.has(endpoints.source)
        const hasTarget = nodeById.has(endpoints.target)

        if (!hasSource || !hasTarget) {
            diagnostics.push({
                code: 'dangling_edge',
                message: `UA knowledge edge skipped because ${missingEndpointLabel(hasSource, hasTarget)} endpoint is missing.`,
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
                message: `UA knowledge self-loop edge skipped: ${endpoints.source}.`,
                edgeId,
                edgeType: edge.type,
                source: endpoints.source,
                target: endpoints.target,
            })
            continue
        }

        projected.push({
            id: edgeId,
            source: endpoints.source,
            target: endpoints.target,
            type: edge.type,
            relType: edge.type,
            label: labelForKnowledgeEdge(edge),
            weight: edge.weight,
            directed: endpoints.directed,
            visual: cardsKnowledgeEdgeVisual(edge.type, edge.weight),
        })
    }

    return projected.sort(compareCardsKnowledgeEdges)
}

function applyKnowledgeDegrees(nodes: CardsKnowledgeNode[], edges: CardsKnowledgeEdge[]): CardsKnowledgeNode[] {
    const degreeByNode = new Map<string, { inDegree: number; outDegree: number }>()

    for (const edge of edges) {
        const source = degreeByNode.get(edge.source) ?? { inDegree: 0, outDegree: 0 }
        const target = degreeByNode.get(edge.target) ?? { inDegree: 0, outDegree: 0 }

        if (edge.directed) {
            source.outDegree += edge.weight
            target.inDegree += edge.weight
        } else {
            source.inDegree += edge.weight / 2
            source.outDegree += edge.weight / 2
            target.inDegree += edge.weight / 2
            target.outDegree += edge.weight / 2
        }

        degreeByNode.set(edge.source, source)
        degreeByNode.set(edge.target, target)
    }

    return nodes
        .map((node) => {
            const degree = degreeByNode.get(node.id) ?? { inDegree: 0, outDegree: 0 }
            const totalDegree = degree.inDegree + degree.outDegree
            return {
                ...node,
                degree: totalDegree,
                inDegree: degree.inDegree,
                outDegree: degree.outDegree,
                radius: cardsKnowledgeNodeRadius(node.kind, totalDegree),
            }
        })
        .sort(compareCardsKnowledgeNodes)
}

function projectKnowledgeTour(
    tour: CardsUaTourStep[],
    nodeById: Map<string, CardsKnowledgeNode>,
    diagnostics: CardsUaKnowledgeAdapterDiagnostic[],
): CardsKnowledgeTourStep[] {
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
                    message: `UA knowledge tour step references missing node: ${nodeId}.`,
                    tourStepTitle: step.title,
                    tourNodeId: nodeId,
                })
            }
            return {
                order: index + 1,
                title: step.title,
                description: step.description,
                nodeIds,
                languageLesson: step.languageLesson,
            }
        })
        .filter((step) => step.nodeIds.length > 0)
}

function renderableEndpoints(edge: CardsUaKnowledgeEdge): { source: string; target: string; directed: boolean } {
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

function sortedKnowledgeNodes(nodes: CardsUaKnowledgeNode[]): CardsUaKnowledgeNode[] {
    return nodes.slice().sort(compareUaKnowledgeNodes)
}

function sortedKnowledgeEdges(edges: CardsUaKnowledgeEdge[]): CardsUaKnowledgeEdge[] {
    return edges.slice().sort(compareUaKnowledgeEdges)
}

function compareUaKnowledgeNodes(a: CardsUaKnowledgeNode, b: CardsUaKnowledgeNode): number {
    return UA_KNOWLEDGE_NODE_ORDER[a.type] - UA_KNOWLEDGE_NODE_ORDER[b.type]
        || communityIdForKnowledgeNode(a).localeCompare(communityIdForKnowledgeNode(b))
        || a.name.localeCompare(b.name)
        || a.id.localeCompare(b.id)
}

function compareUaKnowledgeEdges(a: CardsUaKnowledgeEdge, b: CardsUaKnowledgeEdge): number {
    const aEndpoints = renderableEndpoints(a)
    const bEndpoints = renderableEndpoints(b)
    return UA_KNOWLEDGE_EDGE_ORDER[a.type] - UA_KNOWLEDGE_EDGE_ORDER[b.type]
        || aEndpoints.source.localeCompare(bEndpoints.source)
        || aEndpoints.target.localeCompare(bEndpoints.target)
        || a.direction.localeCompare(b.direction)
        || (a.description ?? '').localeCompare(b.description ?? '')
        || a.weight - b.weight
}

function compareCardsKnowledgeNodes(a: CardsKnowledgeNode, b: CardsKnowledgeNode): number {
    return UA_KNOWLEDGE_NODE_ORDER[a.kind as CardsUaKnowledgeNodeType] - UA_KNOWLEDGE_NODE_ORDER[b.kind as CardsUaKnowledgeNodeType]
        || a.communityId.localeCompare(b.communityId)
        || a.label.localeCompare(b.label)
        || a.id.localeCompare(b.id)
}

function compareCardsKnowledgeEdges(a: CardsKnowledgeEdge, b: CardsKnowledgeEdge): number {
    return UA_KNOWLEDGE_EDGE_ORDER[a.type as CardsUaKnowledgeEdgeType] - UA_KNOWLEDGE_EDGE_ORDER[b.type as CardsUaKnowledgeEdgeType]
        || a.source.localeCompare(b.source)
        || a.target.localeCompare(b.target)
        || a.relType.localeCompare(b.relType)
        || a.id.localeCompare(b.id)
}

function subtitleForKnowledgeNode(node: CardsUaKnowledgeNode): string {
    const category = node.knowledgeMeta?.category?.trim()
    return category ? `${node.type} / ${category}` : node.type
}

function detailForKnowledgeNode(node: CardsUaKnowledgeNode): string {
    const content = node.knowledgeMeta?.content?.trim()
    if (content) return content
    const excerpt = node.knowledgeMeta?.excerpt?.trim()
    if (excerpt) return excerpt
    if (node.summary.trim()) return node.summary
    return node.tags.length > 0 ? node.tags.join(', ') : node.type
}

function communityIdForKnowledgeNode(node: CardsUaKnowledgeNode): string {
    const category = node.knowledgeMeta?.category?.trim()
    if (category) return `category:${category.toLowerCase()}`
    return `type:${node.type}`
}

function labelForKnowledgeEdge(edge: CardsUaKnowledgeEdge): string {
    return edge.description?.trim() || edge.type.replace(/_/g, ' ')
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

function emptyCardsKnowledgeGraph(): CardsKnowledgeGraph {
    return createCardsKnowledgeGraph([], [])
}
