import { describe, expect, it } from 'vitest'

import {
    findCardsContainerForChildNode,
    packageNodeIdForCardsSelection,
    propagateCardsContainerSearchHits,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsContainerSearch'
import type {
    CardsFile,
    CardsFlowNode,
    CardsPackage,
    CardsSelection,
    CardsSymbol,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'

describe('cards container search projection', () => {
    it('projects hidden child package hits onto a collapsed container with a count', () => {
        const visibleNodes = [
            container('container:folder:auth', ['pkg:auth/login', 'pkg:auth/oauth'], false),
            pkg('pkg:cart/cart'),
        ]

        const state = propagateCardsContainerSearchHits(
            visibleNodes,
            new Set(['pkg:cart/cart']),
            new Set(['pkg:auth/login', 'pkg:auth/oauth']),
        )

        expect(state.hitIds.has('container:folder:auth')).toBe(true)
        expect(state.hitIds.has('pkg:cart/cart')).toBe(true)
        expect(state.containerHitCounts.get('container:folder:auth')).toBe(2)
    })

    it('highlights expanded child packages without duplicating the hit on the container frame', () => {
        const visibleNodes = [
            container('container:folder:auth', ['pkg:auth/login', 'pkg:auth/oauth'], true),
            pkg('pkg:auth/login'),
            pkg('pkg:auth/oauth'),
        ]

        const state = propagateCardsContainerSearchHits(
            visibleNodes,
            new Set<string>(),
            new Set(['pkg:auth/oauth']),
        )

        expect(state.hitIds.has('pkg:auth/oauth')).toBe(true)
        expect(state.hitIds.has('container:folder:auth')).toBe(false)
        expect(state.containerHitCounts.has('container:folder:auth')).toBe(false)
    })

    it('finds the container that owns a hidden child node', () => {
        const visibleNodes = [
            container('container:folder:auth', ['pkg:auth/login', 'pkg:auth/oauth'], false),
            container('container:folder:cart', ['pkg:cart/cart'], false),
        ]

        expect(findCardsContainerForChildNode(visibleNodes, 'pkg:auth/oauth')?.id).toBe('container:folder:auth')
        expect(findCardsContainerForChildNode(visibleNodes, 'pkg:missing')).toBeNull()
    })

    it('projects package, file, and symbol selections to their package node id', () => {
        const pkgSelection: CardsSelection = {
            kind: 'package',
            id: 'pkg/auth',
            nodeId: 'pkg:pkg/auth',
            pkg: packageModel('pkg/auth'),
        }
        const fileSelection: CardsSelection = {
            kind: 'file',
            id: 'pkg/auth/login.go',
            nodeId: 'file:pkg/auth/login.go',
            file: fileModel('pkg/auth/login.go', 'pkg/auth'),
            pkg: packageModel('pkg/auth'),
        }
        const symbolSelection: CardsSelection = {
            kind: 'symbol',
            id: 'pkg/auth/login.go#Login',
            nodeId: 'sym:pkg/auth/login.go#Login',
            symbol: symbolModel('pkg/auth/login.go#Login', 'pkg/auth/login.go'),
            file: fileModel('pkg/auth/login.go', 'pkg/auth'),
            pkg: packageModel('pkg/auth'),
        }

        expect(packageNodeIdForCardsSelection(pkgSelection)).toBe('pkg:pkg/auth')
        expect(packageNodeIdForCardsSelection(fileSelection)).toBe('pkg:pkg/auth')
        expect(packageNodeIdForCardsSelection(symbolSelection)).toBe('pkg:pkg/auth')
    })
})

function container(id: string, childNodeIds: string[], isExpanded: boolean): CardsFlowNode {
    return {
        id,
        type: 'container-card',
        position: { x: 0, y: 0 },
        data: {
            kind: 'container',
            label: id,
            subtitle: '',
            detail: '',
            accent: '#8fd8c0',
            metric: '',
            childNodeIds,
            isExpanded,
        },
    }
}

function pkg(id: string): CardsFlowNode {
    return {
        id,
        type: 'package-card',
        position: { x: 0, y: 0 },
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

function packageModel(id: string): CardsPackage {
    return {
        id,
        nodeId: `pkg:${id}`,
        title: id,
        color: '#d4a574',
        islandCount: 1,
        fileCount: 1,
        spread: 0,
        files: [],
    }
}

function fileModel(id: string, packageId: string): CardsFile {
    return {
        id,
        nodeId: `file:${id}`,
        name: id.split('/').at(-1) ?? id,
        packageId,
        color: '#d4a574',
        loc: 10,
        symbolCount: 1,
        renderedSymbolCount: 1,
        hiddenSymbolCount: 0,
        symbols: [],
    }
}

function symbolModel(id: string, fileId: string): CardsSymbol {
    return {
        id,
        nodeId: `sym:${id}`,
        fileId,
        name: id.split('#').at(-1) ?? id,
        kind: 'function',
        loc: 5,
        degree: 1,
        rendered: true,
        incoming: [],
        outgoing: [],
    }
}
