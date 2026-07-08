import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
    cardsUaKnowledgeSourceDiagnosticsToIssues,
    fetchOptionalCardsUaKnowledgeGraph,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaKnowledgeApi'
import type {
    CardsUaComplexity,
    CardsUaGraphEdge,
    CardsUaGraphNode,
    CardsUaKnowledgeEdgeType,
    CardsUaKnowledgeGraph,
    CardsUaKnowledgeMeta,
    CardsUaKnowledgeNodeType,
    CardsUaProjectMeta,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes'

describe('Cards UA knowledge source API', () => {
    beforeEach(() => {
        window.localStorage.clear()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('loads and adapts a native UA knowledge graph from the first available endpoint', async () => {
        const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ graph: knowledgeGraphFixture() }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)

        const result = await fetchOptionalCardsUaKnowledgeGraph('project-1')

        expect(result.status).toBe('loaded')
        expect(result.graph?.stats).toEqual({ nodes: 2, edges: 1, communities: 2 })
        expect(result.endpoint).toContain('/projects/project-1/graph/knowledge')
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(String(fetchMock.mock.calls[0][0])).toContain('/projects/project-1/graph/knowledge')
        expect(String(fetchMock.mock.calls[0][0])).toContain('/api/cs/projects/project-1/graph/knowledge')
        expect(fetchMock.mock.calls[0][1]).toEqual(expect.objectContaining({ credentials: 'same-origin' }))
        expect(fetchMock.mock.calls[0][1]?.headers).toBeUndefined()
    })

    it('falls through missing or not implemented endpoints and keeps the page on projection fallback', async () => {
        const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('', { status: 404 }))
        vi.stubGlobal('fetch', fetchMock)

        const result = await fetchOptionalCardsUaKnowledgeGraph('project-1')

        expect(result.status).toBe('missing')
        expect(result.graph).toBeNull()
        expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['not_found', 'not_found'])
        expect(cardsUaKnowledgeSourceDiagnosticsToIssues(result)).toEqual([])
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('treats malformed JSON as an invalid optional source instead of throwing', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response('{not-json', {
            status: 200,
            headers: { 'content-type': 'application/json' },
        })))

        const result = await fetchOptionalCardsUaKnowledgeGraph('project-1')

        expect(result.status).toBe('invalid')
        expect(result.graph).toBeNull()
        expect(result.diagnostics).toEqual([
            expect.objectContaining({ code: 'invalid_json' }),
        ])
        expect(cardsUaKnowledgeSourceDiagnosticsToIssues(result)).toEqual([
            expect.objectContaining({
                level: 'dropped',
                category: 'knowledge-source',
            }),
        ])
    })

    it('treats invalid UA schema as optional-source diagnostics', async () => {
        const malformedGraph = {
            ...knowledgeGraphFixture(),
            edges: [{ ...knowledgeGraphFixture().edges[0], type: 'endorses' }],
        }
        vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(malformedGraph), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        })))

        const result = await fetchOptionalCardsUaKnowledgeGraph('project-1')

        expect(result.status).toBe('invalid')
        expect(result.graph).toBeNull()
        expect(result.diagnostics).toEqual([
            expect.objectContaining({ code: 'invalid_graph' }),
        ])
    })

    it('surfaces adapter corrections as auto-corrected warning issues', async () => {
        const graph = knowledgeGraphFixture()
        graph.edges = [
            edge('article:ua-cards', 'topic:knowledge', 'categorized_under', 1),
            edge('article:ua-cards', 'missing:node', 'mentions', 1),
        ]
        vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(graph), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        })))

        const result = await fetchOptionalCardsUaKnowledgeGraph('project-1')

        expect(result.status).toBe('loaded')
        expect(result.graph?.stats.edges).toBe(1)
        expect(result.diagnostics).toEqual([
            expect.objectContaining({
                code: 'dangling_edge',
                target: 'missing:node',
            }),
        ])
        expect(cardsUaKnowledgeSourceDiagnosticsToIssues(result)).toEqual([
            expect.objectContaining({
                level: 'auto-corrected',
                category: 'knowledge-source',
            }),
        ])
    })

    it('keeps non-2xx request failures as optional source failures', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response(
            JSON.stringify({ error: 'backend unavailable' }),
            { status: 503, headers: { 'content-type': 'application/json' } },
        )))

        const result = await fetchOptionalCardsUaKnowledgeGraph('project-1')

        expect(result.status).toBe('request_error')
        expect(result.graph).toBeNull()
        expect(result.diagnostics).toEqual([
            expect.objectContaining({
                code: 'request_error',
                status: 503,
                message: 'UA knowledge graph request failed: 503 backend unavailable',
            }),
        ])
    })
})

function knowledgeGraphFixture(): CardsUaKnowledgeGraph {
    return {
        version: '1.0.0',
        kind: 'knowledge',
        project: projectFixture(),
        nodes: [
            node('article:ua-cards', 'article', 'UA Cards', {
                category: 'Cards',
                content: 'Cards consumes native UA knowledge graph data.',
            }),
            node('topic:knowledge', 'topic', 'Knowledge Graph'),
        ],
        edges: [
            edge('article:ua-cards', 'topic:knowledge', 'categorized_under', 1),
        ],
        layers: [],
        tour: [],
    }
}

function projectFixture(): CardsUaProjectMeta {
    return {
        name: 'fixture-project',
        languages: ['typescript'],
        frameworks: ['next'],
        description: 'Fixture graph',
        analyzedAt: '2026-06-19T00:00:00.000Z',
        gitCommitHash: 'abc123',
    }
}

function node<TType extends CardsUaKnowledgeNodeType>(
    id: string,
    type: TType,
    name: string,
    knowledgeMeta: CardsUaKnowledgeMeta = {},
    complexity: CardsUaComplexity = 'moderate',
): CardsUaGraphNode<TType> {
    return {
        id,
        type,
        name,
        summary: `${name} summary`,
        tags: [],
        complexity,
        knowledgeMeta,
    }
}

function edge<TType extends CardsUaKnowledgeEdgeType>(
    source: string,
    target: string,
    type: TType,
    weight: number,
): CardsUaGraphEdge<TType> {
    return {
        source,
        target,
        type,
        direction: 'forward',
        weight,
    }
}
