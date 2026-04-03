import { NODE_TYPE_COLORS, DEFAULT_NODE_COLOR, EDGE_TYPE_COLORS } from '@/lib/design-tokens'

export type KGNode = {
    id: string
    label: string
    displayLabel: string
    package: string
    type?: string
    raw?: Record<string, unknown>
}

export type KGEdge = {
    source: string
    target: string
    label: string
}

export type GraphPayload = {
    nodes: KGNode[]
    edges: KGEdge[]
}

export type DrilldownRequest = {
    kind: string
    id?: string
    key?: string
    target?: string
}

export type OverflowNode = {
    id: string
    parentId: string
    hiddenCount: number
    hiddenNodeIds: string[]
}

export type GraphState = {
    allNodes: KGNode[]
    allEdges: KGEdge[]
    visibleNodes: Set<string>
    expandedNodes: Set<string>
    overflowNodes: Map<string, OverflowNode>
    nodeMap: Map<string, KGNode>
    edgesBySource: Map<string, KGEdge[]>
    edgesByTarget: Map<string, KGEdge[]>
    packages: Set<string>
}

/** 单层横向节点上限 */
export const MAX_HORIZONTAL = 5

export type GraphStats = {
    totalNodes: number
    totalEdges: number
    visibleNodes: number
    visibleEdges: number
    nodeTypeDist: { type: string; count: number; color: string }[]
    edgeTypeDist: { type: string; count: number; color: string }[]
    packageDist: { name: string; count: number }[]
    avgDegree: number
    maxInDegree: { label: string; degree: number } | null
    maxOutDegree: { label: string; degree: number } | null
    isolatedNodes: number
    density: number
}

export type NodeDetail = {
    node: KGNode
    outEdges: KGEdge[]
    inEdges: KGEdge[]
}

export type EdgeDetailData = {
    edge: KGEdge
    sourceNode: KGNode | null
    targetNode: KGNode | null
}

// Node type → shape + color (colors from centralized design tokens)
const NODE_SHAPES: Record<string, string> = {
    Package: 'diamond', File: 'rect', Class: 'rect', Struct: 'rect',
    Interface: 'diamond', Function: 'circle', Method: 'circle',
    Variable: 'circle', Constant: 'circle', Enum: 'diamond',
    TypeAlias: 'rect', Field: 'circle', Parameter: 'circle', BasicBlock: 'rect',
}

export const NODE_TYPE_STYLES: Record<string, { shape: string; color: string; label: string }> =
    Object.fromEntries(
        Object.entries(NODE_TYPE_COLORS).map(([type, color]) => [
            type, { shape: NODE_SHAPES[type] || 'circle', color, label: type },
        ])
    )

export const DEFAULT_NODE_STYLE = { shape: 'circle', color: DEFAULT_NODE_COLOR, label: 'Entity' }

export type EdgeStyle = { color: string; label: string; dash?: number[] }

const EDGE_LABELS: Record<string, string> = {
    CALLS: 'Calls', CONTAINS: 'Contains', DEFINES: 'Defines',
    READS: 'Reads', WRITES: 'Writes', CFG_NEXT: 'Next', CFG_TRUE: 'True', CFG_FALSE: 'False',
}
const EDGE_DASHES: Record<string, number[]> = {
    CONTAINS: [6, 3], DEFINES: [4, 4], READS: [3, 3], WRITES: [3, 3],
}

export const EDGE_TYPE_STYLES: Record<string, EdgeStyle> =
    Object.fromEntries(
        Object.entries(EDGE_TYPE_COLORS)
            .filter(([type]) => EDGE_LABELS[type])
            .map(([type, color]) => [
                type, { color, label: EDGE_LABELS[type], ...(EDGE_DASHES[type] ? { dash: EDGE_DASHES[type] } : {}) },
            ])
    )

export const DEFAULT_EDGE_STYLE: EdgeStyle = { color: '#d1d5db', label: 'Related' }

export const getEdgeTypeStyle = (type?: string) => {
    if (!type) return DEFAULT_EDGE_STYLE
    return EDGE_TYPE_STYLES[type] || DEFAULT_EDGE_STYLE
}

export const getNodeTypeStyle = (type?: string) => {
    if (!type) return DEFAULT_NODE_STYLE
    return NODE_TYPE_STYLES[type] || DEFAULT_NODE_STYLE
}

export const createGraphState = (): GraphState => ({
    allNodes: [],
    allEdges: [],
    visibleNodes: new Set(),
    expandedNodes: new Set(),
    overflowNodes: new Map(),
    nodeMap: new Map(),
    edgesBySource: new Map(),
    edgesByTarget: new Map(),
    packages: new Set(),
})

export const extractPackage = (name: string): string => {
    if (!name) return 'unknown'
    const match = name.match(/^\(\*?([^.)]+)/)
    if (match) return match[1]
    const parts = name.split('.')
    if (parts.length > 1) return parts[0]
    return 'unknown'
}

export const derivePackage = (label: string, nodeType?: string, props?: Record<string, unknown>): string => {
    if (props && typeof props.package === 'string' && props.package.trim()) {
        return props.package.trim()
    }
    if (props && typeof props.qualified_name === 'string' && props.qualified_name.trim()) {
        const qualified = props.qualified_name.trim()
        const atIndex = qualified.indexOf('@')
        if (atIndex >= 0) {
            const afterAt = qualified.slice(atIndex + 1)
            const lastDot = afterAt.lastIndexOf('.')
            if (lastDot > 0) {
                return afterAt.slice(0, lastDot)
            }
            return afterAt
        }
        const lastDot = qualified.lastIndexOf('.')
        if (lastDot > 0) {
            return qualified.slice(0, lastDot)
        }
    }
    if (nodeType === 'Package' && label) {
        return label
    }
    return extractPackage(label)
}

export const deriveDisplayLabel = (
    label: string,
    nodeType?: string,
    props?: Record<string, unknown>
): string => {
    const name = typeof props?.name === 'string' && props.name.trim() ? props.name.trim() : label
    if (nodeType === 'Package') {
        const qualified = typeof props?.qualified_name === 'string' ? props.qualified_name : ''
        if (qualified && qualified.includes('@')) {
            const afterAt = qualified.split('@')[1]
            return afterAt || name
        }
        return name
    }
    if (typeof props?.qualified_name === 'string' && props.qualified_name.trim()) {
        const qualified = props.qualified_name.trim()
        const atIndex = qualified.indexOf('@')
        if (atIndex >= 0) {
            const afterAt = qualified.slice(atIndex + 1)
            const lastDot = afterAt.lastIndexOf('.')
            if (lastDot > 0) {
                return afterAt.slice(lastDot + 1)
            }
            return afterAt
        }
        const lastDot = qualified.lastIndexOf('.')
        if (lastDot > 0) {
            return qualified.slice(lastDot + 1)
        }
    }
    return name
}

export const shortenLabel = (label: string): string => {
    if (!label) return ''
    if (label.length > 25) {
        const parts = label.split('.')
        if (parts.length > 1) {
            return `...${parts[parts.length - 1].slice(0, 20)}`
        }
        return `${label.slice(0, 22)}...`
    }
    return label
}

export type ViewLevel = 'packages' | 'package-detail'

export type BreadcrumbItem = {
    label: string
    level: ViewLevel
    onClick?: () => void
}

export const EMPTY_STATS: GraphStats = {
    totalNodes: 0, totalEdges: 0, visibleNodes: 0, visibleEdges: 0,
    nodeTypeDist: [], edgeTypeDist: [], packageDist: [],
    avgDegree: 0, maxInDegree: null, maxOutDegree: null, isolatedNodes: 0, density: 0,
}
