// 探索器视觉常量：类型→颜色沿用列表视图的色板并补全后端全部 label，
// 保证左栏分面、画布节点、图例三处同色。
export const TYPE_COLORS: Record<string, string> = {
    Function: '#16a34a',
    Method: '#0f766e',
    Package: '#7c3aed',
    Struct: '#0284c7',
    Interface: '#4f46e5',
    Variable: '#be123c',
    Constant: '#dc2626',
    TypeAlias: '#2563eb',
    Field: '#64748b',
    File: '#64748b',
    Class: '#d97706',
    Enum: '#c026d3',
    NamedType: '#2563eb',
    Result: '#94a3b8',
    Parameter: '#94a3b8',
    BasicBlock: '#94a3b8',
    Module: '#7c3aed',
    TypeParam: '#94a3b8',
}

export const FALLBACK_TYPE_COLOR = '#94a3b8'

export function colorForType(type: string): string {
    return TYPE_COLORS[type] || FALLBACK_TYPE_COLOR
}

// 社区总览：按社区序号轮转的分类色板（亮色模式友好，参照 tailwind 400-600 档）。
export const COMMUNITY_PALETTE = [
    '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2',
    '#dc2626', '#0f766e', '#c026d3', '#4f46e5', '#ca8a04',
]

export function colorForCommunity(index: number): string {
    return COMMUNITY_PALETTE[index % COMMUNITY_PALETTE.length]
}

// 社区聚合节点大小：sqrt 比例，钳位在 [28, 96]。
export function sizeForCommunity(nodeCount: number, maxCount: number): number {
    if (maxCount <= 0) return 28
    const ratio = Math.sqrt(Math.max(nodeCount, 1) / maxCount)
    return Math.round(28 + ratio * (96 - 28))
}

export const ENTITY_NODE_SIZE = 26

// 社区间边宽：按调用量 sqrt 缩放，钳位 [1, 8]。
export function widthForCommunityEdge(edgeCount: number, maxEdgeCount: number): number {
    if (maxEdgeCount <= 0) return 1
    return Math.max(1, Math.round(Math.sqrt(edgeCount / maxEdgeCount) * 8))
}
