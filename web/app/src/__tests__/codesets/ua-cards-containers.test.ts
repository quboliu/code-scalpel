import { describe, expect, it } from 'vitest'

import {
    aggregateCardsContainerEdges,
    deriveCardsContainers,
    type CardsContainerEdgeInput,
    type CardsContainerNodeInput,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsContainers'

describe('deriveCardsContainers', () => {
    it('groups nodes by first folder segment after the common directory prefix', () => {
        const nodes = [
            node('a', 'src/auth/login.go'),
            node('b', 'src/auth/oauth.go'),
            node('c', 'src/cart/cart.go'),
            node('d', 'src/cart/checkout.go'),
        ]

        const { containers, ungrouped } = deriveCardsContainers(nodes, [])

        expect(ungrouped).toEqual([])
        expect(containers.map((container) => container.name)).toEqual(['auth', 'cart'])
        expect(containers.find((container) => container.name === 'auth')).toMatchObject({
            strategy: 'folder',
            nodeIds: ['a', 'b'],
        })
    })

    it('strips deep common prefixes before grouping', () => {
        const nodes = [
            node('a', 'monorepo/backend/src/auth/login.go'),
            node('b', 'monorepo/backend/src/cart/cart.go'),
        ]

        const { containers } = deriveCardsContainers(nodes, [])

        expect(containers.map((container) => container.name)).toEqual(['auth', 'cart'])
    })

    it('places pathless nodes into the root bucket', () => {
        const nodes = [
            node('a', 'auth/login.go'),
            node('b', 'auth/oauth.go'),
            node('c'),
            node('d'),
        ]

        const { containers } = deriveCardsContainers(nodes, [])

        expect(containers.find((container) => container.name === '~')?.nodeIds).toEqual(['c', 'd'])
    })

    it('suppresses single-child containers into ungrouped nodes', () => {
        const nodes = [
            node('a', 'auth/login.go'),
            node('b', 'auth/oauth.go'),
            node('c', 'cart/cart.go'),
        ]

        const { containers, ungrouped } = deriveCardsContainers(nodes, [])

        expect(containers.find((container) => container.name === 'cart')).toBeUndefined()
        expect(containers.find((container) => container.name === 'auth')?.nodeIds).toEqual(['a', 'b'])
        expect(ungrouped).toEqual(['c'])
    })

    it('falls back to relation communities when folder grouping is over-concentrated', () => {
        const nodes = Array.from({ length: 10 }, (_, index) => node(`n${index}`, `services/n${index}.go`))
        const edges: CardsContainerEdgeInput[] = [
            edge('n0', 'n1'),
            edge('n1', 'n2'),
            edge('n2', 'n3'),
            edge('n3', 'n4'),
            edge('n5', 'n6'),
            edge('n6', 'n7'),
            edge('n7', 'n8'),
            edge('n8', 'n9'),
        ]

        const { containers } = deriveCardsContainers(nodes, edges)

        expect(containers).toHaveLength(2)
        expect(containers.every((container) => container.strategy === 'community')).toBe(true)
        expect(containers.map((container) => container.nodeIds)).toEqual([
            ['n0', 'n1', 'n2', 'n3', 'n4'],
            ['n5', 'n6', 'n7', 'n8', 'n9'],
        ])
    })
})

describe('aggregateCardsContainerEdges', () => {
    it('splits intra-container edges from directed inter-container buckets', () => {
        const nodeToContainer = new Map([
            ['a', 'container:a'],
            ['b', 'container:a'],
            ['c', 'container:b'],
            ['d', 'container:b'],
        ])
        const edges = [
            edge('a', 'b', 'contains'),
            edge('a', 'c', 'calls'),
            edge('b', 'd', 'reads_from'),
            edge('c', 'a', 'calls'),
            edge('missing', 'a', 'calls'),
        ]

        const result = aggregateCardsContainerEdges(edges, nodeToContainer)

        expect(result.intraContainer).toEqual([edge('a', 'b', 'contains')])
        expect(result.interContainerAggregated).toEqual([
            {
                sourceContainerId: 'container:a',
                targetContainerId: 'container:b',
                count: 2,
                edgeTypes: ['calls', 'reads_from'],
            },
            {
                sourceContainerId: 'container:b',
                targetContainerId: 'container:a',
                count: 1,
                edgeTypes: ['calls'],
            },
        ])
    })
})

function node(id: string, path?: string): CardsContainerNodeInput {
    return { id, path }
}

function edge(source: string, target: string, type = 'calls'): CardsContainerEdgeInput {
    return { source, target, type }
}
