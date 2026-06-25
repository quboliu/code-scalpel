import styles from '../../cards.module.css'
import type { CardsFlowEdge, CardsGraphModel, CardsSelection } from '../../lib/cardsModel'
import { selectionLabel } from '../../lib/cardsVisibleGraph'
import type { CardsLocale } from '../../lib/locales'
import { normalizeSourcePath } from '../../lib/cardsViewUtils'
import { SectionTitle } from './CardsPanelPrimitives'

type RelationshipRow = {
    id: string
    relatedNodeId: string
    relatedLabel: string
    relatedKind: string
    direction: 'outgoing' | 'incoming'
    arrow: string
    relType: string
    directionLabel: string
    scope?: string
    aggregated: boolean
    explanation: string
    entityPath?: string
}

type RelationshipGroup = {
    id: string
    directionLabel: string
    relType: string
    rows: RelationshipRow[]
}

const MAX_RELATIONSHIP_ROWS = 12

export function CardsRelationshipPanel({
    selection,
    model,
    locale,
    onPick,
}: {
    selection: CardsSelection
    model: CardsGraphModel
    locale: CardsLocale
    onPick: (nodeId: string) => void
}) {
    const rows = relationshipRows(selection, model, locale)
    const groups = groupRelationshipRows(rows.slice(0, MAX_RELATIONSHIP_ROWS))
    return (
        <section className={styles.relationshipPanel} data-testid="ua-cards-relationship-panel">
            <SectionTitle>{locale.panel.oneHopNetwork} · {rows.length}</SectionTitle>
            {rows.length === 0 ? (
                <div className={styles.relationshipEmpty}>{locale.panel.noRelations}</div>
            ) : (
                <div className={styles.relationshipList}>
                    {groups.map((group) => (
                        <div
                            key={group.id}
                            className={styles.relationshipGroup}
                            data-testid="ua-cards-relationship-group"
                        >
                            <div className={styles.relationshipGroupHeader}>
                                <span className={styles.relationshipGroupTitle}>
                                    <span>{group.directionLabel}</span>
                                    <span className={styles.relationshipGroupType}>{group.relType}</span>
                                </span>
                                <span className={styles.relationshipGroupCount} data-testid="ua-cards-relationship-group-count">
                                    {group.rows.length}
                                </span>
                            </div>
                            {group.rows.map((row) => (
                                <button
                                    key={row.id}
                                    type="button"
                                    className={styles.relationshipRow}
                                    onClick={() => onPick(row.relatedNodeId)}
                                    data-testid="ua-cards-relationship-row"
                                >
                                    <span className={styles.relationshipRowHeader}>
                                        <span className={styles.kindPill}>{row.relType}</span>
                                        <span className={styles.relationshipArrow}>{row.arrow}</span>
                                        <span className={styles.relationshipNodeText}>{row.relatedLabel}</span>
                                        <span className={styles.listMeta}>{row.directionLabel}</span>
                                    </span>
                                    <span className={styles.relationshipExplanation}>
                                        <strong>{locale.panel.pathExplanation}</strong>
                                        {row.explanation}
                                    </span>
                                    {row.entityPath ? (
                                        <span className={styles.relationshipEntityPath}>
                                            <strong>{locale.panel.entityPath}</strong>
                                            {row.entityPath}
                                        </span>
                                    ) : null}
                                    <span className={styles.relationshipRowMeta}>
                                        <span>{row.relatedKind}</span>
                                        {row.scope ? <span>{locale.panel.scope}: {row.scope}</span> : null}
                                        {row.aggregated ? <span>{locale.panel.aggregated}</span> : null}
                                    </span>
                                </button>
                            ))}
                        </div>
                    ))}
                </div>
            )}
        </section>
    )
}

function relationshipRows(selection: CardsSelection, model: CardsGraphModel, locale: CardsLocale): RelationshipRow[] {
    return collectRelationshipEdges(model)
        .filter((edge) => edge.source === selection.nodeId || edge.target === selection.nodeId)
        .map((edge) => {
            const currentIsSource = edge.source === selection.nodeId
            const direction: RelationshipRow['direction'] = currentIsSource ? 'outgoing' : 'incoming'
            const relatedRawNodeId = currentIsSource ? edge.target : edge.source
            const relatedNodeId = clickableNodeId(relatedRawNodeId, model)
            const sourceLabel = endpointLabel(edge, edge.source, model)
            const targetLabel = endpointLabel(edge, edge.target, model)
            const relatedSelection = model.nodeToSelection.get(relatedNodeId)
            const relType = edge.data?.relType || locale.panel.relations
            const explanation = `${sourceLabel} -> ${targetLabel} · ${relType}`
            const entityPath = entityPathFor(edge, sourceLabel, targetLabel)
            return {
                id: edge.id,
                relatedNodeId,
                relatedLabel: endpointLabel(edge, relatedRawNodeId, model),
                relatedKind: relatedSelection ? selectionKindLabel(relatedSelection, locale) : nodeKindFallback(relatedRawNodeId, locale),
                direction,
                arrow: currentIsSource ? '->' : '<-',
                relType,
                directionLabel: currentIsSource ? locale.panel.outgoing : locale.panel.incoming,
                scope: edge.data?.scope,
                aggregated: edge.data?.kind === 'aggregated',
                explanation,
                entityPath,
            }
        })
        .sort((a, b) => directionRank(a.direction) - directionRank(b.direction)
            || Number(a.aggregated) - Number(b.aggregated)
            || a.relType.localeCompare(b.relType)
            || a.relatedLabel.localeCompare(b.relatedLabel))
}

function groupRelationshipRows(rows: RelationshipRow[]): RelationshipGroup[] {
    const groups = new Map<string, RelationshipGroup>()
    for (const row of rows) {
        const id = `${row.direction}:${row.relType}`
        const group = groups.get(id)
        if (group) {
            group.rows.push(row)
            continue
        }
        groups.set(id, {
            id,
            directionLabel: row.directionLabel,
            relType: row.relType,
            rows: [row],
        })
    }
    return Array.from(groups.values())
}

function directionRank(direction: RelationshipRow['direction']): number {
    return direction === 'outgoing' ? 0 : 1
}

function collectRelationshipEdges(model: CardsGraphModel): CardsFlowEdge[] {
    const edgesById = new Map<string, CardsFlowEdge>()
    const slices = [
        { edges: model.overviewEdges },
        ...Array.from(model.packageOverviewByLayer.values()),
        ...Array.from(model.detailByPackage.values()),
    ]
    for (const slice of slices) {
        for (const edge of slice.edges) {
            if (edge.data?.kind === 'hierarchy') continue
            edgesById.set(edge.id, edge)
        }
    }
    return Array.from(edgesById.values())
}

function endpointLabel(edge: CardsFlowEdge, nodeId: string, model: CardsGraphModel): string {
    const resolvedNodeId = clickableNodeId(nodeId, model)
    const selection = model.nodeToSelection.get(resolvedNodeId)
    if (selection) return selectionLabel(selection)
    if (nodeId === edge.source && edge.data?.sourceEntity) return compactEntity(edge.data.sourceEntity)
    if (nodeId === edge.target && edge.data?.targetEntity) return compactEntity(edge.data.targetEntity)
    return compactEntity(nodeId)
}

function clickableNodeId(nodeId: string, model: CardsGraphModel): string {
    if (model.nodeToSelection.has(nodeId)) return nodeId
    if (nodeId.startsWith('portal:layer:')) {
        const layerId = nodeId.slice('portal:layer:'.length)
        const layer = model.layers.find((item) => item.id === layerId)
        if (layer) return layer.nodeId
    }
    if (nodeId.startsWith('portal:')) {
        const packageId = nodeId.slice('portal:'.length)
        const pkg = model.packages.find((item) => item.id === packageId)
        if (pkg) return pkg.nodeId
    }
    return nodeId
}

function entityPathFor(edge: CardsFlowEdge, sourceLabel: string, targetLabel: string): string | undefined {
    const sourceEntity = edge.data?.sourceEntity ? compactEntity(edge.data.sourceEntity) : ''
    const targetEntity = edge.data?.targetEntity ? compactEntity(edge.data.targetEntity) : ''
    if (!sourceEntity || !targetEntity) return undefined
    const labelPath = `${sourceLabel} -> ${targetLabel}`
    const entityPath = `${sourceEntity} -> ${targetEntity}`
    return entityPath === labelPath ? undefined : entityPath
}

function compactEntity(value: string): string {
    if (!value) return value
    if (value.startsWith('file:')) return normalizeSourcePath(value.slice('file:'.length))
    if (value.startsWith('symbol:')) return normalizeSourcePath(value.slice('symbol:'.length))
    return normalizeSourcePath(value)
}

function selectionKindLabel(selection: CardsSelection, locale: CardsLocale): string {
    if (selection.kind === 'layer') return locale.nodeKinds.layer
    if (selection.kind === 'package') return locale.nodeKinds.package
    if (selection.kind === 'file') return locale.nodeKinds.file
    return selection.symbol.kind || locale.nodeKinds.symbol
}

function nodeKindFallback(nodeId: string, locale: CardsLocale): string {
    if (nodeId.startsWith('portal:')) return locale.common.portal
    if (nodeId.startsWith('pkg:')) return locale.nodeKinds.package
    if (nodeId.startsWith('file:')) return locale.nodeKinds.file
    if (nodeId.startsWith('symbol:')) return locale.nodeKinds.symbol
    return locale.common.nodes
}
