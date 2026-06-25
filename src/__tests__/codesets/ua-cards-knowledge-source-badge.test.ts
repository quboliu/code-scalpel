import { describe, expect, it } from 'vitest'

import { createCardsKnowledgeGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import { buildCardsKnowledgeSourceBadge } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeSourceBadge'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('buildCardsKnowledgeSourceBadge', () => {
    const locale = getCardsLocale('zh')
    const graph = createCardsKnowledgeGraph([
        {
            id: 'article:file',
            sourceNodeId: 'article:file',
            kind: 'article',
            label: 'file.go',
            subtitle: 'article',
            detail: 'Source file',
            communityId: 'code',
            color: '#7ba4c9',
            degree: 1,
            inDegree: 0,
            outDegree: 1,
            radius: 18,
        },
        {
            id: 'entity:Analyze',
            sourceNodeId: 'entity:Analyze',
            kind: 'entity',
            label: 'Analyze',
            subtitle: 'entity',
            detail: 'Function',
            communityId: 'code',
            color: '#d4a574',
            degree: 1,
            inDegree: 1,
            outDegree: 0,
            radius: 16,
        },
    ], [{
        id: 'edge:file:analyze',
        source: 'article:file',
        target: 'entity:Analyze',
        type: 'mentions',
        relType: 'CALLS',
        label: 'mentions',
        weight: 1,
        directed: true,
        visual: { stroke: '#d4a574', strokeWidth: 1, opacity: 0.5 },
    }])

    it('labels loaded source as UA native', () => {
        expect(buildCardsKnowledgeSourceBadge('loaded', graph, locale)).toMatchObject({
            tone: 'native',
            title: 'UA native',
            detail: '2 节点 / 1 边',
        })
    })

    it('labels missing source as projected fallback', () => {
        expect(buildCardsKnowledgeSourceBadge('missing', graph, locale)).toMatchObject({
            tone: 'fallback',
            title: 'Projected fallback',
        })
    })

    it('labels invalid and request errors as degraded fallback', () => {
        expect(buildCardsKnowledgeSourceBadge('invalid', graph, locale)).toMatchObject({
            tone: 'warning',
            title: 'Degraded fallback',
        })
        expect(buildCardsKnowledgeSourceBadge('request_error', graph, locale)).toMatchObject({
            tone: 'warning',
            title: 'Degraded fallback',
        })
    })
})
