import { describe, expect, it } from 'vitest'

import {
    buildCardsNativeDomainDetail,
    buildCardsNativeDomainOverview,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainGraph'
import { adaptCardsUaDomainGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaDomainAdapter'
import type {
    CardsUaComplexity,
    CardsUaDomainEdgeType,
    CardsUaDomainGraph,
    CardsUaDomainNodeType,
    CardsUaGraphEdge,
    CardsUaGraphNode,
    CardsUaProjectMeta,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes'

describe('UA cards domain native adapter', () => {
    it('converts a legal UA domain graph into renderable Domain cards', () => {
        const result = adaptCardsUaDomainGraph(domainGraphFixture())

        expect(result.diagnostics).toEqual([])
        expect(result.graph.stats).toEqual({ nodes: 5, edges: 4, domains: 2, flows: 2, steps: 1 })
        expect(result.graph.nodes.map((nodeItem) => [nodeItem.id, nodeItem.data.kind, nodeItem.type])).toEqual([
            ['domain:api', 'domain', 'domain-cluster-card'],
            ['domain:runtime', 'domain', 'domain-cluster-card'],
            ['flow:api', 'flow', 'domain-flow-card'],
            ['flow:runtime', 'flow', 'domain-flow-card'],
            ['step:analyzer', 'step', 'domain-step-card'],
        ])
        expect(result.graph.nodeById.get('flow:runtime')?.data.sourceNodeId).toBe('pkg/runtime')
        expect(result.graph.nodeById.get('step:analyzer')?.data.sourceNodeId).toBe('pkg/runtime/analyzer.ts')
        expect(result.graph.edges.map((edgeItem) => [edgeItem.source, edgeItem.target, edgeItem.data?.relType])).toEqual([
            ['domain:api', 'flow:api', 'contains_flow'],
            ['domain:runtime', 'flow:runtime', 'contains_flow'],
            ['flow:runtime', 'step:analyzer', 'flow_step'],
            ['domain:runtime', 'domain:api', 'cross_domain'],
        ])

        const overview = buildCardsNativeDomainOverview(result.graph)
        expect(overview.nodes.map((nodeItem) => nodeItem.id)).toEqual(['domain:api', 'domain:runtime'])
        expect(overview.edges.map((edgeItem) => edgeItem.id)).toEqual(['domain:cross_domain:domain:runtime:domain:api:forward'])

        const detail = buildCardsNativeDomainDetail(result.graph, 'domain:runtime')
        expect(detail.nodes.map((nodeItem) => nodeItem.id)).toEqual(['flow:runtime', 'step:analyzer'])
        expect(detail.edges.map((edgeItem) => edgeItem.data?.relType)).toEqual(['flow_step'])
        expect(result.graph.tour).toEqual([{
            order: 0,
            title: 'Runtime path',
            description: 'Read the runtime domain flow and file step.',
            nodeIds: ['domain:runtime', 'flow:runtime', 'step:analyzer'],
            languageLesson: 'Native domain tour comes from the backend DomainGraph.',
        }])
    })

    it('fails closed for malformed UA domain graph input', () => {
        const graph = {
            ...domainGraphFixture(),
            edges: [{ ...domainGraphFixture().edges[0], type: 'unknown_edge' }],
        }

        const result = adaptCardsUaDomainGraph(graph)

        expect(result.graph.stats).toEqual({ nodes: 0, edges: 0, domains: 0, flows: 0, steps: 0 })
        expect(result.diagnostics).toEqual([{
            code: 'invalid_graph',
            message: 'Input is not a valid UA domain graph.',
        }])
    })

    it('skips dangling edges and dangling tour nodes', () => {
        const graph = domainGraphFixture()
        graph.edges = [
            edge('domain:runtime', 'flow:runtime', 'contains_flow', 1),
            edge('flow:runtime', 'missing:step', 'flow_step', 1),
        ]
        graph.tour = [{
            order: 1,
            title: 'Broken tour',
            description: 'Contains a missing node.',
            nodeIds: ['flow:runtime', 'missing:tour-node'],
        }]

        const result = adaptCardsUaDomainGraph(graph)

        expect(result.graph.stats.edges).toBe(1)
        expect(result.graph.tour).toEqual([{
            order: 0,
            title: 'Broken tour',
            description: 'Contains a missing node.',
            nodeIds: ['flow:runtime'],
        }])
        expect(result.diagnostics).toEqual([
            expect.objectContaining({
                code: 'dangling_edge',
                target: 'missing:step',
                missingEndpoint: 'target',
            }),
            expect.objectContaining({
                code: 'dangling_tour_node',
                tourNodeId: 'missing:tour-node',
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
            node('step:analyzer', 'step', 'analyzer.ts', {
                packageId: 'pkg/runtime',
                fileId: 'pkg/runtime/analyzer.ts',
                symbolCount: 2,
                loc: 120,
            }),
            node('flow:runtime', 'flow', 'Runtime flow', {
                entryPoint: 'runtime',
                entryType: 'manual',
                packageId: 'pkg/runtime',
                fileCount: 1,
                symbolCount: 2,
            }),
            node('flow:api', 'flow', 'API flow', {
                entryPoint: 'api',
                entryType: 'manual',
                packageId: 'pkg/api',
                fileCount: 0,
                symbolCount: 0,
            }),
            node('domain:runtime', 'domain', 'Runtime', {
                entities: ['pkg/runtime'],
            }),
            node('domain:api', 'domain', 'API', {
                entities: ['pkg/api'],
            }),
        ],
        edges: [
            edge('domain:runtime', 'flow:runtime', 'contains_flow', 1),
            edge('flow:runtime', 'step:analyzer', 'flow_step', 0.85),
            edge('domain:api', 'flow:api', 'contains_flow', 1),
            edge('domain:runtime', 'domain:api', 'cross_domain', 0.7),
        ],
        layers: [
            {
                id: 'domain:runtime',
                name: 'Runtime',
                description: '1 flow and 1 step',
                nodeIds: ['domain:runtime', 'flow:runtime', 'step:analyzer'],
            },
            {
                id: 'domain:api',
                name: 'API',
                description: '1 flow',
                nodeIds: ['domain:api', 'flow:api'],
            },
        ],
        tour: [{
            order: 1,
            title: 'Runtime path',
            description: 'Read the runtime domain flow and file step.',
            nodeIds: ['domain:runtime', 'flow:runtime', 'step:analyzer'],
            languageLesson: 'Native domain tour comes from the backend DomainGraph.',
        }],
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
