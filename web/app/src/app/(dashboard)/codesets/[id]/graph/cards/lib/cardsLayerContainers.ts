import { Position } from '@xyflow/react'

import {
    aggregateCardsContainerEdges,
    deriveCardsContainers,
    type CardsDerivedContainer,
} from './cardsContainers'
import type { CardsFlowEdge, CardsFlowNode } from './cardsModel'

export type CardsLayerContainerSliceOptions = {
    enabled: boolean
    activeLayerId?: string | null
    expandedContainerIds?: Set<string>
    onToggleContainer?: (containerId: string) => void
}

export type CardsLayerContainerSlice = {
    nodes: CardsFlowNode[]
    edges: CardsFlowEdge[]
    containerCount: number
}

const CONTAINER_W = 360
const CONTAINER_H = 168
const CONTAINER_ACCENT = '#8fd8c0'

export function buildCardsLayerContainerSlice(
    nodes: CardsFlowNode[],
    edges: CardsFlowEdge[],
    options: CardsLayerContainerSliceOptions,
): CardsLayerContainerSlice {
    if (!options.enabled) return { nodes, edges, containerCount: 0 }

    const packageNodes = nodes.filter(isPackageNode)
    if (packageNodes.length < 2) return { nodes, edges, containerCount: 0 }

    const packageNodeById = new Map(packageNodes.map((node) => [node.id, node]))
    const relationEdges = edges.filter((edge) => packageNodeById.has(edge.source) && packageNodeById.has(edge.target))
    const derived = deriveCardsContainers(
        packageNodes.map((node) => ({ id: node.id, path: packagePath(node) })),
        relationEdges.map((edge) => ({ source: edge.source, target: edge.target, type: edge.data?.relType })),
    )

    if (derived.containers.length === 0) return { nodes, edges, containerCount: 0 }

    const expanded = options.expandedContainerIds ?? new Set<string>()
    const containerByChild = new Map<string, CardsDerivedContainer>()
    for (const container of derived.containers) {
        for (const childId of container.nodeIds) containerByChild.set(childId, container)
    }

    const nodeToContainer = new Map<string, string>()
    for (const node of nodes) {
        const container = containerByChild.get(node.id)
        if (container && !expanded.has(container.id)) {
            nodeToContainer.set(node.id, container.id)
        } else {
            nodeToContainer.set(node.id, node.id)
        }
    }

    const containerNodes = derived.containers
        .map((container, index) => containerNode(container, packageNodeById, options, index, expanded.has(container.id)))

    const expandedContainerIds = new Set(
        derived.containers
            .filter((container) => expanded.has(container.id))
            .flatMap((container) => container.nodeIds),
    )
    const collapsedChildIds = new Set(
        derived.containers
            .filter((container) => !expanded.has(container.id))
            .flatMap((container) => container.nodeIds),
    )

    const visibleNodes = [
        ...containerNodes,
        ...nodes.filter((node) => {
            if (!containerByChild.has(node.id)) return true
            if (collapsedChildIds.has(node.id)) return false
            return expandedContainerIds.has(node.id)
        }).map((node) => expandedContainerIds.has(node.id) ? { ...node, zIndex: 2 } : node),
    ].sort(compareNodesByPosition)

    const visibleNodeIds = new Set(visibleNodes.map((node) => node.id))
    const projectedEdges = projectContainerEdges(edges, nodeToContainer, visibleNodeIds)

    return {
        nodes: visibleNodes,
        edges: projectedEdges,
        containerCount: derived.containers.length,
    }
}

function isPackageNode(node: CardsFlowNode): boolean {
    return node.data.kind === 'package' && node.id.startsWith('pkg:')
}

function packagePath(node: CardsFlowNode): string {
    return String(node.data.subtitle || node.data.label || node.id.replace(/^pkg:/, ''))
}

function containerNode(
    container: CardsDerivedContainer,
    packageNodeById: Map<string, CardsFlowNode>,
    options: CardsLayerContainerSliceOptions,
    index: number,
    isExpanded: boolean,
): CardsFlowNode {
    const bounds = boundsForContainer(container, packageNodeById)
    const width = Math.max(CONTAINER_W, Math.min(520, bounds.width + 72))
    const height = Math.max(CONTAINER_H, Math.min(260, bounds.height + 56))
    return {
        id: container.id,
        type: 'container-card',
        position: {
            x: bounds.centerX - width / 2,
            y: bounds.centerY - height / 2,
        },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        selectable: true,
        draggable: false,
        connectable: false,
        zIndex: 0,
        style: { width, height },
        data: {
            kind: 'container',
            label: container.name,
            subtitle: options.activeLayerId ?? '',
            detail: `${container.nodeIds.length} packages`,
            accent: containerAccent(index),
            metric: `${container.nodeIds.length} packages`,
            mutedMetric: container.strategy,
            eyebrow: 'Container',
            containerId: container.id,
            childCount: container.nodeIds.length,
            containerStrategy: container.strategy,
            isExpanded,
            onToggleContainer: options.onToggleContainer,
        },
    }
}

function boundsForContainer(
    container: CardsDerivedContainer,
    packageNodeById: Map<string, CardsFlowNode>,
): { centerX: number; centerY: number; width: number; height: number } {
    const boxes = container.nodeIds
        .map((nodeId) => packageNodeById.get(nodeId))
        .filter((node): node is CardsFlowNode => !!node)
        .map((node) => {
            const width = nodeSize(node, 'width', 300)
            const height = nodeSize(node, 'height', 180)
            return {
                left: node.position.x,
                top: node.position.y,
                right: node.position.x + width,
                bottom: node.position.y + height,
            }
        })

    if (boxes.length === 0) {
        return { centerX: 0, centerY: 0, width: CONTAINER_W, height: CONTAINER_H }
    }

    const left = Math.min(...boxes.map((box) => box.left))
    const top = Math.min(...boxes.map((box) => box.top))
    const right = Math.max(...boxes.map((box) => box.right))
    const bottom = Math.max(...boxes.map((box) => box.bottom))
    return {
        centerX: (left + right) / 2,
        centerY: (top + bottom) / 2,
        width: right - left,
        height: bottom - top,
    }
}

function nodeSize(node: CardsFlowNode, key: 'width' | 'height', fallback: number): number {
    const style = node.style as { width?: unknown; height?: unknown } | undefined
    const value = style?.[key]
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function projectContainerEdges(
    edges: CardsFlowEdge[],
    nodeToContainer: Map<string, string>,
    visibleNodeIds: Set<string>,
): CardsFlowEdge[] {
    const buckets = new Map<string, {
        source: string
        target: string
        count: number
        relTypes: Set<string>
        scopes: Set<string>
        baseEdge: CardsFlowEdge
        projected: boolean
    }>()

    for (const edge of edges) {
        const source = nodeToContainer.get(edge.source) ?? edge.source
        const target = nodeToContainer.get(edge.target) ?? edge.target
        if (source === target) continue
        if (!visibleNodeIds.has(source) || !visibleNodeIds.has(target)) continue
        const key = `${source.length}:${source}\u0000${target}`
        const current = buckets.get(key)
        if (current) {
            current.count += edgeCount(edge)
            current.projected = current.projected || source !== edge.source || target !== edge.target
            if (edge.data?.relType) current.relTypes.add(edge.data.relType)
            if (edge.data?.scope) current.scopes.add(edge.data.scope)
            continue
        }
        buckets.set(key, {
            source,
            target,
            count: edgeCount(edge),
            relTypes: new Set(edge.data?.relType ? [edge.data.relType] : []),
            scopes: new Set(edge.data?.scope ? [edge.data.scope] : []),
            baseEdge: edge,
            projected: source !== edge.source || target !== edge.target,
        })
    }

    return Array.from(buckets.values()).map((bucket) => {
        if (bucket.count <= 1 && !bucket.projected) return bucket.baseEdge
        const relType = Array.from(bucket.relTypes).sort((a, b) => a.localeCompare(b)).join(', ')
            || bucket.baseEdge.data?.relType
            || 'relation'
        const scope = bucket.scopes.size === 1 ? Array.from(bucket.scopes)[0] : undefined
        return {
            ...bucket.baseEdge,
            id: `container-edge:${bucket.source}->${bucket.target}:${bucket.count}:${relType}`,
            source: bucket.source,
            target: bucket.target,
            label: bucket.count > 1 ? String(bucket.count) : bucket.baseEdge.label,
            data: {
                ...(bucket.baseEdge.data ?? {}),
                kind: bucket.count > 1 || bucket.projected ? 'aggregated' : bucket.baseEdge.data?.kind ?? 'relation',
                relType,
                scope,
                sourceEntity: bucket.baseEdge.data?.sourceEntity ?? bucket.source,
                targetEntity: bucket.baseEdge.data?.targetEntity ?? bucket.target,
            },
            style: {
                ...(bucket.baseEdge.style ?? {}),
                stroke: 'rgba(143, 216, 192, 0.38)',
                strokeWidth: Math.min(1.2 + Math.log2(bucket.count + 1), 4.8),
            },
            labelStyle: bucket.count > 1
                ? { fill: '#8fd8c0', fontSize: 11, fontWeight: 700 }
                : bucket.baseEdge.labelStyle,
        } satisfies CardsFlowEdge
    })
}

function edgeCount(edge: CardsFlowEdge): number {
    const label = typeof edge.label === 'string' ? Number.parseInt(edge.label, 10) : Number.NaN
    return Number.isFinite(label) && label > 0 ? label : 1
}

function containerAccent(index: number): string {
    const accents = [CONTAINER_ACCENT, '#d4a574', '#9eb8ff', '#d89fba', '#b8d86f']
    return accents[index % accents.length]
}

function compareNodesByPosition(a: CardsFlowNode, b: CardsFlowNode): number {
    return a.position.y - b.position.y || a.position.x - b.position.x || a.id.localeCompare(b.id)
}

export function aggregateLayerContainerEdgesForTests(
    edges: CardsFlowEdge[],
    nodeToContainer: Map<string, string>,
) {
    return aggregateCardsContainerEdges(
        edges.map((edge) => ({ source: edge.source, target: edge.target, type: edge.data?.relType })),
        nodeToContainer,
    )
}
