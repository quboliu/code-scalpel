import { useState } from 'react'

import styles from '../../cards.module.css'
import { cleanCardsKnowledgeDisplayPath, cleanCardsKnowledgeDisplayText } from '../../lib/cardsKnowledgeDisplay'
import type { CardsKnowledgeGraph, CardsKnowledgeNode } from '../../lib/cardsKnowledgeGraph'
import {
    buildCardsKnowledgePanelRelations,
    type CardsKnowledgePanelRelation,
} from '../../lib/cardsKnowledgePanelRelations'
import type { CardsLocale } from '../../lib/locales'
import { MetricGrid, PanelTitle, SectionTitle } from './CardsPanelPrimitives'

const CONTENT_PREVIEW_LIMIT = 1500

export function CardsKnowledgeInfoPanel({ node, graph, locale, onReveal }: {
    node: CardsKnowledgeNode
    graph?: CardsKnowledgeGraph | null
    locale: CardsLocale
    onReveal?: (nodeId: string) => void
}) {
    const [showFullContent, setShowFullContent] = useState(false)

    const metaRows = knowledgeMetaRows(node, locale)
    const detail = cleanCardsKnowledgeDisplayText(node.detail || node.subtitle)
    const excerpt = cleanCardsKnowledgeDisplayText(stringMeta(node, 'excerpt'))
    const content = stringMeta(node, 'content')
    const relations = buildCardsKnowledgePanelRelations(node, graph)
    const hasRelations = relations.outgoing.length > 0 || relations.incoming.length > 0

    return (
        <div className={styles.panelBody} data-testid="ua-cards-knowledge-info-panel">
            <PanelTitle
                eyebrow={locale.knowledgePanel.eyebrow}
                title={node.label}
                subtitle={`${kindLabel(node.kind, locale)} / ${node.subtitle}`}
            />
            <MetricGrid
                items={[
                    [locale.common.links, Math.round(node.degree)],
                    [locale.knowledgePanel.incoming, Math.round(node.inDegree)],
                    [locale.knowledgePanel.outgoing, Math.round(node.outDegree)],
                    [locale.knowledgePanel.community, compactCommunity(node.communityId)],
                ]}
            />
            <SectionTitle>{locale.knowledgePanel.classification}</SectionTitle>
            <dl className={styles.knowledgeMetaList}>
                <div>
                    <dt>{locale.knowledgePanel.type}</dt>
                    <dd title={kindLabel(node.kind, locale)}>{kindLabel(node.kind, locale)}</dd>
                </div>
                {stringMeta(node, 'category') && (
                    <div>
                        <dt>{locale.knowledgePanel.category}</dt>
                        <dd title={cleanCardsKnowledgeDisplayText(stringMeta(node, 'category'))}>
                            {cleanCardsKnowledgeDisplayText(stringMeta(node, 'category'))}
                        </dd>
                    </div>
                )}
            </dl>
            <SectionTitle>{locale.knowledgePanel.summary}</SectionTitle>
            <p className={styles.knowledgeDetailText}>{detail}</p>
            {excerpt && excerpt !== detail && (
                <>
                    <SectionTitle>{locale.knowledgePanel.excerpt}</SectionTitle>
                    <p className={styles.knowledgeExcerpt}>{excerpt}</p>
                </>
            )}
            {content && (
                <div className={styles.knowledgeContentPreview} data-testid="ua-cards-knowledge-content-preview">
                    <SectionTitle>{locale.knowledgePanel.contentPreview}</SectionTitle>
                    <div className={styles.knowledgeContentPreviewText}>
                        {showFullContent ? content : content.slice(0, CONTENT_PREVIEW_LIMIT)}
                        {!showFullContent && content.length > CONTENT_PREVIEW_LIMIT && (
                            <span className={styles.knowledgeContentEllipsis}>...</span>
                        )}
                    </div>
                    {content.length > CONTENT_PREVIEW_LIMIT && (
                        <button
                            type="button"
                            className={styles.knowledgeContentToggle}
                            onClick={() => setShowFullContent((prev) => !prev)}
                            data-testid="ua-cards-knowledge-content-toggle"
                        >
                            {showFullContent ? locale.knowledgePanel.showLess : locale.knowledgePanel.showMore}
                        </button>
                    )}
                </div>
            )}
            <SectionTitle>{locale.knowledgePanel.relationships}</SectionTitle>
            {hasRelations ? (
                <div className={styles.knowledgeRelationList} data-testid="ua-cards-knowledge-relations">
                    <KnowledgeRelationGroup
                        title={locale.knowledgePanel.outgoingRelations}
                        empty={locale.knowledgePanel.noOutgoingRelations}
                        relations={relations.outgoing}
                        locale={locale}
                        onReveal={onReveal}
                    />
                    <KnowledgeRelationGroup
                        title={locale.knowledgePanel.incomingRelations}
                        empty={locale.knowledgePanel.noIncomingRelations}
                        relations={relations.incoming}
                        locale={locale}
                        onReveal={onReveal}
                    />
                </div>
            ) : (
                <p className={styles.relationshipEmpty} data-testid="ua-cards-knowledge-relations-empty">
                    {locale.knowledgePanel.noRelations}
                </p>
            )}
            {metaRows.length > 0 && (
                <>
                    <SectionTitle>{locale.knowledgePanel.metadata}</SectionTitle>
                    <dl className={styles.knowledgeMetaList}>
                        {metaRows.map(([label, value]) => (
                            <div key={label}>
                                <dt>{label}</dt>
                                <dd title={value}>{value}</dd>
                            </div>
                        ))}
                    </dl>
                </>
            )}
            {node.tags && node.tags.length > 0 && (
                <>
                    <SectionTitle>{locale.knowledgePanel.tags}</SectionTitle>
                    <div className={styles.knowledgeTagList}>
                        {node.tags.slice(0, 12).map((tag) => <span key={tag}>{tag}</span>)}
                    </div>
                </>
            )}
        </div>
    )
}

function KnowledgeRelationGroup({
    title,
    empty,
    relations,
    locale,
    onReveal,
}: {
    title: string
    empty: string
    relations: CardsKnowledgePanelRelation[]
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
                    disabled={!relation.targetNodeId || !onReveal}
                    onClick={() => {
                        if (relation.targetNodeId) onReveal?.(relation.targetNodeId)
                    }}
                    data-testid={`ua-cards-knowledge-relation-${relation.direction}-${relation.targetNodeId ?? relation.targetLabel}`}
                >
                    <span className={styles.knowledgeRelationRowTop}>
                        <span className={styles.knowledgeRelationTarget}>{relation.targetLabel}</span>
                        <span className={styles.knowledgeRelationType}>
                            {relation.targetKind ? kindLabel(relation.targetKind, locale) : locale.knowledgePanel.unresolvedRelation}
                        </span>
                    </span>
                    <span className={styles.knowledgeRelationMeta}>
                        <span>{relation.label === 'wikilink' ? locale.knowledgePanel.wikilink : relation.label === 'backlink' ? locale.knowledgePanel.backlink : relation.label}</span>
                        {relation.targetSubtitle && <span>{cleanCardsKnowledgeDisplayText(relation.targetSubtitle)}</span>}
                    </span>
                    {relation.preview && <span className={styles.knowledgeRelationPreview}>{relation.preview}</span>}
                </button>
            )) : (
                <p className={styles.knowledgeRelationGroupEmpty}>{empty}</p>
            )}
        </section>
    )
}

function knowledgeMetaRows(node: CardsKnowledgeNode, locale: CardsLocale): Array<[string, string]> {
    return [
        [locale.knowledgePanel.assetKind, cleanCardsKnowledgeDisplayText(stringMeta(node, 'assetKind'))],
        [locale.common.path, cleanCardsKnowledgeDisplayPath(stringMeta(node, 'path'))],
        [locale.knowledgePanel.sourceKind, cleanCardsKnowledgeDisplayText(stringMeta(node, 'sourceKind'))],
        [locale.common.language, cleanCardsKnowledgeDisplayText(stringMeta(node, 'locale'))],
        [locale.knowledgePanel.revision, cleanCardsKnowledgeDisplayText(stringMeta(node, 'revisionId'))],
    ].filter((row): row is [string, string] => Boolean(row[1]))
}

function stringMeta(node: CardsKnowledgeNode, key: string): string {
    const value = node.meta?.[key]
    return typeof value === 'string' ? value.trim() : ''
}

function compactCommunity(communityId: string): string {
    return communityId.replace(/^category:/, '').replace(/^type:/, '')
}

function kindLabel(kind: string, locale: CardsLocale): string {
    switch (kind) {
        case 'article':
            return locale.knowledgePanel.article
        case 'source':
            return locale.knowledgePanel.source
        case 'claim':
            return locale.knowledgePanel.claim
        case 'topic':
            return locale.knowledgePanel.topic
        case 'entity':
            return locale.knowledgePanel.entity
        default:
            return kind
    }
}
