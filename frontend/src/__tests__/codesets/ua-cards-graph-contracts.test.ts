import { describe, expect, it } from 'vitest'

import {
    isCardsUaDomainGraph,
    isCardsUaGraph,
    isCardsUaKnowledgeGraph,
    normalizeCardsUaGraph,
    parseCardsUaGraph,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphGuards'
import {
    CARDS_UA_DOMAIN_EDGE_TYPES,
    CARDS_UA_DOMAIN_NODE_TYPES,
    CARDS_UA_GRAPH_KINDS,
    CARDS_UA_KNOWLEDGE_EDGE_TYPES,
    CARDS_UA_KNOWLEDGE_NODE_TYPES,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes'
import type {
    CardsUaCodeGraph,
    CardsUaDomainGraph,
    CardsUaEdgeType,
    CardsUaGraphEdge,
    CardsUaGraphKind,
    CardsUaGraphNode,
    CardsUaKnowledgeGraph,
    CardsUaNodeType,
    CardsUaProjectMeta,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes'

type BaseGraphFixture<TKind extends CardsUaGraphKind> = {
    version: string
    kind: TKind
    project: CardsUaProjectMeta
    layers: []
    tour: []
}

describe('UA cards graph contracts', () => {
    it('exposes the minimum graph kind and domain/knowledge vocabularies', () => {
        expect(CARDS_UA_GRAPH_KINDS).toEqual(['code', 'codebase', 'domain', 'knowledge'])
        expect(CARDS_UA_DOMAIN_NODE_TYPES).toEqual(['domain', 'flow', 'step'])
        expect(CARDS_UA_DOMAIN_EDGE_TYPES).toEqual(['contains_flow', 'flow_step', 'cross_domain'])
        expect(CARDS_UA_KNOWLEDGE_NODE_TYPES).toEqual(['article', 'entity', 'topic', 'claim', 'source'])
        expect(CARDS_UA_KNOWLEDGE_EDGE_TYPES).toEqual([
            'cites',
            'contradicts',
            'builds_on',
            'exemplifies',
            'categorized_under',
            'authored_by',
            'related',
            'mentions',
            'links_to',
        ])
    })

    it('accepts a UA domain graph with domain/flow/step nodes and domain metadata', () => {
        const graph = domainGraphFixture()

        expect(isCardsUaGraph(graph)).toBe(true)
        expect(isCardsUaDomainGraph(graph)).toBe(true)
        expect(isCardsUaKnowledgeGraph(graph)).toBe(false)
        expect(parseCardsUaGraph(graph)).toBe(graph)
    })

    it('accepts a UA knowledge graph with article/entity/topic/claim/source nodes and knowledge metadata', () => {
        const graph = knowledgeGraphFixture()

        expect(isCardsUaGraph(graph)).toBe(true)
        expect(isCardsUaKnowledgeGraph(graph)).toBe(true)
        expect(isCardsUaDomainGraph(graph)).toBe(false)
        expect(parseCardsUaGraph(graph)).toBe(graph)
    })

    it('accepts code graph kind without widening domain or knowledge contracts', () => {
        const graph: CardsUaCodeGraph = {
            ...baseGraph('code'),
            nodes: [
                node('file:src/index.ts', 'file', 'src/index.ts'),
                node('function:src/index.ts:main', 'function', 'main'),
            ],
            edges: [edge('file:src/index.ts', 'function:src/index.ts:main', 'contains')],
        }

        expect(isCardsUaGraph(graph)).toBe(true)
        expect(isCardsUaDomainGraph(graph)).toBe(false)
        expect(isCardsUaKnowledgeGraph(graph)).toBe(false)
    })

    it('fails closed for unknown graph kind, node type, and edge type without throwing', () => {
        const unknownKind = { ...domainGraphFixture(), kind: 'workflow' }
        const unknownNodeType = {
            ...domainGraphFixture(),
            nodes: [{ ...domainGraphFixture().nodes[0], type: 'process' }],
        }
        const unknownEdgeType = {
            ...knowledgeGraphFixture(),
            edges: [{ ...knowledgeGraphFixture().edges[0], type: 'endorses' }],
        }

        expect(() => isCardsUaGraph(null)).not.toThrow()
        expect(() => isCardsUaGraph(['not', 'a', 'graph'])).not.toThrow()
        expect(isCardsUaGraph(null)).toBe(false)
        expect(isCardsUaGraph(unknownKind)).toBe(false)
        expect(isCardsUaGraph(unknownNodeType)).toBe(false)
        expect(isCardsUaGraph(unknownEdgeType)).toBe(false)
        expect(parseCardsUaGraph(unknownEdgeType)).toBeNull()
    })

    it('normalizes enum casing on a copy before parsing', () => {
        const graph = {
            ...domainGraphFixture(),
            kind: ' Domain ',
            nodes: domainGraphFixture().nodes.map((nodeItem) => ({
                ...nodeItem,
                type: ` ${nodeItem.type.toUpperCase()} `,
                complexity: ' Moderate ',
                domainMeta: {
                    ...nodeItem.domainMeta,
                    entryType: nodeItem.domainMeta?.entryType ? ` ${nodeItem.domainMeta.entryType.toUpperCase()} ` : undefined,
                },
            })),
            edges: domainGraphFixture().edges.map((edgeItem) => ({
                ...edgeItem,
                type: ` ${edgeItem.type.toUpperCase()} `,
                direction: ' Forward ',
            })),
        }

        const normalized = normalizeCardsUaGraph(graph)

        expect(normalized).not.toBeNull()
        expect(normalized?.kind).toBe('domain')
        expect(normalized?.nodes.map((nodeItem) => nodeItem.type)).toEqual(['domain', 'flow', 'step', 'domain'])
        expect(normalized?.nodes[1].domainMeta?.entryType).toBe('http')
        expect(normalized?.edges.map((edgeItem) => edgeItem.type)).toEqual([
            'contains_flow',
            'flow_step',
            'cross_domain',
        ])
        expect(graph.kind).toBe(' Domain ')
    })

    it('returns null from normalize helper for malformed optional metadata', () => {
        const graph = domainGraphFixture()
        graph.nodes[1].domainMeta = { entryType: 'grpc' } as Record<string, unknown>

        expect(normalizeCardsUaGraph(graph)).toBeNull()
    })
})

function domainGraphFixture(): CardsUaDomainGraph {
    return {
        ...baseGraph('domain'),
        nodes: [
            node('domain:orders', 'domain', 'Orders', {
                domainMeta: {
                    entities: ['Order'],
                    businessRules: ['Paid orders can be fulfilled'],
                    crossDomainInteractions: ['Inventory reserves stock'],
                },
            }),
            node('flow:create-order', 'flow', 'Create order', {
                domainMeta: {
                    entryPoint: 'POST /api/orders',
                    entryType: 'http',
                },
            }),
            node('step:create-order:validate', 'step', 'Validate order'),
            node('domain:inventory', 'domain', 'Inventory'),
        ],
        edges: [
            edge('domain:orders', 'flow:create-order', 'contains_flow', 1),
            edge('flow:create-order', 'step:create-order:validate', 'flow_step', 0.2),
            edge('domain:orders', 'domain:inventory', 'cross_domain', 0.6),
        ],
    }
}

function knowledgeGraphFixture(): CardsUaKnowledgeGraph {
    return {
        ...baseGraph('knowledge'),
        nodes: [
            node('article:concepts/graph-contracts', 'article', 'Graph contracts', {
                knowledgeMeta: {
                    wikilinks: ['Topic Maps'],
                    backlinks: [],
                    category: 'Architecture',
                    content: 'Contracts keep graph ingestion explicit.',
                },
            }),
            node('entity:understand-anything', 'entity', 'Understand Anything'),
            node('topic:architecture', 'topic', 'Architecture'),
            node('claim:graph-contracts:fail-closed', 'claim', 'Fail closed at the boundary'),
            node('source:raw/ua-types', 'source', 'UA types source'),
        ],
        edges: [
            edge('article:concepts/graph-contracts', 'source:raw/ua-types', 'cites', 0.8),
            edge('claim:graph-contracts:fail-closed', 'article:concepts/graph-contracts', 'builds_on', 0.7),
            edge('article:concepts/graph-contracts', 'topic:architecture', 'categorized_under', 1),
            edge('article:concepts/graph-contracts', 'entity:understand-anything', 'authored_by', 0.6),
            edge('entity:understand-anything', 'article:concepts/graph-contracts', 'exemplifies', 0.7),
            edge('claim:graph-contracts:fail-closed', 'entity:understand-anything', 'contradicts', 0.4),
            edge('article:concepts/graph-contracts', 'entity:understand-anything', 'related', 0.5),
            edge('article:concepts/graph-contracts', 'claim:graph-contracts:fail-closed', 'mentions', 0.5),
            edge('source:raw/ua-types', 'article:concepts/graph-contracts', 'links_to', 0.5),
        ],
    }
}

function baseGraph<TKind extends CardsUaGraphKind>(kind: TKind): BaseGraphFixture<TKind> {
    return {
        version: '1.0.0',
        kind,
        project: {
            name: 'fixture-project',
            languages: ['typescript'],
            frameworks: ['next'],
            description: 'Fixture graph',
            analyzedAt: '2026-06-19T00:00:00.000Z',
            gitCommitHash: 'abc123',
        },
        layers: [],
        tour: [],
    }
}

function node<TType extends CardsUaNodeType>(
    id: string,
    type: TType,
    name: string,
    extras: Partial<CardsUaGraphNode<TType>> = {},
): CardsUaGraphNode<TType> {
    return {
        id,
        type,
        name,
        summary: `${name} summary`,
        tags: [],
        complexity: 'moderate',
        ...extras,
    }
}

function edge<TType extends CardsUaEdgeType>(
    source: string,
    target: string,
    type: TType,
    weight = 0.5,
): CardsUaGraphEdge<TType> {
    return {
        source,
        target,
        type,
        direction: 'forward',
        weight,
    }
}
