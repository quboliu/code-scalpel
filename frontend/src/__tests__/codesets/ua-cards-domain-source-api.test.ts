import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
    cardsUaDomainSourceDiagnosticsToIssues,
    fetchOptionalCardsUaDomainGraph,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaDomainApi'
import type {
    CardsUaComplexity,
    CardsUaDomainEdgeType,
    CardsUaDomainGraph,
    CardsUaDomainNodeType,
    CardsUaGraphEdge,
    CardsUaGraphNode,
    CardsUaProjectMeta,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes'

describe('Cards UA domain source API', () => {
    beforeEach(() => {
        window.localStorage.clear()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('loads and adapts a native UA domain graph from the first available endpoint', async () => {
        const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ domainGraph: domainGraphFixture() }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)

        const result = await fetchOptionalCardsUaDomainGraph('project-1')

        expect(result.status).toBe('loaded')
        expect(result.graph?.stats).toEqual({ nodes: 2, edges: 1, domains: 1, flows: 1, steps: 0 })
        expect(result.endpoint).toContain('/projects/project-1/graph/domain')
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(String(fetchMock.mock.calls[0][0])).toContain('/projects/project-1/graph/domain')
        expect(String(fetchMock.mock.calls[0][0])).toContain('/api/cs/projects/project-1/graph/domain')
        expect(fetchMock.mock.calls[0][1]).toEqual(expect.objectContaining({ credentials: 'same-origin' }))
        expect(fetchMock.mock.calls[0][1]?.headers).toBeUndefined()
    })

    it('falls through missing or not implemented endpoints and keeps the page on projection fallback', async () => {
        const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('', { status: 404 }))
        vi.stubGlobal('fetch', fetchMock)

        const result = await fetchOptionalCardsUaDomainGraph('project-1')

        expect(result.status).toBe('missing')
        expect(result.graph).toBeNull()
        expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['not_found', 'not_found'])
        expect(cardsUaDomainSourceDiagnosticsToIssues(result)).toEqual([])
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('treats malformed JSON as an invalid optional source instead of throwing', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response('{not-json', {
            status: 200,
            headers: { 'content-type': 'application/json' },
        })))

        const result = await fetchOptionalCardsUaDomainGraph('project-1')

        expect(result.status).toBe('invalid')
        expect(result.graph).toBeNull()
        expect(result.diagnostics).toEqual([
            expect.objectContaining({ code: 'invalid_json' }),
        ])
        expect(cardsUaDomainSourceDiagnosticsToIssues(result)).toEqual([
            expect.objectContaining({
                level: 'dropped',
                category: 'domain-source',
            }),
        ])
    })

    it('surfaces adapter corrections as auto-corrected warning issues', async () => {
        const graph = domainGraphFixture()
        graph.edges = [
            edge('domain:runtime', 'flow:runtime', 'contains_flow', 1),
            edge('flow:runtime', 'missing:step', 'flow_step', 1),
        ]
        vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(graph), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        })))

        const result = await fetchOptionalCardsUaDomainGraph('project-1')

        expect(result.status).toBe('loaded')
        expect(result.graph?.stats.edges).toBe(1)
        expect(result.diagnostics).toEqual([
            expect.objectContaining({
                code: 'dangling_edge',
                target: 'missing:step',
            }),
        ])
        expect(cardsUaDomainSourceDiagnosticsToIssues(result)).toEqual([
            expect.objectContaining({
                level: 'auto-corrected',
                category: 'domain-source',
            }),
        ])
    })
})

function domainGraphFixture(): CardsUaDomainGraph {
    return {
        version: '1.0.0',
        kind: 'domain',
        project: projectFixture(),
        nodes: [
            node('domain:runtime', 'domain', 'Runtime'),
            node('flow:runtime', 'flow', 'Runtime flow', {
                entryPoint: 'runtime',
                entryType: 'manual',
                packageId: 'pkg/runtime',
                fileCount: 1,
                symbolCount: 2,
            }),
        ],
        edges: [
            edge('domain:runtime', 'flow:runtime', 'contains_flow', 1),
        ],
        layers: [{
            id: 'domain:runtime',
            name: 'Runtime',
            description: 'Runtime domain',
            nodeIds: ['domain:runtime', 'flow:runtime'],
        }],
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

function node<TType extends CardsUaDomainNodeType>(
    id: string,
    type: TType,
    name: string,
    domainMeta: Record<string, unknown> = {},
    complexity: CardsUaComplexity = 'moderate',
): CardsUaGraphNode<TType> {
    return {
        id,
        type,
        name,
        summary: `${name} summary`,
        tags: [],
        complexity,
        domainMeta,
    }
}

function edge<TType extends CardsUaDomainEdgeType>(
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
