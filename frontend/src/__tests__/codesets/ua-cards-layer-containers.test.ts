import { describe, expect, it, vi } from 'vitest'

import { buildCardsLayerContainerSlice } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsLayerContainers'
import type { CardsFlowEdge, CardsFlowNode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'

describe('buildCardsLayerContainerSlice', () => {
    it('collapses package children into containers and keeps portals top-level', () => {
        const nodes = [
            pkg('pkg:auth/login', 'src/auth/login.go', 0, 0),
            pkg('pkg:auth/oauth', 'src/auth/oauth.go', 360, 0),
            pkg('pkg:cart/cart', 'src/cart/cart.go', 0, 260),
            pkg('pkg:cart/checkout', 'src/cart/checkout.go', 360, 260),
            portal('portal:layer:Web', 'Web', 740, 120),
        ]
        const edges = [
            rel('e1', 'pkg:auth/login', 'pkg:auth/oauth', 'CALLS'),
            rel('e2', 'pkg:auth/login', 'portal:layer:Web', 'CALLS'),
            rel('e3', 'pkg:cart/cart', 'portal:layer:Web', 'READS_FROM'),
        ]

        const result = buildCardsLayerContainerSlice(nodes, edges, { enabled: true, activeLayerId: 'layer:backend' })

        expect(result.nodes.map((node) => node.id).sort()).toEqual([
            'container:folder:auth',
            'container:folder:cart',
            'portal:layer:Web',
        ])
        expect(result.nodes.find((node) => node.id === 'portal:layer:Web')?.data.kind).toBe('portal')
        expect(result.nodes.find((node) => node.id === 'container:folder:auth')?.data.childNodeIds).toEqual([
            'pkg:auth/login',
            'pkg:auth/oauth',
        ])
        expect(allEdgeEndpointsVisible(result.nodes, result.edges)).toBe(true)
        expect(result.edges.some((edge) => edge.source === 'container:folder:auth' && edge.target === 'portal:layer:Web')).toBe(true)
        expect(result.edges.some((edge) => edge.source === 'pkg:auth/login' || edge.target === 'pkg:auth/oauth')).toBe(false)
    })

    it('shows the expanded container frame plus its package children', () => {
        const nodes = [
            pkg('pkg:auth/login', 'src/auth/login.go', 0, 0),
            pkg('pkg:auth/oauth', 'src/auth/oauth.go', 360, 0),
            pkg('pkg:cart/cart', 'src/cart/cart.go', 0, 260),
            pkg('pkg:cart/checkout', 'src/cart/checkout.go', 360, 260),
            portal('portal:layer:Web', 'Web', 740, 120),
        ]
        const edges = [
            rel('e1', 'pkg:auth/login', 'pkg:auth/oauth', 'CALLS'),
            rel('e2', 'pkg:auth/login', 'portal:layer:Web', 'CALLS'),
            rel('e3', 'pkg:cart/cart', 'portal:layer:Web', 'READS_FROM'),
        ]

        const result = buildCardsLayerContainerSlice(nodes, edges, {
            enabled: true,
            activeLayerId: 'layer:backend',
            expandedContainerIds: new Set(['container:folder:auth']),
        })

        expect(result.nodes.map((node) => node.id).sort()).toEqual([
            'container:folder:auth',
            'container:folder:cart',
            'pkg:auth/login',
            'pkg:auth/oauth',
            'portal:layer:Web',
        ])
        const container = result.nodes.find((node) => node.id === 'container:folder:auth')
        const login = result.nodes.find((node) => node.id === 'pkg:auth/login')
        const oauth = result.nodes.find((node) => node.id === 'pkg:auth/oauth')
        expect(container?.data.isExpanded).toBe(true)
        expect(login?.parentId).toBe('container:folder:auth')
        expect(oauth?.parentId).toBe('container:folder:auth')
        expect(login?.extent).toBe('parent')
        expect(oauth?.extent).toBe('parent')
        expect(childFitsInsideParent(login, container)).toBe(true)
        expect(childFitsInsideParent(oauth, container)).toBe(true)
        expect(allEdgeEndpointsVisible(result.nodes, result.edges)).toBe(true)
        expect(result.edges.some((edge) => edge.source === 'pkg:auth/login' && edge.target === 'portal:layer:Web')).toBe(true)
        expect(result.edges.some((edge) => edge.source === 'container:folder:cart' && edge.target === 'portal:layer:Web')).toBe(true)
    })

    it('projects mixed expanded and collapsed container relations to visible endpoints', () => {
        const nodes = [
            pkg('pkg:auth/login', 'src/auth/login.go', 0, 0),
            pkg('pkg:auth/oauth', 'src/auth/oauth.go', 360, 0),
            pkg('pkg:cart/cart', 'src/cart/cart.go', 0, 260),
            pkg('pkg:cart/checkout', 'src/cart/checkout.go', 360, 260),
        ]
        const edges = [
            rel('e1', 'pkg:auth/login', 'pkg:cart/cart', 'CALLS'),
            rel('e2', 'pkg:auth/oauth', 'pkg:cart/checkout', 'READS_FROM'),
        ]

        const result = buildCardsLayerContainerSlice(nodes, edges, {
            enabled: true,
            activeLayerId: 'layer:backend',
            expandedContainerIds: new Set(['container:folder:auth']),
        })

        expect(allEdgeEndpointsVisible(result.nodes, result.edges)).toBe(true)
        expect(result.edges.map((edge) => [edge.source, edge.target, edge.label])).toEqual([
            ['pkg:auth/login', 'container:folder:cart', undefined],
            ['pkg:auth/oauth', 'container:folder:cart', undefined],
        ])
    })

    it('does not alter slices without usable containers', () => {
        const nodes = [
            pkg('pkg:single', 'src/single.go', 0, 0),
            portal('portal:layer:Web', 'Web', 360, 0),
        ]
        const edges = [rel('e1', 'pkg:single', 'portal:layer:Web', 'CALLS')]

        const result = buildCardsLayerContainerSlice(nodes, edges, { enabled: true, activeLayerId: 'layer:backend', onToggleContainer: vi.fn() })

        expect(result.nodes).toBe(nodes)
        expect(result.edges).toBe(edges)
        expect(result.containerCount).toBe(0)
    })
})

function allEdgeEndpointsVisible(nodes: CardsFlowNode[], edges: CardsFlowEdge[]): boolean {
    const ids = new Set(nodes.map((node) => node.id))
    return edges.every((edge) => ids.has(edge.source) && ids.has(edge.target))
}

function childFitsInsideParent(child: CardsFlowNode | undefined, parent: CardsFlowNode | undefined): boolean {
    if (!child || !parent) return false
    const childStyle = child.style as { width?: number; height?: number } | undefined
    const parentStyle = parent.style as { width?: number; height?: number } | undefined
    const childWidth = childStyle?.width ?? 300
    const childHeight = childStyle?.height ?? 180
    const parentWidth = parentStyle?.width ?? 0
    const parentHeight = parentStyle?.height ?? 0
    return child.position.x >= 0
        && child.position.y >= 0
        && child.position.x + childWidth <= parentWidth
        && child.position.y + childHeight <= parentHeight
}

function pkg(id: string, path: string, x: number, y: number): CardsFlowNode {
    return {
        id,
        type: 'package-card',
        position: { x, y },
        data: {
            kind: 'package',
            label: id.replace(/^pkg:/, ''),
            subtitle: path,
            detail: '',
            accent: '#d4a574',
            metric: '',
        },
        style: { width: 300, height: 180 },
    }
}

function portal(id: string, label: string, x: number, y: number): CardsFlowNode {
    return {
        id,
        type: 'portal-card',
        position: { x, y },
        data: {
            kind: 'portal',
            label,
            subtitle: label,
            detail: '',
            accent: '#8fd8c0',
            metric: '',
            targetLayerId: label,
        },
        style: { width: 220, height: 120 },
    }
}

function rel(id: string, source: string, target: string, relType: string): CardsFlowEdge {
    return {
        id,
        source,
        target,
        data: {
            kind: 'relation',
            relType,
            sourceEntity: source,
            targetEntity: target,
        },
    }
}
