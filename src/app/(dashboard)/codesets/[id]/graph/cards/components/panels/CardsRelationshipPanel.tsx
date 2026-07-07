import styles from '../../cards.module.css'
import type { CardsGraphModel, CardsSelection } from '../../lib/cardsModel'
import type { CardsLocale } from '../../lib/locales'
import { buildCardsRelationshipInfo } from '../../lib/cardsRelationshipInfo'
import { MetricGrid, SectionTitle } from './CardsPanelPrimitives'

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
    const info = buildCardsRelationshipInfo(selection, model, locale)
    return (
        <section className={styles.relationshipPanel} data-testid="ua-cards-relationship-panel">
            <SectionTitle>{locale.panel.oneHopNetwork} · {info.rows.length}</SectionTitle>
            <MetricGrid items={info.metrics.map((metric) => [metric.label, metric.value])} />
            {info.rows.length === 0 ? (
                <div className={styles.relationshipEmpty}>{locale.panel.noRelations}</div>
            ) : (
                <div className={styles.relationshipList}>
                    {info.groups.map((group) => (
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
                                        {row.count ? <span>{row.count}</span> : null}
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
