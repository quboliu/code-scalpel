import styles from '../../cards.module.css'
import {
    buildCardsDomainInfo,
    type CardsDomainPanelRelation,
} from '../../lib/cardsDomainInfo'
import type { CardsDomainFlowNode, CardsDomainGraph } from '../../lib/cardsDomainGraph'
import type { CardsLocale } from '../../lib/locales'
import { MetricGrid, PanelTitle, SectionTitle } from './CardsPanelPrimitives'

export function CardsDomainInfoPanel({
    node,
    graph,
    locale,
    onReveal,
}: {
    node: CardsDomainFlowNode
    graph: CardsDomainGraph
    locale: CardsLocale
    onReveal?: (nodeId: string) => void
}) {
    const info = buildCardsDomainInfo(node, graph, locale)
    const hasRelations = info.outgoing.length > 0 || info.incoming.length > 0

    return (
        <div className={styles.panelBody} data-testid="ua-cards-domain-info-panel">
            <PanelTitle
                eyebrow={locale.domainPanel.eyebrow}
                title={info.title}
                subtitle={`${info.typeLabel} / ${info.subtitle}`}
            />
            <MetricGrid items={info.metrics} />

            <SectionTitle>{locale.domainPanel.summary}</SectionTitle>
            <p className={styles.knowledgeDetailText}>{info.summary}</p>

            <SectionTitle>{locale.domainPanel.relationships}</SectionTitle>
            {hasRelations ? (
                <div className={styles.knowledgeRelationList} data-testid="ua-cards-domain-relations">
                    <DomainRelationGroup
                        title={locale.domainPanel.outgoingRelations}
                        empty={locale.domainPanel.noOutgoingRelations}
                        relations={info.outgoing}
                        locale={locale}
                        onReveal={onReveal}
                    />
                    <DomainRelationGroup
                        title={locale.domainPanel.incomingRelations}
                        empty={locale.domainPanel.noIncomingRelations}
                        relations={info.incoming}
                        locale={locale}
                        onReveal={onReveal}
                    />
                </div>
            ) : (
                <p className={styles.relationshipEmpty} data-testid="ua-cards-domain-relations-empty">
                    {locale.domainPanel.noRelations}
                </p>
            )}

            {info.sourceRows.length > 0 && (
                <>
                    <SectionTitle>{locale.domainPanel.source}</SectionTitle>
                    <DomainInfoRows rows={info.sourceRows} testId="ua-cards-domain-source" />
                </>
            )}

            {info.metadataRows.length > 0 && (
                <>
                    <SectionTitle>{locale.domainPanel.metadata}</SectionTitle>
                    <DomainInfoRows rows={info.metadataRows} testId="ua-cards-domain-metadata" />
                </>
            )}
        </div>
    )
}

function DomainRelationGroup({
    title,
    empty,
    relations,
    locale,
    onReveal,
}: {
    title: string
    empty: string
    relations: CardsDomainPanelRelation[]
    locale: CardsLocale
    onReveal?: (nodeId: string) => void
}) {
    return (
        <section className={styles.knowledgeRelationGroup}>
            <div className={styles.knowledgeRelationHeader}>
                <span>{title}</span>
                <span>{relations.length}</span>
            </div>
            {relations.length > 0 ? relations.map((relation) => (
                <button
                    key={relation.id}
                    type="button"
                    className={styles.knowledgeRelationRow}
                    disabled={!onReveal}
                    onClick={() => onReveal?.(relation.targetNodeId)}
                    data-testid={`ua-cards-domain-relation-${relation.direction}-${relation.targetNodeId}`}
                >
                    <span className={styles.knowledgeRelationRowTop}>
                        <span className={styles.knowledgeRelationTarget}>{relation.targetLabel}</span>
                        <span className={styles.knowledgeRelationType}>
                            {domainKindLabel(relation.targetKind, locale)}
                        </span>
                    </span>
                    <span className={styles.knowledgeRelationMeta}>
                        <span>{relation.label}</span>
                    </span>
                    {relation.targetSummary && <span className={styles.knowledgeRelationPreview}>{relation.targetSummary}</span>}
                </button>
            )) : (
                <p className={styles.knowledgeRelationGroupEmpty}>{empty}</p>
            )}
        </section>
    )
}

function DomainInfoRows({ rows, testId }: { rows: Array<[string, string]>; testId: string }) {
    return (
        <dl className={styles.knowledgeMetaList} data-testid={testId}>
            {rows.map(([label, value]) => (
                <div key={label}>
                    <dt>{label}</dt>
                    <dd title={value}>{value}</dd>
                </div>
            ))}
        </dl>
    )
}

function domainKindLabel(kind: CardsDomainPanelRelation['targetKind'], locale: CardsLocale): string {
    if (kind === 'domain') return locale.domainPanel.domainNode
    if (kind === 'flow') return locale.domainPanel.flowNode
    return locale.domainPanel.stepNode
}
