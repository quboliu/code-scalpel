import type { Viewport } from '@xyflow/react'

import type { CardsFlowNode } from './cardsModel'

export type CardsViewportBounds = {
    width: number
    height: number
}

const DEFAULT_CONTAINER_W = 360
const DEFAULT_CONTAINER_H = 168

export function cardsContainerIdsInViewport(
    nodes: CardsFlowNode[],
    viewport: Viewport,
    bounds: CardsViewportBounds,
    padding = 80,
): string[] {
    if (bounds.width <= 0 || bounds.height <= 0 || viewport.zoom <= 0) return []
    return nodes
        .filter((node) => node.data.kind === 'container' && !node.hidden)
        .filter((node) => nodeIntersectsViewport(node, viewport, bounds, padding))
        .map((node) => node.id)
}

function nodeIntersectsViewport(
    node: CardsFlowNode,
    viewport: Viewport,
    bounds: CardsViewportBounds,
    padding: number,
): boolean {
    const width = nodeSize(node, 'width', DEFAULT_CONTAINER_W)
    const height = nodeSize(node, 'height', DEFAULT_CONTAINER_H)
    const left = node.position.x * viewport.zoom + viewport.x
    const top = node.position.y * viewport.zoom + viewport.y
    const right = left + width * viewport.zoom
    const bottom = top + height * viewport.zoom
    return right >= -padding
        && bottom >= -padding
        && left <= bounds.width + padding
        && top <= bounds.height + padding
}

function nodeSize(node: CardsFlowNode, key: 'width' | 'height', fallback: number): number {
    const style = node.style as { width?: unknown; height?: unknown } | undefined
    const value = style?.[key]
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}
