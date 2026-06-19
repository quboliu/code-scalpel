import { describe, expect, it } from 'vitest'

import { cardsContainerIdsInViewport } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsContainerViewport'
import type { CardsFlowNode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'

describe('cardsContainerIdsInViewport', () => {
    it('returns visible container ids intersecting the viewport', () => {
        const nodes = [
            container('container:a', 0, 0),
            container('container:b', 900, 0),
            packageNode('pkg:outside', 0, 0),
        ]

        expect(cardsContainerIdsInViewport(
            nodes,
            { x: 0, y: 0, zoom: 1 },
            { width: 640, height: 480 },
            0,
        )).toEqual(['container:a'])
    })

    it('uses viewport pan and zoom to test screen intersection', () => {
        const nodes = [
            container('container:a', 900, 0),
            container('container:b', 0, 0),
        ]

        expect(cardsContainerIdsInViewport(
            nodes,
            { x: -850, y: 0, zoom: 1.2 },
            { width: 640, height: 480 },
            0,
        )).toEqual(['container:a'])
    })

    it('ignores hidden containers and invalid bounds', () => {
        const nodes = [
            { ...container('container:hidden', 0, 0), hidden: true },
            container('container:visible', 0, 0),
        ]

        expect(cardsContainerIdsInViewport(nodes, { x: 0, y: 0, zoom: 1 }, { width: 0, height: 480 })).toEqual([])
        expect(cardsContainerIdsInViewport(nodes, { x: 0, y: 0, zoom: 1 }, { width: 640, height: 480 })).toEqual(['container:visible'])
    })
})

function container(id: string, x: number, y: number): CardsFlowNode {
    return {
        id,
        type: 'container-card',
        position: { x, y },
        style: { width: 360, height: 168 },
        data: {
            kind: 'container',
            label: id,
            subtitle: '',
            detail: '',
            accent: '#8fd8c0',
            metric: '',
        },
    }
}

function packageNode(id: string, x: number, y: number): CardsFlowNode {
    return {
        id,
        type: 'package-card',
        position: { x, y },
        style: { width: 300, height: 180 },
        data: {
            kind: 'package',
            label: id,
            subtitle: '',
            detail: '',
            accent: '#d4a574',
            metric: '',
        },
    }
}
