import { describe, expect, it } from 'vitest'

import { applyCardsKnowledgeSelection } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import { adaptCardsUaKnowledgeGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaKnowledgeAdapter'
import type {
    CardsUaComplexity,
    CardsUaKnowledgeEdgeType,
    CardsUaGraphEdge,
    CardsUaGraphNode,
    CardsUaKnowledgeGraph,
    CardsUaKnowledgeMeta,
    CardsUaKnowledgeNodeType,
    CardsUaProjectMeta,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes'

describe('UA cards knowledge native adapter', () => {
    it('converts a legal UA knowledge graph into a renderable CardsKnowledgeGraph', () => {
        const result = adaptCardsUaKnowledgeGraph(knowledgeGraphFixture())

        expect(result.diagnostics).toEqual([])
        expect(result.graph.stats.nodes).toBe(5)
        expect(result.graph.stats.edges).toBe(8)
        expect(result.graph.nodes.map((nodeItem) => [nodeItem.id, nodeItem.kind, nodeItem.color])).toEqual([
            ['article:graph-contracts', 'article', '#7ba4c9'],
            ['entity:ua', 'entity', '#d4a574'],
            ['topic:architecture', 'topic', '#5a9e6f'],
            ['claim:fail-closed', 'claim', '#ef7373'],
            ['source:ua-types', 'source', '#94a3b8'],
        ])
        expect(result.graph.edges.map((edgeItem) => edgeItem.type)).toEqual([
            'cites',
            'contradicts',
            'builds_on',
            'exemplifies',
            'categorized_under',
            'authored_by',
            'mentions',
            'links_to',
        ])

        const article = result.graph.nodeById.get('article:graph-contracts')
        expect(article).toMatchObject({
            label: 'Graph contracts',
            subtitle: 'article / Architecture',
            detail: 'Contracts keep graph ingestion explicit.',
            communityId: 'category:architecture',
            degree: 7,
            inDegree: 3,
            outDegree: 4,
            radius: 29,
            meta: expect.objectContaining({
                assetKind: 'space_document',
                path: 'artifacts/current/readme/project-readme.md',
                excerpt: 'A longer document excerpt for the detail panel.',
            }),
            tags: ['space', 'readme'],
        })
        expect(result.graph.edges.every((edgeItem) => (
            result.graph.nodeById.has(edgeItem.source) && result.graph.nodeById.has(edgeItem.target)
        ))).toBe(true)
        expect(result.graph.edges.find((edgeItem) => edgeItem.type === 'contradicts')?.visual.stroke).toBe('#ef7373')
        expect(result.graph.tour).toEqual([{
            order: 1,
            title: 'Read graph contracts',
            description: 'Start from the graph contract article and connected UA entity.',
            nodeIds: ['article:graph-contracts', 'entity:ua'],
            languageLesson: 'Knowledge tour is supplied by the native UA graph.',
        }])
    })

    it('fails closed for malformed UA knowledge graph input', () => {
        const graph = {
            ...knowledgeGraphFixture(),
            edges: [{ ...knowledgeGraphFixture().edges[0], type: 'endorses' }],
        }

        const result = adaptCardsUaKnowledgeGraph(graph)

        expect(result.graph.stats).toEqual({ nodes: 0, edges: 0, communities: 0 })
        expect(result.diagnostics).toEqual([{
            code: 'invalid_graph',
            message: 'Input is not a valid UA knowledge graph.',
        }])
    })

    it('skips dangling edges and reports stable diagnostics instead of creating renderable dangling edges', () => {
        const graph = knowledgeGraphFixture()
        graph.edges = [
            edge('article:graph-contracts', 'source:ua-types', 'cites', 1),
            edge('article:graph-contracts', 'missing:source', 'cites', 1),
            edge('missing:source', 'missing:target', 'links_to', 1),
        ]

        const result = adaptCardsUaKnowledgeGraph(graph)

        expect(result.graph.stats.edges).toBe(1)
        expect(result.graph.edges.map((edgeItem) => [edgeItem.source, edgeItem.target])).toEqual([
            ['article:graph-contracts', 'source:ua-types'],
        ])
        expect(result.diagnostics).toEqual([
            expect.objectContaining({
                code: 'dangling_edge',
                edgeType: 'cites',
                source: 'article:graph-contracts',
                target: 'missing:source',
                missingEndpoint: 'target',
            }),
            expect.objectContaining({
                code: 'dangling_edge',
                edgeType: 'links_to',
                source: 'missing:source',
                target: 'missing:target',
                missingEndpoint: 'both',
            }),
        ])
        expect(result.graph.edges.every((edgeItem) => (
            result.graph.nodeById.has(edgeItem.source) && result.graph.nodeById.has(edgeItem.target)
        ))).toBe(true)
    })

    it('keeps node and edge ordering stable regardless of input order', () => {
        const graph = knowledgeGraphFixture()
        const reversedGraph: CardsUaKnowledgeGraph = {
            ...graph,
            nodes: graph.nodes.slice().reverse(),
            edges: graph.edges.slice().reverse(),
        }

        const first = adaptCardsUaKnowledgeGraph(graph).graph
        const second = adaptCardsUaKnowledgeGraph(reversedGraph).graph

        expect(second.nodes.map(nodeSnapshot)).toEqual(first.nodes.map(nodeSnapshot))
        expect(second.edges.map(edgeSnapshot)).toEqual(first.edges.map(edgeSnapshot))
        expect(second.tour).toEqual(first.tour)
    })

    it('filters dangling tour node ids and reports stable diagnostics', () => {
        const graph = knowledgeGraphFixture()
        graph.tour = [{
            order: 1,
            title: 'Broken tour step',
            description: 'Contains one valid and one missing node.',
            nodeIds: ['article:graph-contracts', 'missing:tour-node'],
        }]

        const result = adaptCardsUaKnowledgeGraph(graph)

        expect(result.graph.tour).toEqual([{
            order: 1,
            title: 'Broken tour step',
            description: 'Contains one valid and one missing node.',
            nodeIds: ['article:graph-contracts'],
        }])
        expect(result.diagnostics).toEqual([
            expect.objectContaining({
                code: 'dangling_tour_node',
                tourNodeId: 'missing:tour-node',
                tourStepTitle: 'Broken tour step',
            }),
        ])
    })

    it('reuses applyCardsKnowledgeSelection for adapter output', () => {
        const graph = adaptCardsUaKnowledgeGraph(knowledgeGraphFixture()).graph
        const selected = applyCardsKnowledgeSelection(graph, 'article:graph-contracts')

        expect(selected.selection.neighborIds).toEqual(new Set([
            'article:graph-contracts',
            'source:ua-types',
            'claim:fail-closed',
            'entity:ua',
            'topic:architecture',
        ]))
        expect(selected.nodes.find((nodeItem) => nodeItem.id === 'article:graph-contracts')?.isSelected).toBe(true)
        expect(selected.nodes.find((nodeItem) => nodeItem.id === 'claim:fail-closed')?.isNeighbor).toBe(true)
        expect(selected.edges.find((edgeItem) => edgeItem.type === 'cites')?.isHighlighted).toBe(true)
        expect(selected.edges.find((edgeItem) => edgeItem.type === 'contradicts')?.isDimmed).toBe(true)
    })
})

function nodeSnapshot(nodeItem: { id: string; kind: string; color: string; degree: number; radius: number }) {
    return [nodeItem.id, nodeItem.kind, nodeItem.color, nodeItem.degree, nodeItem.radius]
}

function edgeSnapshot(edgeItem: { id: string; source: string; target: string; type: string; relType: string; weight: number }) {
    return [edgeItem.id, edgeItem.source, edgeItem.target, edgeItem.type, edgeItem.relType, edgeItem.weight]
}

function knowledgeGraphFixture(): CardsUaKnowledgeGraph {
    return {
        version: '1.0.0',
        kind: 'knowledge',
        project: projectFixture(),
        nodes: [
            node('source:ua-types', 'source', 'UA types source'),
            node('claim:fail-closed', 'claim', 'Fail closed at the boundary'),
            node('topic:architecture', 'topic', 'Architecture'),
            node('entity:ua', 'entity', 'Understand Anything'),
            node('article:graph-contracts', 'article', 'Graph contracts', {
                category: 'Architecture',
                content: 'Contracts keep graph ingestion explicit.',
                assetKind: 'space_document',
                path: 'artifacts/current/readme/project-readme.md',
                excerpt: 'A longer document excerpt for the detail panel.',
            }),
        ],
        edges: [
            edge('source:ua-types', 'article:graph-contracts', 'links_to', 1),
            edge('article:graph-contracts', 'claim:fail-closed', 'mentions', 1),
            edge('article:graph-contracts', 'entity:ua', 'authored_by', 1),
            edge('article:graph-contracts', 'topic:architecture', 'categorized_under', 1),
            edge('entity:ua', 'article:graph-contracts', 'exemplifies', 1),
            edge('claim:fail-closed', 'article:graph-contracts', 'builds_on', 1),
            edge('claim:fail-closed', 'entity:ua', 'contradicts', 1),
            edge('article:graph-contracts', 'source:ua-types', 'cites', 1),
        ],
        layers: [],
        tour: [{
            order: 1,
            title: 'Read graph contracts',
            description: 'Start from the graph contract article and connected UA entity.',
            nodeIds: ['article:graph-contracts', 'entity:ua'],
            languageLesson: 'Knowledge tour is supplied by the native UA graph.',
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
        tags: id === 'article:graph-contracts' ? ['space', 'readme'] : [],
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
