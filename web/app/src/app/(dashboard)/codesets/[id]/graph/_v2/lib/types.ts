export type KGNode = {
    id: string
    label: string
    displayLabel: string
    package: string
    type?: string
    raw?: Record<string, unknown>
    layoutX?: number
    layoutY?: number
    communityId?: string
    layoutVersion?: string
}

export type KGEdge = {
    source: string
    target: string
    label: string
    semanticClass?: string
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

// 节点类型 → 形状 + 颜色映射
export type NodeTypeStyle = {
    shape: string
    color: string
    label: string
    /** 仅供 city-map 模式：自定义 stroke width；缺省 2 */
    lineWidth?: number
    /** 仅供 city-map 模式：rect 的圆角 */
    radius?: number
}

export const NODE_TYPE_STYLES: Record<string, NodeTypeStyle> = {
    Package:    { shape: 'diamond', color: '#7c3aed', label: 'Package' },
    File:       { shape: 'rect',    color: '#64748b', label: 'File' },
    Class:      { shape: 'rect',    color: '#2563eb', label: 'Class' },
    Struct:     { shape: 'rect',    color: '#0891b2', label: 'Struct' },
    Interface:  { shape: 'diamond', color: '#8b5cf6', label: 'Interface' },
    Function:   { shape: 'circle',  color: '#059669', label: 'Function' },
    Method:     { shape: 'circle',  color: '#16a34a', label: 'Method' },
    Variable:   { shape: 'circle',  color: '#d97706', label: 'Variable' },
    Constant:   { shape: 'circle',  color: '#ea580c', label: 'Constant' },
    Enum:       { shape: 'diamond', color: '#dc2626', label: 'Enum' },
    TypeAlias:  { shape: 'rect',    color: '#6366f1', label: 'TypeAlias' },
    Field:      { shape: 'circle',  color: '#f59e0b', label: 'Field' },
    Parameter:  { shape: 'circle',  color: '#78716c', label: 'Parameter' },
    BasicBlock: { shape: 'rect',    color: '#e11d48', label: 'BasicBlock' },
}

/**
 * "地图模式" 样式：与 原型设计/图谱前端模块设计.html §2 对齐。
 * 9 类核心节点用 9 种不同形状（基于 G6 v5 内置：circle/rect/diamond/hexagon/triangle/star/ellipse），
 * 配合 Google 地图调色板，满足色盲友好（形状 + 颜色二维识别）。
 *
 * 启用条件由 lib/featureFlags.ts 的 city-map flag 控制。
 */
export const CITY_MAP_NODE_STYLES: Record<string, NodeTypeStyle> = {
    Package:    { shape: 'circle',   color: '#5B8FF9', label: 'Package' },
    File:       { shape: 'rect',     color: '#5AD8A6', radius: 8, label: 'File' },
    Class:      { shape: 'rect',     color: '#2563EB', radius: 12, label: 'Class' },
    Struct:     { shape: 'hexagon',  color: '#9270CA', label: 'Struct' },
    Interface:  { shape: 'triangle', color: '#5D7092', label: 'Interface' },
    Function:   { shape: 'diamond',  color: '#F6BD16', label: 'Function' },
    Method:     { shape: 'diamond',  color: '#E8684A', lineWidth: 4, label: 'Method' },
    Variable:   { shape: 'star',     color: '#945FB9', label: 'Variable' },
    Constant:   { shape: 'rect',     color: '#FF99C3', radius: 0, label: 'Constant' },
    Enum:       { shape: 'hexagon',  color: '#DC2626', label: 'Enum' },
    TypeAlias:  { shape: 'ellipse',  color: '#6DC8EC', label: 'TypeAlias' },
    Field:      { shape: 'star',     color: '#F59E0B', label: 'Field' },
    Parameter:  { shape: 'circle',   color: '#78716C', label: 'Parameter' },
    BasicBlock: { shape: 'rect',     color: '#E11D48', radius: 4, label: 'BasicBlock' },
}

export const DEFAULT_NODE_STYLE: NodeTypeStyle = { shape: 'circle', color: '#94a3b8', label: 'Entity' }
export const DEFAULT_CITY_MAP_NODE_STYLE: NodeTypeStyle = { shape: 'circle', color: '#94a3b8', label: 'Entity' }

export type EdgeStyle = { color: string; label: string; dash?: number[] }

export const EDGE_TYPE_STYLES: Record<string, EdgeStyle> = {
    CALLS:     { color: '#94a3b8', label: 'Calls' },
    CONTAINS:  { color: '#7c3aed', label: 'Contains', dash: [6, 3] },
    DEFINES:   { color: '#0891b2', label: 'Defines', dash: [4, 4] },
    READS:     { color: '#0ea5e9', label: 'Reads', dash: [3, 3] },
    WRITES:    { color: '#f97316', label: 'Writes', dash: [3, 3] },
    CFG_NEXT:  { color: '#64748b', label: 'Next' },
    CFG_TRUE:  { color: '#16a34a', label: 'True' },
    CFG_FALSE: { color: '#dc2626', label: 'False' },
}

export const DEFAULT_EDGE_STYLE: EdgeStyle = { color: '#d1d5db', label: 'Related' }

export const getEdgeTypeStyle = (type?: string) => {
    if (!type) return DEFAULT_EDGE_STYLE
    return EDGE_TYPE_STYLES[type] || DEFAULT_EDGE_STYLE
}

export type NodeColorMode = 'legacy' | 'city'

export const getNodeTypeStyle = (type?: string, mode: NodeColorMode = 'legacy'): NodeTypeStyle => {
    const table = mode === 'city' ? CITY_MAP_NODE_STYLES : NODE_TYPE_STYLES
    const fallback = mode === 'city' ? DEFAULT_CITY_MAP_NODE_STYLE : DEFAULT_NODE_STYLE
    if (!type) return fallback
    return table[type] || fallback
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
            // 点分名：保留最后一段，前缀省略号；输出恒 ≤ 20
            return `...${parts[parts.length - 1].slice(0, 17)}`
        }
        // 纯名：截断到 17 + 省略号，输出恒 = 20
        return `${label.slice(0, 17)}...`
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
