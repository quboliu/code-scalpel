import type { CardsKnowledgeGraph } from './cardsKnowledgeGraph'
import type { CardsUaKnowledgeSourceStatus } from './cardsUaKnowledgeApi'
import type { CardsLocale } from './locales'

export type CardsKnowledgeSourceBadgeTone = 'native' | 'fallback' | 'warning'

export type CardsKnowledgeSourceBadgeModel = {
    tone: CardsKnowledgeSourceBadgeTone
    eyebrow: string
    title: string
    detail: string
}

export function buildCardsKnowledgeSourceBadge(
    status: CardsUaKnowledgeSourceStatus,
    graph: CardsKnowledgeGraph,
    locale: CardsLocale,
): CardsKnowledgeSourceBadgeModel {
    const detail = locale.knowledgeSource.stats
        .replace('{nodes}', String(graph.stats.nodes))
        .replace('{edges}', String(graph.stats.edges))

    if (status === 'loaded') {
        return {
            tone: 'native',
            eyebrow: locale.knowledgeSource.eyebrow,
            title: locale.knowledgeSource.nativeTitle,
            detail,
        }
    }

    if (status === 'invalid' || status === 'request_error') {
        return {
            tone: 'warning',
            eyebrow: locale.knowledgeSource.eyebrow,
            title: locale.knowledgeSource.degradedTitle,
            detail,
        }
    }

    return {
        tone: 'fallback',
        eyebrow: locale.knowledgeSource.eyebrow,
        title: locale.knowledgeSource.projectedTitle,
        detail,
    }
}
