import {
    forceCenter,
    forceCollide,
    forceLink,
    forceManyBody,
    forceSimulation,
    forceX,
    forceY,
    type SimulationLinkDatum,
    type SimulationNodeDatum,
} from 'd3-force'

import type { CardsKnowledgeEdge, CardsKnowledgeGraphInput, CardsKnowledgeNode } from './cardsKnowledgeGraph'
import {
    CARDS_PERFORMANCE_BUDGETS,
    checkCardsGraphBudget,
    type CardsPerformanceBudgetState,
} from './cardsPerformanceBudget'

export type CardsKnowledgePositionedNode = CardsKnowledgeNode & {
    x: number
    y: number
}

export type CardsKnowledgeLayoutOptions = {
    width?: number
    height?: number
    ticks?: number
    seed?: number
}

export type CardsKnowledgeLayoutResult = {
    nodes: CardsKnowledgePositionedNode[]
    edges: CardsKnowledgeEdge[]
    bounds: {
        minX: number
        minY: number
        maxX: number
        maxY: number
        width: number
        height: number
    }
    seed: number
    mode: 'force' | 'fallback'
    budget: CardsPerformanceBudgetState
}

export type CardsKnowledgeLayoutMemo = {
    (graph: CardsKnowledgeGraphInput, options?: CardsKnowledgeLayoutOptions): CardsKnowledgeLayoutResult
    clear: () => void
    size: () => number
}

export type CardsKnowledgeLayoutMemoOptions = {
    maxEntries?: number
    layout?: (graph: CardsKnowledgeGraphInput, options?: CardsKnowledgeLayoutOptions) => CardsKnowledgeLayoutResult
}

type CardsKnowledgeSimNode = SimulationNodeDatum & {
    id: string
    radius: number
    communityId: string
}

type CardsKnowledgeSimLink = SimulationLinkDatum<CardsKnowledgeSimNode> & {
    source: string | CardsKnowledgeSimNode
    target: string | CardsKnowledgeSimNode
    type: CardsKnowledgeEdge['type']
    weight: number
}

const DEFAULT_WIDTH = 1200
const DEFAULT_HEIGHT = 800
const DEFAULT_SEED = 20260619
const DEFAULT_LAYOUT_CACHE_ENTRIES = 12

export function layoutCardsKnowledgeGraph(
    graph: CardsKnowledgeGraphInput,
    options: CardsKnowledgeLayoutOptions = {},
): CardsKnowledgeLayoutResult {
    const seed = options.seed ?? DEFAULT_SEED
    const width = options.width ?? DEFAULT_WIDTH
    const height = options.height ?? DEFAULT_HEIGHT
    const nodes = graph.nodes.slice().sort(compareLayoutNodes)
    const edges = graph.edges.slice().sort(compareLayoutEdges)
    const budget = getCardsKnowledgeLayoutBudgetState({ nodes: nodes.length, edges: edges.length })

    if (nodes.length === 0) {
        return {
            nodes: [],
            edges,
            bounds: emptyBounds(),
            seed,
            mode: 'fallback',
            budget,
        }
    }

    const fallbackPositions = createCardsKnowledgeFallbackPositions(nodes, { width, height, seed })
    if (!budget.allowed) {
        const fallbackNodes = graph.nodes.map((node) => {
            const position = fallbackPositions.get(node.id) ?? { x: 0, y: 0 }
            return {
                ...node,
                x: position.x,
                y: position.y,
            }
        })
        return {
            nodes: fallbackNodes,
            edges,
            bounds: graphBounds(fallbackNodes),
            seed,
            mode: 'fallback',
            budget,
        }
    }

    const nodeIds = new Set(nodes.map((node) => node.id))
    const simNodes = nodes.map((node) => {
        const position = fallbackPositions.get(node.id) ?? { x: 0, y: 0 }
        return {
            id: node.id,
            radius: node.radius,
            communityId: node.communityId,
            x: position.x,
            y: position.y,
        }
    })
    const simLinks: CardsKnowledgeSimLink[] = edges
        .filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target) && edge.source !== edge.target)
        .map((edge) => ({
            source: edge.source,
            target: edge.target,
            type: edge.type,
            weight: edge.weight,
        }))
    const communityCenters = communityCenterMap(nodes, width, height)
    const ticks = options.ticks ?? defaultLayoutTicks(nodes.length)
    const simulation = forceSimulation<CardsKnowledgeSimNode>(simNodes)
        .randomSource(makePrng(seed))
        .force(
            'link',
            forceLink<CardsKnowledgeSimNode, CardsKnowledgeSimLink>(simLinks)
                .id((node) => node.id)
                .distance((link) => linkDistance(link))
                .strength((link) => linkStrength(link)),
        )
        .force('charge', forceManyBody<CardsKnowledgeSimNode>().strength((node) => -Math.max(42, node.radius * 14)).distanceMax(Math.max(width, height)))
        .force('center', forceCenter(0, 0).strength(0.035))
        .force('collide', forceCollide<CardsKnowledgeSimNode>().radius((node) => node.radius + 14).strength(0.9))
        .force('clusterX', forceX<CardsKnowledgeSimNode>((node) => communityCenters.get(node.communityId)?.x ?? 0).strength(0.18))
        .force('clusterY', forceY<CardsKnowledgeSimNode>((node) => communityCenters.get(node.communityId)?.y ?? 0).strength(0.18))

    simulation.tick(ticks)
    simulation.stop()

    const positions = new Map(simNodes.map((node) => [node.id, {
        x: roundPosition(node.x ?? 0),
        y: roundPosition(node.y ?? 0),
    }]))
    const positionedNodes = graph.nodes.map((node) => {
        const position = positions.get(node.id) ?? fallbackPositions.get(node.id) ?? { x: 0, y: 0 }
        return {
            ...node,
            x: position.x,
            y: position.y,
        }
    })

    return {
        nodes: positionedNodes,
        edges,
        bounds: graphBounds(positionedNodes),
        seed,
        mode: 'force',
        budget,
    }
}

export function getCardsKnowledgeLayoutBudgetState(size: { nodes: number; edges: number }): CardsPerformanceBudgetState {
    return checkCardsGraphBudget(size, CARDS_PERFORMANCE_BUDGETS.knowledgeLayout)
}

export function cardsKnowledgeLayoutCacheKey(
    graph: CardsKnowledgeGraphInput,
    options: CardsKnowledgeLayoutOptions = {},
): string {
    const seed = options.seed ?? DEFAULT_SEED
    const width = options.width ?? DEFAULT_WIDTH
    const height = options.height ?? DEFAULT_HEIGHT
    const ticks = options.ticks ?? defaultLayoutTicks(graph.nodes.length)
    const nodes = graph.nodes
        .slice()
        .sort(compareLayoutNodes)
        .map((node) => [
            node.id,
            node.kind,
            node.label,
            node.communityId,
            stableNumber(node.radius),
        ].join(':'))
        .join('|')
    const edges = graph.edges
        .slice()
        .sort(compareLayoutEdges)
        .map((edge) => [
            edge.source,
            edge.target,
            edge.type,
            edge.relType,
            stableNumber(edge.weight),
        ].join(':'))
        .join('|')
    return [
        'cards-knowledge-layout-v1',
        `width=${stableNumber(width)}`,
        `height=${stableNumber(height)}`,
        `seed=${stableNumber(seed)}`,
        `ticks=${stableNumber(ticks)}`,
        `nodes=${nodes}`,
        `edges=${edges}`,
    ].join('\n')
}

export function createCardsKnowledgeLayoutMemo(options: CardsKnowledgeLayoutMemoOptions = {}): CardsKnowledgeLayoutMemo {
    const maxEntries = Math.max(1, Math.floor(options.maxEntries ?? DEFAULT_LAYOUT_CACHE_ENTRIES))
    const layout = options.layout ?? layoutCardsKnowledgeGraph
    const cache = new Map<string, CardsKnowledgeLayoutResult>()
    const memo = ((graph: CardsKnowledgeGraphInput, layoutOptions: CardsKnowledgeLayoutOptions = {}) => {
        const key = cardsKnowledgeLayoutCacheKey(graph, layoutOptions)
        const cached = cache.get(key)
        if (cached) {
            cache.delete(key)
            cache.set(key, cached)
            return cached
        }
        const result = layout(graph, layoutOptions)
        cache.set(key, result)
        while (cache.size > maxEntries) {
            const oldestKey = cache.keys().next().value
            if (oldestKey === undefined) break
            cache.delete(oldestKey)
        }
        return result
    }) as CardsKnowledgeLayoutMemo
    memo.clear = () => cache.clear()
    memo.size = () => cache.size
    return memo
}

export const memoizedCardsKnowledgeLayout = createCardsKnowledgeLayoutMemo()

export function createCardsKnowledgeFallbackPositions(
    nodes: CardsKnowledgeNode[],
    options: Required<Pick<CardsKnowledgeLayoutOptions, 'width' | 'height' | 'seed'>>,
): Map<string, { x: number; y: number }> {
    const sortedNodes = nodes.slice().sort(compareLayoutNodes)
    const communityCenters = communityCenterMap(sortedNodes, options.width, options.height)
    const indexByCommunity = new Map<string, number>()
    const result = new Map<string, { x: number; y: number }>()

    for (const node of sortedNodes) {
        const index = indexByCommunity.get(node.communityId) ?? 0
        indexByCommunity.set(node.communityId, index + 1)
        const center = communityCenters.get(node.communityId) ?? { x: 0, y: 0 }
        const ring = Math.floor(Math.sqrt(index))
        const angle = deterministicAngle(`${node.id}:${options.seed}`)
        const distance = 34 + ring * 58 + deterministicUnit(`${options.seed}:${node.id}:distance`) * 18
        result.set(node.id, {
            x: roundPosition(center.x + Math.cos(angle) * distance),
            y: roundPosition(center.y + Math.sin(angle) * distance),
        })
    }

    return result
}

function communityCenterMap(nodes: CardsKnowledgeNode[], width: number, height: number): Map<string, { x: number; y: number }> {
    const communityIds = Array.from(new Set(nodes.map((node) => node.communityId))).sort((a, b) => a.localeCompare(b))
    const radius = Math.max(240, Math.min(1800, Math.max(width, height) * 0.34 + communityIds.length * 28))
    const result = new Map<string, { x: number; y: number }>()

    if (communityIds.length === 1) {
        result.set(communityIds[0], { x: 0, y: 0 })
        return result
    }

    communityIds.forEach((communityId, index) => {
        const angle = (-Math.PI / 2) + (2 * Math.PI * index) / communityIds.length
        result.set(communityId, {
            x: roundPosition(Math.cos(angle) * radius),
            y: roundPosition(Math.sin(angle) * radius * 0.72),
        })
    })

    return result
}

function linkDistance(link: CardsKnowledgeSimLink): number {
    if (link.type === 'contains') return 92
    if (link.type === 'defines') return 76
    if (link.type === 'calls') return 145
    if (link.type === 'references') return 170
    return 190
}

function linkStrength(link: CardsKnowledgeSimLink): number {
    const weightBoost = Math.min(0.16, Math.log1p(link.weight) * 0.035)
    if (link.type === 'contains') return 0.38 + weightBoost
    if (link.type === 'defines') return 0.32 + weightBoost
    if (link.type === 'calls') return 0.18 + weightBoost
    return 0.12 + weightBoost
}

function graphBounds(nodes: CardsKnowledgePositionedNode[]): CardsKnowledgeLayoutResult['bounds'] {
    if (nodes.length === 0) return emptyBounds()

    const minX = Math.min(...nodes.map((node) => node.x - node.radius))
    const minY = Math.min(...nodes.map((node) => node.y - node.radius))
    const maxX = Math.max(...nodes.map((node) => node.x + node.radius))
    const maxY = Math.max(...nodes.map((node) => node.y + node.radius))

    return {
        minX: roundPosition(minX),
        minY: roundPosition(minY),
        maxX: roundPosition(maxX),
        maxY: roundPosition(maxY),
        width: roundPosition(maxX - minX),
        height: roundPosition(maxY - minY),
    }
}

function emptyBounds(): CardsKnowledgeLayoutResult['bounds'] {
    return {
        minX: 0,
        minY: 0,
        maxX: 0,
        maxY: 0,
        width: 0,
        height: 0,
    }
}

function compareLayoutNodes(a: CardsKnowledgeNode, b: CardsKnowledgeNode): number {
    return a.communityId.localeCompare(b.communityId)
        || a.kind.localeCompare(b.kind)
        || a.label.localeCompare(b.label)
        || a.id.localeCompare(b.id)
}

function compareLayoutEdges(a: CardsKnowledgeEdge, b: CardsKnowledgeEdge): number {
    return a.source.localeCompare(b.source)
        || a.target.localeCompare(b.target)
        || a.type.localeCompare(b.type)
        || a.relType.localeCompare(b.relType)
}

function defaultLayoutTicks(nodeCount: number): number {
    return Math.max(90, Math.min(240, 120 + nodeCount * 3))
}

function deterministicAngle(value: string): number {
    return deterministicUnit(value) * Math.PI * 2
}

function deterministicUnit(value: string): number {
    return hashString(value) / 0xffffffff
}

function hashString(value: string): number {
    let hash = 2166136261
    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index)
        hash = Math.imul(hash, 16777619)
    }
    return hash >>> 0
}

function makePrng(seed: number): () => number {
    let state = (seed >>> 0) || 1
    return () => {
        state ^= state << 13
        state ^= state >>> 17
        state ^= state << 5
        return ((state >>> 0) / 0xffffffff)
    }
}

function roundPosition(value: number): number {
    return Math.round(value * 1000) / 1000
}

function stableNumber(value: number): string {
    return Number.isFinite(value) ? String(Math.round(value * 1000) / 1000) : '0'
}
