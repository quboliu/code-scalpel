import { describe, expect, it } from 'vitest'

import {
    createCardsKnowledgeGraph,
    type CardsKnowledgeNode,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import {
    buildCardsKnowledgeSearchHits,
    buildCardsKnowledgeSearchResults,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeSearch'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('Cards Knowledge search', () => {
    it('finds knowledge nodes by label, path, excerpt and tags', () => {
        const graph = createCardsKnowledgeGraph([
            node('article:context-assembler', 'article', 'ContextAssembler overview', {
                path: '/tmp/job-abc/source/pkg/rag/context.go',
                excerpt: 'Analyze builds a NewContextAssembler dependency trail from /tmp/job-abc/source/pkg/rag/context.go.',
            }, ['rag', 'context']),
            node('source:profile-card', 'source', 'Project Profile Card', {
                path: 'docs/profile.md',
                excerpt: 'Repository overview and cohesion metric.',
            }, ['profile']),
            node('topic:deployment', 'topic', 'Deployment'),
        ], [])

        const labelResults = buildCardsKnowledgeSearchResults(graph, 'ContextAssembler', getCardsLocale('zh'), 'fuzzy')
        expect(labelResults[0]).toMatchObject({
            nodeId: 'article:context-assembler',
            revealNodeId: 'article:context-assembler',
            label: 'ContextAssembler overview',
            scope: 'knowledge',
            source: 'knowledge',
        })
        expect(labelResults[0].selection).toBeUndefined()
        expect(labelResults[0].detail).toContain('pkg/rag/context.go')
        expect(labelResults[0].detail).not.toContain('/tmp/job-abc/source')

        const pathHits = buildCardsKnowledgeSearchHits(graph, 'pkg rag', 'semantic')
        expect(pathHits.has('article:context-assembler')).toBe(true)

        const excerptResults = buildCardsKnowledgeSearchResults(graph, 'cohesion metric', getCardsLocale('zh'), 'semantic')
        expect(excerptResults[0].nodeId).toBe('source:profile-card')
    })

    it('returns empty results for blank queries', () => {
        const graph = createCardsKnowledgeGraph([node('article:a', 'article', 'A')], [])

        expect(buildCardsKnowledgeSearchResults(graph, ' ', getCardsLocale('zh'))).toEqual([])
        expect(buildCardsKnowledgeSearchHits(graph, '')).toEqual(new Set())
    })
})

function node(
    id: string,
    kind: CardsKnowledgeNode['kind'],
    label: string,
    meta: CardsKnowledgeNode['meta'] = {},
    tags: string[] = [],
): CardsKnowledgeNode {
    return {
        id,
        sourceNodeId: id,
        kind,
        label,
        subtitle: kind,
        detail: `${label} detail`,
        communityId: 'community:test',
        color: '#d4a574',
        degree: 0,
        inDegree: 0,
        outDegree: 0,
        radius: 12,
        meta,
        tags,
    }
}
