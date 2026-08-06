import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
    cardsUaCodeSourceDiagnosticsToIssues,
    fetchOptionalCardsUaCodeGraph,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaCodeApi'
import type {
    CardsUaCodeEdgeType,
    CardsUaCodeGraph,
    CardsUaCodeMeta,
    CardsUaCodeNodeType,
    CardsUaGraphEdge,
    CardsUaGraphNode,
    CardsUaProjectMeta,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes'

describe('Cards UA code source API', () => {
    beforeEach(() => {
        window.localStorage.clear()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('loads and adapts a native UA code graph from the first available endpoint', async () => {
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ codeGraph: codeGraphFixture() }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)

        const result = await fetchOptionalCardsUaCodeGraph('project-1')

        expect(result.status).toBe('loaded')
        expect(result.model).not.toBeNull()
        expect(result.model!.stats.packages).toBe(1)
        expect(result.model!.stats.symbols).toBe(2)
        expect(result.endpoint).toContain('/projects/project-1/graph/code')
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(String(fetchMock.mock.calls[0][0])).toContain('/api/cs/projects/project-1/graph/code')
        expect(fetchMock.mock.calls[0][1]).toEqual(expect.objectContaining({ credentials: 'same-origin' }))
        expect(fetchMock.mock.calls[0][1]?.headers).toBeUndefined()
    })

    it('falls through missing endpoints and keeps the page on GeoJSON fallback', async () => {
        const fetchMock = vi.fn<typeof fetch>(async () => new Response('', { status: 404 }))
        vi.stubGlobal('fetch', fetchMock)

        const result = await fetchOptionalCardsUaCodeGraph('project-1')

        expect(result.status).toBe('missing')
        expect(result.model).toBeNull()
        expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual(['not_found', 'not_found'])
        expect(cardsUaCodeSourceDiagnosticsToIssues(result)).toEqual([])
        expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('treats 204 no content as a missing optional source', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))

        const result = await fetchOptionalCardsUaCodeGraph('project-1')

        expect(result.status).toBe('missing')
        expect(result.model).toBeNull()
        expect(cardsUaCodeSourceDiagnosticsToIssues(result)).toEqual([])
    })

    it('treats malformed JSON as an invalid optional source instead of throwing', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response('{not-json', {
            status: 200,
            headers: { 'content-type': 'application/json' },
        })))

        const result = await fetchOptionalCardsUaCodeGraph('project-1')

        expect(result.status).toBe('invalid')
        expect(result.model).toBeNull()
        expect(result.diagnostics).toEqual([
            expect.objectContaining({ code: 'invalid_json' }),
        ])
        expect(cardsUaCodeSourceDiagnosticsToIssues(result)).toEqual([
            expect.objectContaining({ level: 'dropped', category: 'code-source' }),
        ])
    })

    it('treats an out-of-contract payload as invalid without throwing to the page', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ kind: 'workflow' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        })))

        const result = await fetchOptionalCardsUaCodeGraph('project-1')

        expect(result.status).toBe('invalid')
        expect(result.model).toBeNull()
        expect(result.diagnostics).toEqual([
            expect.objectContaining({ code: 'invalid_graph' }),
        ])
    })

    it('surfaces adapter corrections as auto-corrected warning issues while still loading', async () => {
        const graph = codeGraphFixture()
        graph.nodes.push(codeNode('sym:Orphan', 'function', 'Orphan', { role: 'symbol', packageId: 'pkg:core', originalType: 'Function' }))
        vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(graph), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        })))

        const result = await fetchOptionalCardsUaCodeGraph('project-1')

        expect(result.status).toBe('loaded')
        expect(result.model).not.toBeNull()
        expect(result.diagnostics).toEqual([
            expect.objectContaining({ code: 'unanchored_symbol', nodeId: 'sym:Orphan' }),
        ])
        expect(cardsUaCodeSourceDiagnosticsToIssues(result)).toEqual([
            expect.objectContaining({ level: 'auto-corrected', category: 'code-source' }),
        ])
    })
})

function codeGraphFixture(): CardsUaCodeGraph {
    return {
        version: '1.0.0',
        kind: 'code',
        project: projectFixture(),
        nodes: [
            codeNode('pkg:core', 'module', 'core', { role: 'package', packageId: 'pkg:core' }),
            codeNode('file:core/a.go', 'file', 'a.go', { role: 'file', packageId: 'pkg:core' }, 'core/a.go'),
            codeNode('sym:Alpha', 'function', 'Alpha', { role: 'symbol', packageId: 'pkg:core', fileId: 'file:core/a.go', originalType: 'Function', loc: 10, degree: 2 }, 'core/a.go'),
            codeNode('sym:Beta', 'class', 'Beta', { role: 'symbol', packageId: 'pkg:core', fileId: 'file:core/a.go', originalType: 'Class', loc: 20, degree: 1 }, 'core/a.go'),
        ],
        edges: [
            edge('sym:Alpha', 'sym:Beta', 'calls', 0.7),
        ],
        layers: [],
        tour: [],
    }
}

function projectFixture(): CardsUaProjectMeta {
    return {
        name: 'Native Code Fixture',
        languages: ['go'],
        frameworks: [],
        description: 'Native CodeGraph fixture',
        analyzedAt: '2026-06-20T00:00:00.000Z',
        gitCommitHash: 'abc123',
    }
}

function codeNode(
    id: string,
    type: CardsUaCodeNodeType,
    name: string,
    codeMeta: CardsUaCodeMeta,
    filePath?: string,
): CardsUaGraphNode<CardsUaCodeNodeType> {
    return {
        id,
        type,
        name,
        summary: `${name} summary`,
        tags: [],
        complexity: 'moderate',
        filePath,
        codeMeta,
    }
}

function edge(
    source: string,
    target: string,
    type: CardsUaCodeEdgeType,
    weight: number,
): CardsUaGraphEdge<CardsUaCodeEdgeType> {
    return {
        source,
        target,
        type,
        direction: 'forward',
        weight,
    }
}
