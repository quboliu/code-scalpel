import { cleanCardsKnowledgeDisplayText } from './cardsKnowledgeDisplay'
import type { CardsKnowledgeGraph, CardsKnowledgeNode } from './cardsKnowledgeGraph'

export type CardsKnowledgePanelRelationDirection = 'outgoing' | 'incoming'

export type CardsKnowledgePanelRelation = {
    id: string
    direction: CardsKnowledgePanelRelationDirection
    label: string
    targetLabel: string
    targetNodeId?: string
    targetKind?: CardsKnowledgeNode['kind']
    targetSubtitle?: string
    preview?: string
    source: 'edge' | 'meta'
}

export type CardsKnowledgePanelRelationGroups = {
    outgoing: CardsKnowledgePanelRelation[]
    incoming: CardsKnowledgePanelRelation[]
}

const MAX_RELATIONS_PER_DIRECTION = 16

export function buildCardsKnowledgePanelRelations(
    node: CardsKnowledgeNode,
    graph?: CardsKnowledgeGraph | null,
): CardsKnowledgePanelRelationGroups {
    const groups: CardsKnowledgePanelRelationGroups = { outgoing: [], incoming: [] }
    const dedupeKeys = new Set<string>()
    const edgeEndpointKeys = new Set<string>()

    if (graph) {
        for (const edge of graph.edges) {
            if (edge.source !== node.id && edge.target !== node.id) continue
            const direction: CardsKnowledgePanelRelationDirection = edge.source === node.id ? 'outgoing' : 'incoming'
            const targetNodeId = direction === 'outgoing' ? edge.target : edge.source
            const targetNode = graph.nodeById.get(targetNodeId)
            if (!targetNode) continue

            edgeEndpointKeys.add(`${direction}|${targetNode.id}`)
            pushRelation(groups, dedupeKeys, {
                id: edge.id,
                direction,
                label: cleanCardsKnowledgeDisplayText(edge.label || edge.relType || edge.type),
                targetLabel: targetNode.label,
                targetNodeId: targetNode.id,
                targetKind: targetNode.kind,
                targetSubtitle: targetNode.subtitle,
                preview: relationPreview(targetNode),
                source: 'edge',
            })
        }
    }

    for (const item of stringArrayMeta(node, 'wikilinks')) {
        const targetNode = resolveKnowledgeRelationTarget(item, graph)
        if (targetNode && edgeEndpointKeys.has(`outgoing|${targetNode.id}`)) continue
        pushRelation(groups, dedupeKeys, metaRelation(node.id, 'outgoing', item, 'wikilink', targetNode))
    }

    for (const item of stringArrayMeta(node, 'backlinks')) {
        const targetNode = resolveKnowledgeRelationTarget(item, graph)
        if (targetNode && edgeEndpointKeys.has(`incoming|${targetNode.id}`)) continue
        pushRelation(groups, dedupeKeys, metaRelation(node.id, 'incoming', item, 'backlink', targetNode))
    }

    groups.outgoing = groups.outgoing.slice(0, MAX_RELATIONS_PER_DIRECTION)
    groups.incoming = groups.incoming.slice(0, MAX_RELATIONS_PER_DIRECTION)
    return groups
}

function pushRelation(
    groups: CardsKnowledgePanelRelationGroups,
    dedupeKeys: Set<string>,
    relation: CardsKnowledgePanelRelation,
) {
    const key = relation.targetNodeId
        ? `${relation.direction}|node:${relation.targetNodeId}|${relation.label}`
        : `${relation.direction}|text:${relation.targetLabel}|${relation.label}`
    if (dedupeKeys.has(key)) return
    dedupeKeys.add(key)
    groups[relation.direction].push(relation)
}

function metaRelation(
    nodeId: string,
    direction: CardsKnowledgePanelRelationDirection,
    value: string,
    label: string,
    targetNode?: CardsKnowledgeNode,
): CardsKnowledgePanelRelation {
    const targetLabel = targetNode?.label ?? relationTextLabel(value)
    return {
        id: `knowledge-panel:${direction}:${nodeId}:${label}:${targetNode?.id ?? targetLabel}`,
        direction,
        label,
        targetLabel,
        targetNodeId: targetNode?.id,
        targetKind: targetNode?.kind,
        targetSubtitle: targetNode?.subtitle,
        preview: targetNode ? relationPreview(targetNode) : undefined,
        source: 'meta',
    }
}

function resolveKnowledgeRelationTarget(value: string, graph?: CardsKnowledgeGraph | null): CardsKnowledgeNode | undefined {
    if (!graph) return undefined
    const normalized = relationTextLabel(value)
    const candidates = [
        value.trim(),
        normalized,
        normalized.toLowerCase(),
    ].filter(Boolean)

    for (const candidate of candidates) {
        const byId = graph.nodeById.get(candidate)
        if (byId) return byId
    }

    const normalizedLower = normalized.toLowerCase()
    return graph.nodes.find((candidate) => (
        candidate.label.toLowerCase() === normalizedLower
        || candidate.sourceNodeId.toLowerCase() === normalizedLower
    ))
}

function relationPreview(node: CardsKnowledgeNode): string {
    return cleanCardsKnowledgeDisplayText(
        stringMeta(node, 'excerpt')
        || node.detail
        || stringMeta(node, 'content')
        || node.subtitle,
    )
}

function relationTextLabel(value: string): string {
    const trimmed = cleanCardsKnowledgeDisplayText(value)
    const wikilink = trimmed.match(/^\[\[([^|\]]+)(?:\|([^\]]+))?\]\]$/)
    if (wikilink) return (wikilink[2] || wikilink[1]).trim()
    return trimmed
}

function stringArrayMeta(node: CardsKnowledgeNode, key: 'wikilinks' | 'backlinks'): string[] {
    const value = node.meta?.[key]
    if (!Array.isArray(value)) return []
    return value
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
}

function stringMeta(node: CardsKnowledgeNode, key: string): string {
    const value = node.meta?.[key]
    return typeof value === 'string' ? value.trim() : ''
}
