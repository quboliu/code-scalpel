'use client'

import { memo, useEffect, useMemo, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import {
    Background,
    BackgroundVariant,
    Controls,
    getSmoothStepPath,
    Handle,
    MarkerType,
    MiniMap,
    Position,
    ReactFlow,
    ReactFlowProvider,
    useReactFlow,
    type Edge,
    type EdgeProps,
    type Node,
    type NodeProps,
} from '@xyflow/react'

import styles from '../cards.module.css'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import {
    applyCardsKnowledgeSelection,
    type CardsKnowledgeEdge,
    type CardsKnowledgeNode,
    type CardsKnowledgeRenderableEdge,
    type CardsKnowledgeRenderableNode,
} from '../lib/cardsKnowledgeGraph'
import {
    memoizedCardsKnowledgeLayout,
    type CardsKnowledgePositionedNode,
} from '../lib/cardsKnowledgeForceLayout'

export type CardsKnowledgeGraphCanvasProps = {
    nodes: Array<CardsKnowledgeNode | CardsKnowledgePositionedNode>
    edges: CardsKnowledgeEdge[]
    selection?: string | null
    searchHitIds?: Set<string>
    pathNodeIds?: Set<string>
    pathEdgeIds?: Set<string>
    onSelect?: (nodeId: string | null) => void
    width?: number
    height?: number
    className?: string
    ariaLabel?: string
}

type PositionedInputNode = CardsKnowledgeNode | CardsKnowledgePositionedNode
type RenderablePositionedNode = CardsKnowledgeRenderableNode & CardsKnowledgePositionedNode

type CardsKnowledgeFlowNodeData = Record<string, unknown> & {
    label: string
    kind: string
    summary: string
    accent: string
    degree: number
    isSearchHit: boolean
    isPathHit: boolean
    isSelected: boolean
    isNeighbor: boolean
    isDimmed: boolean
    width: number
    height: number
    onSelect?: (nodeId: string) => void
}

type CardsKnowledgeFlowEdgeData = Record<string, unknown> & {
    edgeType: string
    isHighlighted: boolean
    isDimmed: boolean
    label?: string
}

type CardsKnowledgeFlowNode = Node<CardsKnowledgeFlowNodeData, 'knowledge-card'>
type CardsKnowledgeFlowEdge = Edge<CardsKnowledgeFlowEdgeData, 'knowledge-edge'>

const DEFAULT_WIDTH = 960
const DEFAULT_HEIGHT = 640
const KNOWLEDGE_NODE_BASE_WIDTH = 188
const KNOWLEDGE_NODE_BASE_HEIGHT = 76

const cardsKnowledgeNodeTypes = {
    'knowledge-card': memo(CardsKnowledgeNodeCard),
}

const cardsKnowledgeEdgeTypes = {
    'knowledge-edge': memo(CardsKnowledgeEdgePath),
}

export function CardsKnowledgeGraphCanvas(props: CardsKnowledgeGraphCanvasProps) {
    return (
        <ReactFlowProvider>
            <CardsKnowledgeGraphCanvasInner {...props} />
        </ReactFlowProvider>
    )
}

function CardsKnowledgeGraphCanvasInner({
    nodes,
    edges,
    selection = null,
    searchHitIds,
    pathNodeIds,
    pathEdgeIds,
    onSelect,
    width = DEFAULT_WIDTH,
    height = DEFAULT_HEIGHT,
    className,
    ariaLabel = 'Cards knowledge graph',
}: CardsKnowledgeGraphCanvasProps) {
    const positionedNodes = useMemo(() => ensurePositionedNodes(nodes, edges, width, height), [edges, height, nodes, width])
    // #9：reduced-motion 下 Knowledge 选中居中即时完成，且 React Flow animated
    // edge 全部关闭；运行时切换经 memo 依赖立即反映到后续渲染。
    const reducedMotion = useReducedMotion()
    const normalizedSearchHitIds = useMemo(() => searchHitIds ?? new Set<string>(), [searchHitIds])
    const normalizedPathNodeIds = useMemo(() => pathNodeIds ?? new Set<string>(), [pathNodeIds])
    const normalizedPathEdgeIds = useMemo(() => pathEdgeIds ?? new Set<string>(), [pathEdgeIds])
    const renderable = useMemo(() => {
        const selected = applyCardsKnowledgeSelection({ nodes: positionedNodes, edges }, selection)
        const hasPath = normalizedPathNodeIds.size > 0 || normalizedPathEdgeIds.size > 0
        return {
            nodes: selected.nodes.map((node) => {
                const isPathHit = normalizedPathNodeIds.has(node.id)
                return {
                    ...node,
                    isPathHit,
                    isDimmed: node.isDimmed && (!hasPath || !isPathHit),
                }
            }) as RenderablePositionedNode[],
            edges: selected.edges.map((edge) => {
                const isPathHit = normalizedPathEdgeIds.has(edge.id)
                return {
                    ...edge,
                    isHighlighted: edge.isHighlighted || isPathHit,
                    isDimmed: edge.isDimmed && (!hasPath || !isPathHit),
                }
            }),
        }
    }, [edges, normalizedPathEdgeIds, normalizedPathNodeIds, positionedNodes, selection])
    const flowNodes = useMemo(() => toKnowledgeFlowNodes(renderable.nodes, normalizedSearchHitIds, onSelect), [normalizedSearchHitIds, onSelect, renderable.nodes])
    const flowEdges = useMemo(() => toKnowledgeFlowEdges(renderable.edges, reducedMotion), [renderable.edges, reducedMotion])

    if (renderable.nodes.length === 0) {
        return (
            <div
                role="img"
                aria-label={ariaLabel}
                data-testid="cards-knowledge-canvas"
                className={[styles.knowledgeFlowCanvas, className].filter(Boolean).join(' ')}
            >
                <div className={styles.graphLoadingOverlay}>
                    <span>No knowledge graph nodes</span>
                </div>
            </div>
        )
    }

    return (
        <div
            role="img"
            aria-label={ariaLabel}
            data-testid="cards-knowledge-canvas"
            className={[styles.knowledgeFlowCanvas, className].filter(Boolean).join(' ')}
        >
            <ReactFlow<CardsKnowledgeFlowNode, CardsKnowledgeFlowEdge>
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={cardsKnowledgeNodeTypes}
                edgeTypes={cardsKnowledgeEdgeTypes}
                onPaneClick={() => onSelect?.(null)}
                nodesConnectable={false}
                edgesFocusable={false}
                edgesReconnectable={false}
                fitView
                fitViewOptions={{ padding: 0.15, minZoom: 0.05, maxZoom: 1.2 }}
                minZoom={0.05}
                maxZoom={2}
                colorMode="dark"
                proOptions={{ hideAttribution: true }}
            >
                <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="rgba(212,165,116,0.14)" />
                <Controls />
                <MiniMap
                    nodeColor={(node) => (node.data as CardsKnowledgeFlowNodeData).accent}
                    maskColor="rgba(10,10,10,0.72)"
                    className={styles.minimap}
                />
                <SelectedKnowledgeNodeFitView selectedNodeId={selection} />
            </ReactFlow>
        </div>
    )
}

function SelectedKnowledgeNodeFitView({ selectedNodeId }: { selectedNodeId: string | null }) {
    const { getNode, setCenter } = useReactFlow<CardsKnowledgeFlowNode, CardsKnowledgeFlowEdge>()
    // #9：reduced-motion 下选中居中即时完成。
    const reducedMotion = useReducedMotion()
    useEffect(() => {
        if (!selectedNodeId) return
        const timeout = window.setTimeout(() => {
            const node = getNode(selectedNodeId)
            if (!node) return
            const width = typeof node.width === 'number' ? node.width : Number(node.style?.width ?? KNOWLEDGE_NODE_BASE_WIDTH)
            const height = typeof node.height === 'number' ? node.height : Number(node.style?.height ?? KNOWLEDGE_NODE_BASE_HEIGHT)
            setCenter(node.position.x + width / 2, node.position.y + height / 2, { zoom: 1, duration: reducedMotion ? 0 : 450 })
        }, 140)
        return () => window.clearTimeout(timeout)
    }, [getNode, reducedMotion, selectedNodeId, setCenter])
    return null
}

function CardsKnowledgeNodeCard({
    id,
    data,
}: NodeProps<CardsKnowledgeFlowNode>) {
    const handleSelect = (event: MouseEvent<HTMLDivElement>) => {
        event.stopPropagation()
        data.onSelect?.(id)
    }
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        data.onSelect?.(id)
    }

    return (
        <div
            role="button"
            tabIndex={0}
            data-testid={`cards-knowledge-node-${id}`}
            data-node-id={id}
            data-node-kind={data.kind}
            data-selected={String(data.isSelected)}
            data-neighbor={String(data.isNeighbor)}
            data-path-hit={String(data.isPathHit)}
            data-search-hit={String(data.isSearchHit)}
            data-dimmed={String(data.isDimmed)}
            className={[
                styles.knowledgeNodeCard,
                data.isSelected ? styles.knowledgeNodeSelected : '',
                data.isPathHit ? styles.knowledgeNodePathHit : '',
                data.isNeighbor ? styles.knowledgeNodeNeighbor : '',
                data.isSearchHit ? styles.knowledgeNodeSearchHit : '',
                data.isDimmed ? styles.knowledgeNodeDimmed : '',
            ].filter(Boolean).join(' ')}
            style={{
                '--node-accent': data.accent,
                width: data.width,
                minHeight: data.height,
            } as CSSProperties}
            onClick={handleSelect}
            onKeyDown={handleKeyDown}
        >
            <Handle type="target" position={Position.Top} className={styles.hiddenHandle} />
            <div className={styles.knowledgeNodeStripe} />
            <div className={styles.knowledgeNodeHeader}>
                <span>{data.kind}</span>
                <strong>{Math.round(data.degree)}</strong>
            </div>
            <div className={styles.knowledgeNodeTitle} title={data.label}>{data.label}</div>
            <div className={styles.knowledgeNodeSummary} title={data.summary}>{data.summary}</div>
            <Handle type="source" position={Position.Bottom} className={styles.hiddenHandle} />
        </div>
    )
}

function CardsKnowledgeEdgePath({
    id,
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    markerEnd,
    style,
    data,
}: EdgeProps<CardsKnowledgeFlowEdge>) {
    const [edgePath, labelX, labelY] = getSmoothStepPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
        borderRadius: 18,
    })

    return (
        <g
            data-testid={`cards-knowledge-edge-${id}`}
            data-edge-id={id}
            data-edge-type={data?.edgeType}
            data-highlighted={String(data?.isHighlighted ?? false)}
            data-dimmed={String(data?.isDimmed ?? false)}
        >
            <path
                id={id}
                d={edgePath}
                fill="none"
                className="react-flow__edge-path"
                markerEnd={markerEnd}
                style={style}
            />
            {data?.label && (
                <text
                    x={labelX}
                    y={labelY}
                    className={styles.knowledgeEdgeLabel}
                    textAnchor="middle"
                    dominantBaseline="middle"
                >
                    {data.label}
                </text>
            )}
        </g>
    )
}

function ensurePositionedNodes(
    nodes: PositionedInputNode[],
    edges: CardsKnowledgeEdge[],
    width: number,
    height: number,
): CardsKnowledgePositionedNode[] {
    if (nodes.every(isPositionedNode)) return nodes
    return memoizedCardsKnowledgeLayout({ nodes, edges }, { width, height }).nodes
}

function isPositionedNode(node: PositionedInputNode): node is CardsKnowledgePositionedNode {
    return Number.isFinite((node as CardsKnowledgePositionedNode).x) && Number.isFinite((node as CardsKnowledgePositionedNode).y)
}

function toKnowledgeFlowNodes(
    nodes: RenderablePositionedNode[],
    searchHitIds: Set<string>,
    onSelect?: (nodeId: string | null) => void,
): CardsKnowledgeFlowNode[] {
    const hasSearch = searchHitIds.size > 0
    return nodes.map((node) => {
        const dimensions = nodeDimensions(node)
        const isSearchHit = hasSearch && searchHitIds.has(node.id)
        return {
            id: node.id,
            type: 'knowledge-card',
            position: {
                x: node.x - dimensions.width / 2,
                y: node.y - dimensions.height / 2,
            },
            data: {
                label: node.label,
                kind: node.kind,
                summary: node.detail || node.subtitle,
                accent: node.color,
                degree: node.degree,
                isSearchHit,
                isPathHit: node.isPathHit,
                isSelected: node.isSelected,
                isNeighbor: node.isNeighbor,
                isDimmed: node.isDimmed || (hasSearch && !isSearchHit && !node.isSelected && !node.isNeighbor && !node.isPathHit),
                width: dimensions.width,
                height: dimensions.height,
                onSelect: (nodeId) => onSelect?.(nodeId),
            },
        }
    })
}

function toKnowledgeFlowEdges(edges: CardsKnowledgeRenderableEdge[], reducedMotion = false): CardsKnowledgeFlowEdge[] {
    return edges.map((edge) => {
        const opacity = edge.isDimmed ? 0.05 : edge.isHighlighted ? 1 : edge.visual.opacity
        const strokeWidth = edge.isHighlighted ? Math.max(2, edge.visual.strokeWidth * 1.5) : edge.visual.strokeWidth
        return {
            id: edge.id,
            source: edge.source,
            target: edge.target,
            type: 'knowledge-edge',
            animated: !reducedMotion && edge.type === 'references' && (!edge.isDimmed || edge.isHighlighted),
            label: edge.isHighlighted && edge.type !== 'contains' && edge.type !== 'defines' ? edge.label : undefined,
            style: {
                stroke: edge.visual.stroke,
                strokeWidth,
                strokeDasharray: edge.visual.strokeDasharray,
                opacity,
            },
            markerEnd: edge.directed
                ? {
                    type: MarkerType.ArrowClosed,
                    color: edge.visual.stroke,
                    width: 14,
                    height: 14,
                }
                : undefined,
            data: {
                edgeType: edge.type,
                isHighlighted: edge.isHighlighted,
                isDimmed: edge.isDimmed,
                label: edge.isHighlighted && edge.type !== 'contains' && edge.type !== 'defines' ? edge.label : undefined,
            },
        }
    })
}

function nodeDimensions(node: CardsKnowledgeNode): { width: number; height: number } {
    const scale = Math.min(1.35, Math.max(0.92, 0.92 + node.degree * 0.025))
    return {
        width: Math.round(KNOWLEDGE_NODE_BASE_WIDTH * scale),
        height: Math.round(KNOWLEDGE_NODE_BASE_HEIGHT * scale),
    }
}
