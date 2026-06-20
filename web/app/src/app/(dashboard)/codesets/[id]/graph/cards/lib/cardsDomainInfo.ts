import type {
    CardsDomainFlowEdge,
    CardsDomainFlowNode,
    CardsDomainGraph,
    CardsDomainNodeKind,
} from './cardsDomainGraph'
import type { CardsLocale } from './locales'
import { normalizeSourcePath } from './cardsViewUtils'

export type CardsDomainPanelRelationDirection = 'outgoing' | 'incoming'

export type CardsDomainPanelRelation = {
    id: string
    direction: CardsDomainPanelRelationDirection
    label: string
    targetLabel: string
    targetNodeId: string
    targetKind: CardsDomainNodeKind
    targetSummary: string
}

export type CardsDomainInfo = {
    nodeId: string
    title: string
    typeLabel: string
    subtitle: string
    summary: string
    accent: string
    metrics: Array<[string, string | number]>
    outgoing: CardsDomainPanelRelation[]
    incoming: CardsDomainPanelRelation[]
    metadataRows: Array<[string, string]>
    sourceRows: Array<[string, string]>
}

const MAX_DOMAIN_RELATIONS_PER_DIRECTION = 20

export function buildCardsDomainInfo(
    node: CardsDomainFlowNode,
    graph: CardsDomainGraph,
    locale: CardsLocale,
): CardsDomainInfo {
    const outgoing = buildCardsDomainPanelRelations(node, graph, 'outgoing', locale)
    const incoming = buildCardsDomainPanelRelations(node, graph, 'incoming', locale)
    return {
        nodeId: node.id,
        title: node.data.label,
        typeLabel: domainKindLabel(node.data.kind, locale),
        subtitle: domainSubtitle(node),
        summary: node.data.summary,
        accent: node.data.accent,
        metrics: domainMetrics(node, graph, outgoing.length, incoming.length, locale),
        outgoing,
        incoming,
        metadataRows: domainMetadataRows(node, locale),
        sourceRows: domainSourceRows(node, locale),
    }
}

function buildCardsDomainPanelRelations(
    node: CardsDomainFlowNode,
    graph: CardsDomainGraph,
    direction: CardsDomainPanelRelationDirection,
    locale: CardsLocale,
): CardsDomainPanelRelation[] {
    const relations: CardsDomainPanelRelation[] = []
    for (const edge of graph.edges) {
        const matches = direction === 'outgoing' ? edge.source === node.id : edge.target === node.id
        if (!matches) continue
        const targetNodeId = direction === 'outgoing' ? edge.target : edge.source
        const targetNode = graph.nodeById.get(targetNodeId)
        if (!targetNode) continue
        relations.push({
            id: edge.id,
            direction,
            label: domainRelationLabel(edge, locale),
            targetLabel: targetNode.data.label,
            targetNodeId: targetNode.id,
            targetKind: targetNode.data.kind,
            targetSummary: targetNode.data.summary,
        })
    }
    return relations.slice(0, MAX_DOMAIN_RELATIONS_PER_DIRECTION)
}

function domainMetrics(
    node: CardsDomainFlowNode,
    graph: CardsDomainGraph,
    outgoingCount: number,
    incomingCount: number,
    locale: CardsLocale,
): Array<[string, string | number]> {
    const relationCount = outgoingCount + incomingCount
    if (node.data.kind === 'domain') {
        return [
            [locale.common.links, relationCount],
            [locale.domainPanel.flows, countOutgoingRelations(node, graph, 'contains_flow')],
            [locale.domainPanel.outgoing, outgoingCount],
            [locale.domainPanel.incoming, incomingCount],
        ]
    }
    if (node.data.kind === 'flow') {
        return [
            [locale.common.links, relationCount],
            [locale.domainPanel.steps, countOutgoingRelations(node, graph, 'flow_step')],
            [locale.panel.fileCount, numberMeta(node, 'fileCount') ?? 0],
            [locale.domainPanel.incoming, incomingCount],
        ]
    }
    return [
        [locale.common.links, relationCount],
        [locale.domainPanel.order, node.data.order ?? '-'],
        [locale.panel.symbolCount, numberMeta(node, 'symbolCount') ?? 0],
        [locale.panel.loc, numberMeta(node, 'loc') ?? 0],
    ]
}

function countOutgoingRelations(node: CardsDomainFlowNode, graph: CardsDomainGraph, relType: string): number {
    return graph.edges.filter((edge) => edge.source === node.id && edge.data?.relType === relType).length
}

function domainMetadataRows(node: CardsDomainFlowNode, locale: CardsLocale): Array<[string, string]> {
    return [
        [locale.domainPanel.type, domainKindLabel(node.data.kind, locale)],
        [locale.domainPanel.domainId, node.data.domainId],
        [locale.domainPanel.flowId, node.data.flowId],
        [locale.domainPanel.entryPoint, stringMeta(node, 'entryPoint') || node.data.entryPoint],
        [locale.domainPanel.entryType, stringMeta(node, 'entryType')],
        [locale.domainPanel.entities, stringArrayMeta(node, 'entities').join(locale.common.listSeparator)],
        [locale.domainPanel.businessRules, stringArrayMeta(node, 'businessRules').join(locale.common.listSeparator)],
        [locale.domainPanel.crossDomainInteractions, stringArrayMeta(node, 'crossDomainInteractions').join(locale.common.listSeparator)],
        [locale.domainPanel.tags, stringArrayMeta(node, 'tags').join(locale.common.listSeparator)],
    ].filter((row): row is [string, string] => Boolean(row[1]))
}

function domainSourceRows(node: CardsDomainFlowNode, locale: CardsLocale): Array<[string, string]> {
    return [
        [locale.common.path, node.data.source?.path ? normalizeSourcePath(node.data.source.path) : ''],
        [locale.domainPanel.lineRange, lineRangeText(node.data.source?.lineRange)],
        [locale.domainPanel.packageId, node.data.source?.packageId ?? node.data.packageId],
        [locale.domainPanel.fileId, node.data.source?.fileId ?? node.data.fileId],
        [locale.domainPanel.sourceNode, node.data.source?.sourceNodeId ?? node.data.sourceNodeId],
    ].filter((row): row is [string, string] => Boolean(row[1]))
}

function domainSubtitle(node: CardsDomainFlowNode): string {
    if (node.data.kind === 'domain') return node.data.domainId ?? node.id
    if (node.data.kind === 'flow') return node.data.entryPoint || node.data.flowId || node.id
    return node.data.source?.path ? normalizeSourcePath(node.data.source.path) : node.data.fileId ?? node.id
}

function domainKindLabel(kind: CardsDomainNodeKind, locale: CardsLocale): string {
    if (kind === 'domain') return locale.domainPanel.domainNode
    if (kind === 'flow') return locale.domainPanel.flowNode
    return locale.domainPanel.stepNode
}

function domainRelationLabel(edge: CardsDomainFlowEdge, locale: CardsLocale): string {
    const relType = typeof edge.data?.relType === 'string' ? edge.data.relType : ''
    if (relType === 'contains_flow') return locale.domainPanel.containsFlow
    if (relType === 'flow_step') return locale.domainPanel.flowStep
    if (relType === 'cross_domain') return locale.domainPanel.crossDomain
    if (typeof edge.data?.label === 'string' && edge.data.label.trim()) return edge.data.label.trim()
    if (typeof edge.label === 'string' && edge.label.trim()) return edge.label.trim()
    return relType || locale.panel.relations
}

function lineRangeText(lineRange: [number, number] | undefined): string {
    if (!lineRange) return ''
    const [start, end] = lineRange
    return start === end ? `L${start}` : `L${start}-L${end}`
}

function numberMeta(node: CardsDomainFlowNode, key: string): number | undefined {
    const value = node.data.metadata?.[key]
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function stringMeta(node: CardsDomainFlowNode, key: string): string {
    const value = node.data.metadata?.[key]
    return typeof value === 'string' ? value.trim() : ''
}

function stringArrayMeta(node: CardsDomainFlowNode, key: string): string[] {
    const value = node.data.metadata?.[key]
    if (!Array.isArray(value)) return []
    return value
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
}
