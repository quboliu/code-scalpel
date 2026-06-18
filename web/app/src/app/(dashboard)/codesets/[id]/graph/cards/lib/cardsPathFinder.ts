import type { Node } from '@xyflow/react'

import type { CardsFlowEdge, CardsNodeData } from './cardsModel'
import type { PathFinderResult } from './cardsViewTypes'
import { normalizeSourcePath } from './cardsViewUtils'

export function selectablePathNodes(nodes: Node<CardsNodeData>[]): Node<CardsNodeData>[] {
    return [...nodes]
        .filter((node) => !node.hidden)
        .sort((a, b) => nodeOptionLabel(a).localeCompare(nodeOptionLabel(b)))
}

export function findShortestVisiblePath(edges: CardsFlowEdge[], fromNodeId: string, toNodeId: string): PathFinderResult | null {
    if (!fromNodeId || !toNodeId || fromNodeId === toNodeId) return null

    const adjacency = new Map<string, Array<{ nodeId: string; edgeId: string }>>()
    for (const edge of edges) {
        addPathNeighbor(adjacency, edge.source, edge.target, edge.id)
        addPathNeighbor(adjacency, edge.target, edge.source, edge.id)
    }

    const queue = [fromNodeId]
    const visited = new Set<string>([fromNodeId])
    const parentByNode = new Map<string, { prevNodeId: string; edgeId: string }>()
    for (let cursor = 0; cursor < queue.length; cursor++) {
        const nodeId = queue[cursor]
        if (nodeId === toNodeId) break
        for (const next of adjacency.get(nodeId) ?? []) {
            if (visited.has(next.nodeId)) continue
            visited.add(next.nodeId)
            parentByNode.set(next.nodeId, { prevNodeId: nodeId, edgeId: next.edgeId })
            queue.push(next.nodeId)
        }
    }

    if (!visited.has(toNodeId)) return null

    const nodeIds = [toNodeId]
    const edgeIds: string[] = []
    let current = toNodeId
    while (current !== fromNodeId) {
        const parent = parentByNode.get(current)
        if (!parent) return null
        edgeIds.unshift(parent.edgeId)
        nodeIds.unshift(parent.prevNodeId)
        current = parent.prevNodeId
    }
    return { nodeIds, edgeIds }
}

export function nodeOptionLabel(node: Node<CardsNodeData>): string {
    const kind = node.data.eyebrow || (node.data.kind === 'symbol' && node.data.subtitle ? node.data.subtitle : node.data.kind)
    const detail = nodeOptionDetail(node)
    return detail ? `${node.data.label} (${kind}) · ${detail}` : `${node.data.label} (${kind})`
}

function nodeOptionDetail(node: Node<CardsNodeData>): string {
    const rawDetail = node.data.kind === 'file'
        ? node.data.subtitle
        : node.data.detail || node.data.subtitle
    return rawDetail ? normalizeSourcePath(rawDetail) : ''
}

function addPathNeighbor(map: Map<string, Array<{ nodeId: string; edgeId: string }>>, source: string, target: string, edgeId: string) {
    const list = map.get(source) ?? []
    list.push({ nodeId: target, edgeId })
    map.set(source, list)
}
