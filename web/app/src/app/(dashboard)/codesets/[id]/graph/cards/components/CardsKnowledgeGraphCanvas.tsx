'use client'

import { useMemo } from 'react'

import {
    applyCardsKnowledgeSelection,
    type CardsKnowledgeEdge,
    type CardsKnowledgeNode,
} from '../lib/cardsKnowledgeGraph'
import {
    layoutCardsKnowledgeGraph,
    type CardsKnowledgePositionedNode,
} from '../lib/cardsKnowledgeForceLayout'
import { CardsKnowledgeNodes, type CardsKnowledgeRenderablePositionedNode } from './CardsKnowledgeNodes'

export type CardsKnowledgeGraphCanvasProps = {
    nodes: Array<CardsKnowledgeNode | CardsKnowledgePositionedNode>
    edges: CardsKnowledgeEdge[]
    selection?: string | null
    onSelect?: (nodeId: string | null) => void
    width?: number
    height?: number
    className?: string
    ariaLabel?: string
}

type PositionedInputNode = CardsKnowledgeNode | CardsKnowledgePositionedNode

const DEFAULT_WIDTH = 960
const DEFAULT_HEIGHT = 640
const VIEWBOX_PADDING = 96

export function CardsKnowledgeGraphCanvas({
    nodes,
    edges,
    selection = null,
    onSelect,
    width = DEFAULT_WIDTH,
    height = DEFAULT_HEIGHT,
    className,
    ariaLabel = 'Cards knowledge graph prototype',
}: CardsKnowledgeGraphCanvasProps) {
    const positionedNodes = useMemo(() => ensurePositionedNodes(nodes, edges, width, height), [edges, height, nodes, width])
    const renderable = useMemo(() => {
        const selected = applyCardsKnowledgeSelection({ nodes: positionedNodes, edges }, selection)
        return {
            nodes: selected.nodes as CardsKnowledgeRenderablePositionedNode[],
            edges: selected.edges,
        }
    }, [edges, positionedNodes, selection])
    const nodeById = useMemo(() => new Map(renderable.nodes.map((node) => [node.id, node])), [renderable.nodes])
    const viewBox = useMemo(() => graphViewBox(renderable.nodes), [renderable.nodes])
    const edgeTypes = useMemo(() => Array.from(new Set(renderable.edges.map((edge) => edge.type))).sort(), [renderable.edges])

    if (renderable.nodes.length === 0) {
        return (
            <svg
                role="img"
                aria-label={ariaLabel}
                data-testid="cards-knowledge-canvas"
                width={width}
                height={height}
                className={className}
                viewBox={`0 0 ${width} ${height}`}
                onClick={() => onSelect?.(null)}
                style={{ display: 'block', width: '100%', height: '100%', minHeight: 280, background: '#111' }}
            >
                <text x={width / 2} y={height / 2} textAnchor="middle" fill="rgba(245,240,235,0.72)" fontSize={13}>
                    No knowledge graph nodes
                </text>
            </svg>
        )
    }

    return (
        <svg
            role="img"
            aria-label={ariaLabel}
            data-testid="cards-knowledge-canvas"
            width={width}
            height={height}
            className={className}
            viewBox={viewBox}
            onClick={() => onSelect?.(null)}
            style={{ display: 'block', width: '100%', height: '100%', minHeight: 280, background: '#111' }}
        >
            <defs>
                {edgeTypes.map((type) => (
                    <marker
                        key={type}
                        id={`cards-knowledge-arrow-${type}`}
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="6"
                        markerHeight="6"
                        orient="auto-start-reverse"
                    >
                        <path d="M 0 0 L 10 5 L 0 10 z" fill={edgeMarkerColor(type, edges)} />
                    </marker>
                ))}
            </defs>
            <rect
                x={viewBoxNumber(viewBox, 0)}
                y={viewBoxNumber(viewBox, 1)}
                width={viewBoxNumber(viewBox, 2)}
                height={viewBoxNumber(viewBox, 3)}
                fill="#111"
            />
            <g data-testid="cards-knowledge-edges">
                {renderable.edges.map((edge) => {
                    const source = nodeById.get(edge.source)
                    const target = nodeById.get(edge.target)
                    if (!source || !target) return null
                    const opacity = edge.isDimmed ? 0.12 : edge.isHighlighted ? 0.95 : edge.visual.opacity
                    return (
                        <line
                            key={edge.id}
                            data-testid={`cards-knowledge-edge-${edge.id}`}
                            data-edge-id={edge.id}
                            data-edge-type={edge.type}
                            data-highlighted={String(edge.isHighlighted)}
                            data-dimmed={String(edge.isDimmed)}
                            x1={source.x}
                            y1={source.y}
                            x2={target.x}
                            y2={target.y}
                            stroke={edge.visual.stroke}
                            strokeWidth={edge.isHighlighted ? edge.visual.strokeWidth + 1.2 : edge.visual.strokeWidth}
                            strokeDasharray={edge.visual.strokeDasharray}
                            opacity={opacity}
                            markerEnd={edge.directed ? `url(#cards-knowledge-arrow-${edge.type})` : undefined}
                        />
                    )
                })}
            </g>
            <CardsKnowledgeNodes nodes={renderable.nodes} onSelect={(nodeId) => onSelect?.(nodeId)} />
        </svg>
    )
}

function ensurePositionedNodes(
    nodes: PositionedInputNode[],
    edges: CardsKnowledgeEdge[],
    width: number,
    height: number,
): CardsKnowledgePositionedNode[] {
    if (nodes.every(isPositionedNode)) return nodes
    return layoutCardsKnowledgeGraph({ nodes, edges }, { width, height }).nodes
}

function isPositionedNode(node: PositionedInputNode): node is CardsKnowledgePositionedNode {
    return Number.isFinite((node as CardsKnowledgePositionedNode).x) && Number.isFinite((node as CardsKnowledgePositionedNode).y)
}

function graphViewBox(nodes: CardsKnowledgePositionedNode[]): string {
    const minX = Math.min(...nodes.map((node) => node.x - node.radius)) - VIEWBOX_PADDING
    const minY = Math.min(...nodes.map((node) => node.y - node.radius)) - VIEWBOX_PADDING
    const maxX = Math.max(...nodes.map((node) => node.x + node.radius)) + VIEWBOX_PADDING
    const maxY = Math.max(...nodes.map((node) => node.y + node.radius)) + VIEWBOX_PADDING
    return `${minX} ${minY} ${maxX - minX} ${maxY - minY}`
}

function viewBoxNumber(viewBox: string, index: number): number {
    return Number(viewBox.split(' ')[index] ?? 0)
}

function edgeMarkerColor(type: string, edges: CardsKnowledgeEdge[]): string {
    return edges.find((edge) => edge.type === type)?.visual.stroke ?? '#d1d5db'
}
