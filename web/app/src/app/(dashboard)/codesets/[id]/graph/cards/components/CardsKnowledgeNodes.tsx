'use client'

import { memo, type KeyboardEvent, type MouseEvent } from 'react'

import type { CardsKnowledgeRenderableNode } from '../lib/cardsKnowledgeGraph'
import type { CardsKnowledgePositionedNode } from '../lib/cardsKnowledgeForceLayout'

export type CardsKnowledgeRenderablePositionedNode = CardsKnowledgeRenderableNode & CardsKnowledgePositionedNode

export type CardsKnowledgeNodesProps = {
    nodes: CardsKnowledgeRenderablePositionedNode[]
    onSelect?: (nodeId: string) => void
}

function CardsKnowledgeNodesInner({ nodes, onSelect }: CardsKnowledgeNodesProps) {
    return (
        <g data-testid="cards-knowledge-nodes">
            {nodes.map((node) => (
                <CardsKnowledgeNodeGlyph key={node.id} node={node} onSelect={onSelect} />
            ))}
        </g>
    )
}

function CardsKnowledgeNodeGlyph({
    node,
    onSelect,
}: {
    node: CardsKnowledgeRenderablePositionedNode
    onSelect?: (nodeId: string) => void
}) {
    const handleSelect = (event: MouseEvent<SVGGElement>) => {
        event.stopPropagation()
        onSelect?.(node.id)
    }
    const handleKeyDown = (event: KeyboardEvent<SVGGElement>) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onSelect?.(node.id)
    }
    const opacity = node.isDimmed ? 0.22 : node.isNeighbor ? 0.92 : 1
    const stroke = node.isSelected ? '#ffffff' : node.isNeighbor ? '#f4d29a' : node.color
    const strokeWidth = node.isSelected ? 3.2 : node.isNeighbor ? 2.4 : 1.4

    return (
        <g
            role="button"
            tabIndex={0}
            transform={`translate(${node.x} ${node.y})`}
            data-testid={`cards-knowledge-node-${node.id}`}
            data-node-id={node.id}
            data-node-kind={node.kind}
            data-selected={String(node.isSelected)}
            data-neighbor={String(node.isNeighbor)}
            data-dimmed={String(node.isDimmed)}
            onClick={handleSelect}
            onKeyDown={handleKeyDown}
            style={{ cursor: 'pointer', opacity }}
        >
            <title>{`${node.label} (${node.kind})`}</title>
            <KnowledgeNodeShape node={node} stroke={stroke} strokeWidth={strokeWidth} />
            <text
                y={node.radius + 16}
                textAnchor="middle"
                fill={node.isDimmed ? 'rgba(245,240,235,0.45)' : 'rgba(245,240,235,0.88)'}
                fontSize={node.kind === 'symbol' ? 10 : 11}
                fontFamily="system-ui, sans-serif"
                pointerEvents="none"
            >
                {truncateLabel(node.label, node.kind === 'symbol' ? 18 : 24)}
            </text>
        </g>
    )
}

function KnowledgeNodeShape({
    node,
    stroke,
    strokeWidth,
}: {
    node: CardsKnowledgeRenderablePositionedNode
    stroke: string
    strokeWidth: number
}) {
    const fill = node.isSelected ? 'rgba(212,165,116,0.42)' : `${node.color}33`

    if (node.kind === 'layer') {
        return (
            <rect
                x={-node.radius * 1.35}
                y={-node.radius * 0.9}
                width={node.radius * 2.7}
                height={node.radius * 1.8}
                rx={8}
                fill={fill}
                stroke={stroke}
                strokeWidth={strokeWidth}
            />
        )
    }

    if (node.kind === 'package') {
        return (
            <rect
                x={-node.radius}
                y={-node.radius}
                width={node.radius * 2}
                height={node.radius * 2}
                rx={6}
                fill={fill}
                stroke={stroke}
                strokeWidth={strokeWidth}
                transform="rotate(45)"
            />
        )
    }

    if (node.kind === 'file') {
        return (
            <rect
                x={-node.radius * 1.25}
                y={-node.radius * 0.78}
                width={node.radius * 2.5}
                height={node.radius * 1.56}
                rx={4}
                fill={fill}
                stroke={stroke}
                strokeWidth={strokeWidth}
            />
        )
    }

    return (
        <circle
            r={node.radius}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
        />
    )
}

function truncateLabel(label: string, maxLength: number): string {
    if (label.length <= maxLength) return label
    return `${label.slice(0, Math.max(1, maxLength - 3))}...`
}

export const CardsKnowledgeNodes = memo(CardsKnowledgeNodesInner)
