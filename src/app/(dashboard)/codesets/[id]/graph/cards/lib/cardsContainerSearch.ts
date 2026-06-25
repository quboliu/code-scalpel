import type { CardsFlowNode, CardsSelection } from './cardsModel'

export type CardsContainerSearchState = {
    hitIds: Set<string>
    containerHitCounts: Map<string, number>
}

export function propagateCardsContainerSearchHits(
    visibleNodes: CardsFlowNode[],
    visibleHitIds: Set<string>,
    rawHitIds: Set<string>,
): CardsContainerSearchState {
    const hitIds = new Set(visibleHitIds)
    const containerHitCounts = new Map<string, number>()

    for (const node of visibleNodes) {
        if (rawHitIds.has(node.id)) hitIds.add(node.id)
        if (node.data.kind !== 'container') continue
        if (node.data.isExpanded) continue
        const childNodeIds = childIdsForContainer(node)
        if (childNodeIds.length === 0) continue
        const count = childNodeIds.reduce((sum, childNodeId) => sum + (rawHitIds.has(childNodeId) ? 1 : 0), 0)
        if (count === 0) continue
        hitIds.add(node.id)
        containerHitCounts.set(node.id, count)
    }

    return { hitIds, containerHitCounts }
}

export function findCardsContainerForChildNode(
    visibleNodes: CardsFlowNode[],
    childNodeId: string,
): CardsFlowNode | null {
    for (const node of visibleNodes) {
        if (node.data.kind !== 'container') continue
        if (childIdsForContainer(node).includes(childNodeId)) return node
    }
    return null
}

export function packageNodeIdForCardsSelection(selection: CardsSelection | undefined): string | null {
    if (!selection) return null
    if (selection.kind === 'package') return selection.nodeId
    if (selection.kind === 'file') return `pkg:${selection.file.packageId}`
    if (selection.kind === 'symbol') {
        if (selection.pkg) return selection.pkg.nodeId
        if (selection.file) return `pkg:${selection.file.packageId}`
    }
    return null
}

function childIdsForContainer(node: CardsFlowNode): string[] {
    return Array.isArray(node.data.childNodeIds)
        ? node.data.childNodeIds.filter((item): item is string => typeof item === 'string' && item.length > 0)
        : []
}
