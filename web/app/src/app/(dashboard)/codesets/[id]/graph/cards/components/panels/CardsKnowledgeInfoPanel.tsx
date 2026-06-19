import styles from '../../cards.module.css'
import { cleanCardsKnowledgeDisplayPath, cleanCardsKnowledgeDisplayText } from '../../lib/cardsKnowledgeDisplay'
import type { CardsKnowledgeNode } from '../../lib/cardsKnowledgeGraph'
import type { CardsLocale } from '../../lib/locales'
import { MetricGrid, PanelTitle, SectionTitle } from './CardsPanelPrimitives'

export function CardsKnowledgeInfoPanel({ node, locale }: {
    node: CardsKnowledgeNode
    locale: CardsLocale
}) {
    const metaRows = knowledgeMetaRows(node, locale)
    const detail = cleanCardsKnowledgeDisplayText(node.detail || node.subtitle)
    const excerpt = cleanCardsKnowledgeDisplayText(stringMeta(node, 'excerpt'))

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
            <SectionTitle>{locale.knowledgePanel.summary}</SectionTitle>
            <p className={styles.knowledgeDetailText}>{detail}</p>
            {excerpt && excerpt !== detail && (
                <>
                    <SectionTitle>{locale.knowledgePanel.excerpt}</SectionTitle>
                    <p className={styles.knowledgeExcerpt}>{excerpt}</p>
                </>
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

function knowledgeMetaRows(node: CardsKnowledgeNode, locale: CardsLocale): Array<[string, string]> {
    return [
        [locale.knowledgePanel.assetKind, cleanCardsKnowledgeDisplayText(stringMeta(node, 'assetKind'))],
        [locale.common.path, cleanCardsKnowledgeDisplayPath(stringMeta(node, 'path'))],
        [locale.knowledgePanel.category, cleanCardsKnowledgeDisplayText(stringMeta(node, 'category'))],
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
