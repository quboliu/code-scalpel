import Graph from 'graphology'
import louvain from 'graphology-communities-louvain'

export type CardsContainerNodeInput = {
    id: string
    path?: string | null
}

export type CardsContainerEdgeInput = {
    source: string
    target: string
    type?: string | null
}

export type CardsDerivedContainer = {
    id: string
    name: string
    nodeIds: string[]
    strategy: 'folder' | 'community'
}

export type CardsContainerDeriveResult = {
    containers: CardsDerivedContainer[]
    ungrouped: string[]
}

export type CardsContainerAggregation = {
    sourceContainerId: string
    targetContainerId: string
    count: number
    edgeTypes: string[]
}

export type CardsContainerEdgeBuckets = {
    intraContainer: CardsContainerEdgeInput[]
    interContainerAggregated: CardsContainerAggregation[]
}

export type CardsContainerOptions = {
    minBucketCount?: number
    maxConcentration?: number
    minNodesForSuppression?: number
}

const DEFAULT_MIN_BUCKET_COUNT = 2
const DEFAULT_MAX_CONCENTRATION = 0.7
const DEFAULT_MIN_NODES_FOR_SUPPRESSION = 3
const ROOT_BUCKET = '~'

export function deriveCardsContainers(
    nodes: CardsContainerNodeInput[],
    edges: CardsContainerEdgeInput[],
    options: CardsContainerOptions = {},
): CardsContainerDeriveResult {
    if (nodes.length === 0) return { containers: [], ungrouped: [] }

    const minBucketCount = options.minBucketCount ?? DEFAULT_MIN_BUCKET_COUNT
    const maxConcentration = options.maxConcentration ?? DEFAULT_MAX_CONCENTRATION
    const minNodesForSuppression = options.minNodesForSuppression ?? DEFAULT_MIN_NODES_FOR_SUPPRESSION

    const { groups, rooted } = groupByFolder(nodes)
    const useCommunity = shouldFallbackToCommunity(groups, rooted, nodes.length, minBucketCount, maxConcentration)
    const initialContainers = useCommunity
        ? communityContainers(nodes, edges)
        : folderContainers(groups, rooted)

    const containers: CardsDerivedContainer[] = []
    const ungrouped: string[] = []

    for (const container of initialContainers) {
        const sortedNodeIds = [...container.nodeIds].sort((a, b) => a.localeCompare(b))
        if (nodes.length >= minNodesForSuppression && sortedNodeIds.length === 1) {
            ungrouped.push(sortedNodeIds[0])
            continue
        }
        containers.push({ ...container, nodeIds: sortedNodeIds })
    }

    return {
        containers: containers.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
        ungrouped: ungrouped.sort((a, b) => a.localeCompare(b)),
    }
}

export function aggregateCardsContainerEdges(
    edges: CardsContainerEdgeInput[],
    nodeToContainer: Map<string, string>,
): CardsContainerEdgeBuckets {
    const intraContainer: CardsContainerEdgeInput[] = []
    const interBuckets = new Map<string, {
        sourceContainerId: string
        targetContainerId: string
        count: number
        edgeTypes: Set<string>
    }>()

    for (const edge of edges) {
        const sourceContainerId = nodeToContainer.get(edge.source)
        const targetContainerId = nodeToContainer.get(edge.target)
        if (!sourceContainerId || !targetContainerId) continue
        if (sourceContainerId === targetContainerId) {
            intraContainer.push(edge)
            continue
        }

        const key = `${sourceContainerId.length}:${sourceContainerId}\u0000${targetContainerId}`
        const existing = interBuckets.get(key)
        if (existing) {
            existing.count += 1
            if (edge.type) existing.edgeTypes.add(edge.type)
        } else {
            interBuckets.set(key, {
                sourceContainerId,
                targetContainerId,
                count: 1,
                edgeTypes: new Set(edge.type ? [edge.type] : []),
            })
        }
    }

    return {
        intraContainer,
        interContainerAggregated: Array.from(interBuckets.values())
            .map((bucket) => ({
                sourceContainerId: bucket.sourceContainerId,
                targetContainerId: bucket.targetContainerId,
                count: bucket.count,
                edgeTypes: Array.from(bucket.edgeTypes).sort((a, b) => a.localeCompare(b)),
            }))
            .sort((a, b) => b.count - a.count || a.sourceContainerId.localeCompare(b.sourceContainerId) || a.targetContainerId.localeCompare(b.targetContainerId)),
    }
}

function folderContainers(groups: Map<string, string[]>, rooted: string[]): CardsDerivedContainer[] {
    const containers = Array.from(groups.entries()).map(([name, nodeIds]) => ({
        id: `container:folder:${name}`,
        name,
        nodeIds,
        strategy: 'folder' as const,
    }))
    if (rooted.length > 0) {
        containers.push({
            id: `container:folder:${ROOT_BUCKET}`,
            name: ROOT_BUCKET,
            nodeIds: rooted,
            strategy: 'folder' as const,
        })
    }
    return containers
}

function communityContainers(nodes: CardsContainerNodeInput[], edges: CardsContainerEdgeInput[]): CardsDerivedContainer[] {
    const communities = detectLouvainCommunities(nodes.map((node) => node.id), edges)
    return communities.map((nodeIds, index) => ({
        id: `container:community:${index + 1}`,
        name: index < 26 ? `Cluster ${String.fromCharCode(65 + index)}` : `Cluster ${index + 1}`,
        nodeIds,
        strategy: 'community' as const,
    }))
}

function groupByFolder(nodes: CardsContainerNodeInput[]): { groups: Map<string, string[]>; rooted: string[] } {
    const paths = nodes.map((node) => normalizedPath(node.path)).filter((path): path is string => !!path)
    const lcp = commonDirectoryPrefix(paths)
    const groups = new Map<string, string[]>()
    const rooted: string[] = []

    for (const node of nodes) {
        const path = normalizedPath(node.path)
        if (!path) {
            rooted.push(node.id)
            continue
        }
        const stripped = path.slice(lcp.length)
        if (!stripped.includes('/')) {
            rooted.push(node.id)
            continue
        }
        const segment = firstSegment(stripped)
        const group = groups.get(segment) ?? []
        group.push(node.id)
        groups.set(segment, group)
    }

    return { groups, rooted }
}

function shouldFallbackToCommunity(
    groups: Map<string, string[]>,
    rooted: string[],
    totalNodes: number,
    minBucketCount: number,
    maxConcentration: number,
): boolean {
    const bucketCount = groups.size + (rooted.length > 0 ? 1 : 0)
    if (bucketCount < minBucketCount) return true
    for (const group of Array.from(groups.values())) {
        if (group.length / totalNodes > maxConcentration) return true
    }
    return rooted.length / totalNodes > maxConcentration
}

function commonDirectoryPrefix(paths: string[]): string {
    if (paths.length === 0) return ''
    const dirs = paths.map((path) => {
        const slash = path.lastIndexOf('/')
        return slash >= 0 ? path.slice(0, slash) : ''
    })
    let prefix = dirs[0] ?? ''
    for (const dir of dirs) {
        while (!dir.startsWith(prefix)) {
            prefix = prefix.slice(0, -1)
            if (!prefix) return ''
        }
    }
    const slash = prefix.lastIndexOf('/')
    return slash >= 0 ? prefix.slice(0, slash + 1) : ''
}

function firstSegment(path: string): string {
    const slash = path.indexOf('/')
    return slash >= 0 ? path.slice(0, slash) : path
}

function normalizedPath(path: string | null | undefined): string | null {
    const normalized = (path ?? '').trim().replace(/\\/g, '/').replace(/^\/+/, '')
    return normalized || null
}

function detectLouvainCommunities(nodeIds: string[], edges: CardsContainerEdgeInput[]): string[][] {
    const sortedNodeIds = [...nodeIds].sort((a, b) => a.localeCompare(b))
    const validNodeIds = new Set(sortedNodeIds)
    const graph = new Graph({ type: 'undirected', multi: false })
    for (const nodeId of sortedNodeIds) graph.addNode(nodeId)

    const connectedNodeIds = new Set<string>()
    const graphEdges = new Map<string, [string, string]>()
    for (const edge of edges) {
        if (!validNodeIds.has(edge.source) || !validNodeIds.has(edge.target) || edge.source === edge.target) continue
        const [source, target] = orderedPair(edge.source, edge.target)
        graphEdges.set(stablePairKey(source, target), [source, target])
        connectedNodeIds.add(source)
        connectedNodeIds.add(target)
    }
    for (const [source, target] of Array.from(graphEdges.values()).sort((a, b) => stablePairKey(a[0], a[1]).localeCompare(stablePairKey(b[0], b[1])))) {
        graph.addEdge(source, target)
    }

    const detected = louvain(graph) as Record<string, number | undefined>
    const byCommunity = new Map<string, string[]>()
    for (const nodeId of sortedNodeIds) {
        const community = detected[nodeId]
        const communityKey = connectedNodeIds.has(nodeId) && typeof community === 'number' && Number.isFinite(community)
            ? `louvain:${community}`
            : `isolated:${nodeId}`
        const bucket = byCommunity.get(communityKey) ?? []
        bucket.push(nodeId)
        byCommunity.set(communityKey, bucket)
    }

    return Array.from(byCommunity.values())
        .map((ids) => ids.sort((a, b) => a.localeCompare(b)))
        .sort((a, b) => b.length - a.length || stableCommunityKey(a).localeCompare(stableCommunityKey(b)))
}

function orderedPair(a: string, b: string): [string, string] {
    return a.localeCompare(b) <= 0 ? [a, b] : [b, a]
}

function stablePairKey(source: string, target: string): string {
    return `${source.length}:${source}\u0000${target.length}:${target}`
}

function stableCommunityKey(nodeIds: string[]): string {
    return nodeIds.map((nodeId) => `${nodeId.length}:${nodeId}`).join('\u0000')
}
