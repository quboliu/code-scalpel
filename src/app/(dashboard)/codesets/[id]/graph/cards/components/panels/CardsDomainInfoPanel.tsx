import styles from '../../cards.module.css'
import {
    buildCardsDomainInfo,
    type CardsDomainFlowStep,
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

    // domain 型：实体 / 业务规则 / 跨领域交互 是否有内容
    const hasDomainLists = info.entityList.length > 0 || info.businessRuleList.length > 0 || info.crossDomainList.length > 0
    // flow 型：入口点 + steps
    const hasFlowDetail = !!info.entryPointMeta || info.flowSteps.length > 0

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

            {/* domain 型：实体分项列表 + 业务规则列表 + 跨领域交互列表 */}
            {hasDomainLists && (
                <div data-testid="ua-cards-domain-detail-lists">
                    {info.entityList.length > 0 && (
                        <div data-testid="ua-cards-domain-entity-list">
                            <SectionTitle>{locale.domainPanel.entities}</SectionTitle>
                            <div className={styles.domainEntityChips}>
                                {info.entityList.map((entity) => (
                                    <span key={entity} className={styles.domainEntityChip}>{entity}</span>
                                ))}
                            </div>
                        </div>
                    )}
                    {info.businessRuleList.length > 0 && (
                        <div data-testid="ua-cards-domain-business-rules">
                            <SectionTitle>{locale.domainPanel.businessRules}</SectionTitle>
                            <ul className={styles.domainDetailList}>
                                {info.businessRuleList.map((rule, i) => (
                                    <li key={i} className={styles.domainDetailListItem}>
                                        <span className={styles.domainDetailListBullet}>–</span>
                                        <span>{rule}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {info.crossDomainList.length > 0 && (
                        <div data-testid="ua-cards-domain-cross-domain">
                            <SectionTitle>{locale.domainPanel.crossDomainInteractions}</SectionTitle>
                            <ul className={styles.domainDetailList}>
                                {info.crossDomainList.map((item, i) => (
                                    <li key={i} className={styles.domainDetailListItem}>
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}

            {/* flow 型：入口点突出 + 有序 step 卡片（可点击 reveal） */}
            {hasFlowDetail && (
                <div data-testid="ua-cards-domain-flow-detail">
                    {info.entryPointMeta && (
                        <div data-testid="ua-cards-domain-entry-point">
                            <SectionTitle>{locale.domainPanel.entryPoint}</SectionTitle>
                            <div className={styles.domainEntryPoint}>{info.entryPointMeta}</div>
                        </div>
                    )}
                    {info.flowSteps.length > 0 && (
                        <div data-testid="ua-cards-domain-flow-steps">
                            <SectionTitle>{locale.domainPanel.steps}</SectionTitle>
                            <DomainFlowStepList steps={info.flowSteps} onReveal={onReveal} />
                        </div>
                    )}
                </div>
            )}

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

/** 有序 flow step 卡片列表，每张含 sourcePath + lineRange，可点击调用 onReveal 跳转到实现节点 */
function DomainFlowStepList({
    steps,
    onReveal,
}: {
    steps: CardsDomainFlowStep[]
    onReveal?: (nodeId: string) => void
}) {
    return (
        <ol className={styles.domainFlowStepList}>
            {steps.map((step) => (
                <li key={step.revealNodeId}>
                    <button
                        type="button"
                        className={styles.domainFlowStepCard}
                        disabled={!onReveal}
                        onClick={() => onReveal?.(step.revealNodeId)}
                        data-testid={`ua-cards-domain-flow-step-${step.revealNodeId}`}
                    >
                        <span className={styles.domainFlowStepOrder}>{step.order}.</span>
                        <span className={styles.domainFlowStepBody}>
                            <span className={styles.domainFlowStepLabel}>{step.label}</span>
                            {(step.sourcePath || step.lineRange) && (
                                <span className={styles.domainFlowStepMeta}>
                                    {step.sourcePath}
                                    {step.lineRange && <span>{step.lineRange}</span>}
                                </span>
                            )}
                        </span>
                    </button>
                </li>
            ))}
        </ol>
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
