// React Flow 节点的 data 形状（移植自原型 components/CustomNode.tsx / ContainerNode.tsx 的 *Data 接口）
import type { Node, Edge } from '@xyflow/react'

export interface CustomNodeData extends Record<string, unknown> {
    label: string
    /** 原始 KGNode.type（File / Function / Method / Class / Struct / ...）*/
    nodeType: string
    /** AI 生成的描述；v1 没有的时候用 `${type} · ${package}` 兜底 */
    summary: string
    complexity: 'simple' | 'moderate' | 'complex'
    isSelected: boolean
    isHighlighted: boolean
    isDiffChanged?: boolean
    isDiffAffected?: boolean
    isDiffFaded?: boolean
    isNeighbor?: boolean
    isSelectionFaded?: boolean
    incomingCount?: number
    outgoingCount?: number
    tags?: string[]
    onNodeClick?: (nodeId: string) => void
}

export interface ContainerNodeData extends Record<string, unknown> {
    containerId: string
    name: string
    childCount: number
    strategy: 'folder' | 'community' | 'layer'
    colorIndex: number
    isExpanded: boolean
    hasSearchHits: boolean
    searchHitCount?: number
    isDiffAffected: boolean
    onToggle: (containerId: string) => void
}

export interface LayerClusterData extends Record<string, unknown> {
    layerId: string
    name: string
    description: string
    variant?: 'layer' | 'community'
    metricLabel?: string
    actionLabel?: string
    weightLabel?: string
    accent: string
    childCount: number
    isActive: boolean
    onClick: (layerId: string) => void
}

export type CustomFlowNode = Node<CustomNodeData, 'custom'>
export type ContainerFlowNode = Node<ContainerNodeData, 'container'>
export type LayerClusterFlowNode = Node<LayerClusterData, 'layer-cluster'>
export type V2FlowNode = CustomFlowNode | ContainerFlowNode | LayerClusterFlowNode
export type V2FlowEdge = Edge<{ label: string }>
