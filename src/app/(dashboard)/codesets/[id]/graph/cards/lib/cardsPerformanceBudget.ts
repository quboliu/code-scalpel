export type CardsGraphSize = {
    nodes: number
    edges: number
}

export type CardsGraphSizeBudget = {
    label: string
    maxNodes: number
    maxEdges: number
}

export type CardsBfsBudget = {
    label: string
    maxVisitedNodes: number
    maxEdges: number
}

export type CardsSvgExportBudget = CardsGraphSizeBudget & {
    maxPixels: number
}

export type CardsPerformanceBudgetState = CardsGraphSize & {
    allowed: boolean
    label: string
    maxNodes: number
    maxEdges: number
    disabledReason?: string
}

export type CardsSvgPixelBudgetState = {
    allowed: boolean
    label: string
    width: number
    height: number
    pixels: number
    maxPixels: number
    disabledReason?: string
}

export const CARDS_PERFORMANCE_BUDGETS = {
    pathSource: {
        label: 'Path finder',
        maxNodes: 2500,
        maxEdges: 8000,
    },
    pathBfs: {
        label: 'Path finder BFS',
        maxVisitedNodes: 2500,
        maxEdges: 8000,
    },
    search: {
        label: 'Cards search',
        maxNodes: 5000,
        maxEdges: 15000,
    },
    svgExport: {
        label: 'SVG/PNG export',
        maxNodes: 1200,
        maxEdges: 3500,
        maxPixels: 16_000_000,
    },
    knowledgeLayout: {
        label: 'Knowledge layout',
        maxNodes: 900,
        maxEdges: 2800,
    },
} as const

export function checkCardsGraphBudget(size: CardsGraphSize, budget: CardsGraphSizeBudget): CardsPerformanceBudgetState {
    const nodes = Math.max(0, size.nodes)
    const edges = Math.max(0, size.edges)
    const allowed = nodes <= budget.maxNodes && edges <= budget.maxEdges
    const state = {
        allowed,
        label: budget.label,
        nodes,
        edges,
        maxNodes: budget.maxNodes,
        maxEdges: budget.maxEdges,
    }
    return allowed ? state : { ...state, disabledReason: graphBudgetDisabledReason(nodes, edges, budget) }
}

export function checkCardsSvgPixelBudget(width: number, height: number, budget: CardsSvgExportBudget = CARDS_PERFORMANCE_BUDGETS.svgExport): CardsSvgPixelBudgetState {
    const normalizedWidth = Math.max(0, Math.ceil(width))
    const normalizedHeight = Math.max(0, Math.ceil(height))
    const pixels = normalizedWidth * normalizedHeight
    const allowed = pixels <= budget.maxPixels
    const state = {
        allowed,
        label: budget.label,
        width: normalizedWidth,
        height: normalizedHeight,
        pixels,
        maxPixels: budget.maxPixels,
    }
    return allowed
        ? state
        : {
            ...state,
            disabledReason: `${budget.label} disabled: graph canvas is ${normalizedWidth}x${normalizedHeight} (${pixels} pixels), above the ${budget.maxPixels} pixel budget. Narrow the graph before retrying.`,
        }
}

export function checkCardsPathBfsBudget(edges: number, budget: CardsBfsBudget = CARDS_PERFORMANCE_BUDGETS.pathBfs): { allowed: boolean; disabledReason?: string } {
    if (edges <= budget.maxEdges) return { allowed: true }
    return {
        allowed: false,
        disabledReason: `${budget.label} disabled: graph has ${edges} edges, above the ${budget.maxEdges} edge budget. Narrow the graph before retrying.`,
    }
}

function graphBudgetDisabledReason(nodes: number, edges: number, budget: CardsGraphSizeBudget): string {
    const parts: string[] = []
    if (nodes > budget.maxNodes) parts.push(`${nodes} nodes > ${budget.maxNodes}`)
    if (edges > budget.maxEdges) parts.push(`${edges} edges > ${budget.maxEdges}`)
    return `${budget.label} disabled: graph exceeds the performance budget (${parts.join(', ')}). Narrow the graph before retrying.`
}
