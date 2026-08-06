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
        const nodes = [
            ...['auth:0', 'auth:1', 'auth:2', 'auth:3'].map((id) => node(id, `services/${id}.go`)),
            ...['cart:0', 'cart:1', 'cart:2', 'cart:3'].map((id) => node(id, `services/${id}.go`)),
        ]
        const edges: CardsContainerEdgeInput[] = [
            ...completeGraph(['auth:0', 'auth:1', 'auth:2', 'auth:3']),
            ...completeGraph(['cart:0', 'cart:1', 'cart:2', 'cart:3']),
        ]

        const { containers } = deriveCardsContainers(nodes, edges)

        expect(containers).toHaveLength(2)
        expect(containers.every((container) => container.strategy === 'community')).toBe(true)
        expect(containers.map((container) => container.nodeIds)).toEqual([
            ['auth:0', 'auth:1', 'auth:2', 'auth:3'],
            ['cart:0', 'cart:1', 'cart:2', 'cart:3'],
        ])
    })

    it('keeps weakly bridged dense clusters in separate community containers', () => {
        const auth = ['auth:0', 'auth:1', 'auth:2', 'auth:3', 'auth:4']
        const billing = ['billing:0', 'billing:1', 'billing:2', 'billing:3', 'billing:4']
        const nodes = [...auth, ...billing].map((id) => node(id, `services/${id}.go`))
        const edges: CardsContainerEdgeInput[] = [
            ...completeGraph(auth),
            ...completeGraph(billing),
            edge('auth:4', 'billing:0'),
        ]

        const { containers } = deriveCardsContainers(nodes, edges)

        expect(containers).toHaveLength(2)
        expect(containers.map((container) => container.nodeIds)).toEqual([
            auth,
            billing,
        ])
    })

    it('keeps isolated nodes in stable ungrouped fallback buckets', () => {
        const nodes = [
            node('auth:0', 'services/auth0.go'),
            node('auth:1', 'services/auth1.go'),
            node('cart:0', 'services/cart0.go'),
            node('cart:1', 'services/cart1.go'),
            node('orphan:a', 'services/orphan-a.go'),
            node('orphan:b', 'services/orphan-b.go'),
        ]
        const edges: CardsContainerEdgeInput[] = [
            edge('auth:0', 'auth:1'),
            edge('cart:0', 'cart:1'),
        ]

        const { containers, ungrouped } = deriveCardsContainers(nodes, edges)

        expect(containers.map((container) => container.nodeIds)).toEqual([
            ['auth:0', 'auth:1'],
            ['cart:0', 'cart:1'],
        ])
        expect(ungrouped).toEqual(['orphan:a', 'orphan:b'])
    })

    it('returns deterministic community ids, ordering, and members for shuffled inputs', () => {
        const nodes = [
            node('cart:2', 'services/cart2.go'),
            node('auth:1', 'services/auth1.go'),
            node('cart:0', 'services/cart0.go'),
            node('auth:0', 'services/auth0.go'),
            node('cart:1', 'services/cart1.go'),
            node('auth:2', 'services/auth2.go'),
            node('orphan:z', 'services/orphan-z.go'),
        ]
        const edges: CardsContainerEdgeInput[] = [
            edge('cart:0', 'cart:1'),
            edge('auth:2', 'auth:0'),
            edge('cart:2', 'cart:0'),
            edge('auth:1', 'auth:2'),
            edge('cart:1', 'cart:2'),
            edge('auth:0', 'auth:1'),
        ]

        const first = deriveCardsContainers(nodes, edges)
        const second = deriveCardsContainers([...nodes].reverse(), [...edges].reverse())

        expect(second).toEqual(first)
        expect(first.containers.map((container) => ({
            id: container.id,
            name: container.name,
            nodeIds: container.nodeIds,
        }))).toEqual([
            {
                id: 'container:community:1',
                name: 'Cluster A',
                nodeIds: ['auth:0', 'auth:1', 'auth:2'],
            },
            {
                id: 'container:community:2',
                name: 'Cluster B',
                nodeIds: ['cart:0', 'cart:1', 'cart:2'],
            },
        ])
        expect(first.ungrouped).toEqual(['orphan:z'])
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

function completeGraph(nodeIds: string[]): CardsContainerEdgeInput[] {
    const edges: CardsContainerEdgeInput[] = []
    for (let sourceIndex = 0; sourceIndex < nodeIds.length; sourceIndex += 1) {
        for (let targetIndex = sourceIndex + 1; targetIndex < nodeIds.length; targetIndex += 1) {
            edges.push(edge(nodeIds[sourceIndex], nodeIds[targetIndex]))
        }
    }
    return edges
}
