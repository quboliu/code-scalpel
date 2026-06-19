import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useCardsNavigation } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation'
import {
    cardsNavigationContextForNodeId,
    cardsNavigationContextsForNodeHistory,
    describeCardsNavigationContext,
    jumpCardsNavigationNodeHistory,
    popCardsNavigationNodeHistory,
    pushCardsNavigationNodeHistory,
    type CardsNavigationContext,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsNavigationHistory'
import type { CardsFile, CardsGraphModel, CardsLayer, CardsPackage, CardsSelection, CardsSymbol } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('cardsNavigationHistory', () => {
    it('does not push missing, unchanged, or adjacent duplicate node visits', () => {
        expect(pushCardsNavigationNodeHistory([], null, 'file:a.ts')).toEqual([])
        expect(pushCardsNavigationNodeHistory([], 'file:a.ts', null)).toEqual([])
        expect(pushCardsNavigationNodeHistory([], 'file:a.ts', 'file:a.ts')).toEqual([])
        expect(pushCardsNavigationNodeHistory(['file:a.ts'], 'file:a.ts', 'sym:Analyze')).toEqual(['file:a.ts'])
    })

    it('pushes current selected node and pops it back later', () => {
        const first = pushCardsNavigationNodeHistory([], 'file:pkg/api/server.ts', 'sym:Analyze')
        const second = pushCardsNavigationNodeHistory(first, 'sym:Analyze', 'pkg:pkg/api')

        expect(second).toEqual(['file:pkg/api/server.ts', 'sym:Analyze'])
        expect(popCardsNavigationNodeHistory(second)).toEqual({ nodeId: 'sym:Analyze', history: ['file:pkg/api/server.ts'] })
        expect(popCardsNavigationNodeHistory(['file:pkg/api/server.ts'])).toEqual({ nodeId: 'file:pkg/api/server.ts', history: [] })
        expect(popCardsNavigationNodeHistory([])).toEqual({ nodeId: null, history: [] })
    })

    it('keeps only the newest entries when the limit is exceeded', () => {
        const history = Array.from({ length: 4 }, (_, index) => `node-${index}`)
        const next = pushCardsNavigationNodeHistory(history, 'node-4', 'node-5', 3)

        expect(next).toEqual(['node-2', 'node-3', 'node-4'])
    })

    it('jumps to a specific history item and truncates later entries', () => {
        const history = ['layer:runtime', 'pkg:pkg/api', 'file:pkg/api/server.ts', 'sym:Analyze']

        expect(jumpCardsNavigationNodeHistory(history, 1)).toEqual({ nodeId: 'pkg:pkg/api', history: ['layer:runtime'] })
        expect(jumpCardsNavigationNodeHistory(history, -1)).toEqual({ nodeId: null, history })
        expect(jumpCardsNavigationNodeHistory(history, 4)).toEqual({ nodeId: null, history })
    })

    it('derives visible contexts from node history without storing pure layer breadcrumbs', () => {
        const model = modelFixture()
        const history = ['file:pkg/api/server.ts', 'sym:Analyze', 'pkg:pkg/api']

        expect(cardsNavigationContextsForNodeHistory(history, model)).toEqual([
            ctx('layer-runtime', 'pkg/api', 'file:pkg/api/server.ts'),
            ctx('layer-runtime', 'pkg/api', 'sym:Analyze'),
            ctx('layer-runtime', null, 'pkg:pkg/api'),
        ])
        expect(cardsNavigationContextForNodeId(model, 'unknown:node')).toEqual(ctx(null, null, 'unknown:node'))
    })

    it('describes navigation contexts by visible graph level', () => {
        const locale = getCardsLocale('zh')
        const model = modelFixture()

        expect(describeCardsNavigationContext(ctx(), model, locale)).toMatchObject({
            title: '项目概览',
            kind: '概览',
        })
        expect(describeCardsNavigationContext(ctx('layer-runtime'), model, locale)).toMatchObject({
            title: 'Runtime',
            kind: '层',
        })
        expect(describeCardsNavigationContext(ctx('layer-runtime', 'pkg/api'), model, locale)).toMatchObject({
            title: 'pkg/api',
            kind: '包',
        })
        expect(describeCardsNavigationContext(ctx('layer-runtime', 'pkg/api', 'file:pkg/api/server.ts'), model, locale)).toMatchObject({
            title: 'server.ts',
            kind: '文件',
        })
        expect(describeCardsNavigationContext(ctx('layer-runtime', 'pkg/api', 'sym:Analyze'), model, locale)).toMatchObject({
            title: 'Analyze',
            kind: 'Method',
        })
    })

    it('keeps hierarchy back separate from node visit history in the navigation hook', () => {
        const model = modelFixture()
        const { result } = renderHook(() => useCardsNavigation(model))

        act(() => result.current.revealNode('file:pkg/api/server.ts'))
        expect(result.current.activeLayerId).toBe('layer-runtime')
        expect(result.current.activePackageId).toBe('pkg/api')
        expect(result.current.selectedNodeId).toBe('file:pkg/api/server.ts')
        expect(result.current.navigationHistory).toEqual([])

        act(() => result.current.revealNode('sym:Analyze'))
        expect(result.current.selectedNodeId).toBe('sym:Analyze')
        expect(result.current.navigationHistory).toEqual([ctx('layer-runtime', 'pkg/api', 'file:pkg/api/server.ts')])

        act(() => result.current.goHistoryBack())
        expect(result.current.selectedNodeId).toBe('file:pkg/api/server.ts')
        expect(result.current.activePackageId).toBe('pkg/api')
        expect(result.current.navigationHistory).toEqual([])

        act(() => result.current.showLayerOverview())
        expect(result.current.activeLayerId).toBe('layer-runtime')
        expect(result.current.activePackageId).toBeNull()
        expect(result.current.selectedNodeId).toBeNull()
        expect(result.current.navigationHistory).toEqual([])
    })

    it('does not record pure layer or package drill clicks as node history', () => {
        const model = modelFixture()
        const { result } = renderHook(() => useCardsNavigation(model))

        act(() => result.current.onNodeClick({} as never, { id: 'layer:layer-runtime' } as never))
        expect(result.current.activeLayerId).toBe('layer-runtime')
        expect(result.current.activePackageId).toBeNull()
        expect(result.current.selectedNodeId).toBeNull()
        expect(result.current.navigationHistory).toEqual([])

        act(() => result.current.onNodeClick({} as never, { id: 'pkg:pkg/api' } as never))
        expect(result.current.activeLayerId).toBe('layer-runtime')
        expect(result.current.activePackageId).toBe('pkg/api')
        expect(result.current.selectedNodeId).toBeNull()
        expect(result.current.navigationHistory).toEqual([])

        act(() => result.current.onNodeClick({} as never, { id: 'file:pkg/api/server.ts' } as never))
        expect(result.current.selectedNodeId).toBe('file:pkg/api/server.ts')
        expect(result.current.navigationHistory).toEqual([])

        act(() => result.current.onNodeClick({} as never, { id: 'sym:Analyze' } as never))
        expect(result.current.selectedNodeId).toBe('sym:Analyze')
        expect(result.current.navigationHistory).toEqual([ctx('layer-runtime', 'pkg/api', 'file:pkg/api/server.ts')])
    })

    it('navigates layer portal clicks without recording node visit history', () => {
        const model = modelFixture()
        const { result } = renderHook(() => useCardsNavigation(model))

        act(() => result.current.onNodeClick({} as never, { id: 'layer:layer-runtime' } as never))
        expect(result.current.activeLayerId).toBe('layer-runtime')

        act(() => result.current.onNodeClick({} as never, {
            id: 'portal:layer:layer-web',
            data: {
                kind: 'portal',
                targetLayerId: 'layer-web',
            },
        } as never))

        expect(result.current.activeLayerId).toBe('layer-web')
        expect(result.current.activePackageId).toBeNull()
        expect(result.current.selectedNodeId).toBeNull()
        expect(result.current.navigationHistory).toEqual([])
    })
})

function ctx(activeLayerId: string | null = null, activePackageId: string | null = null, selectedNodeId: string | null = null): CardsNavigationContext {
    return { activeLayerId, activePackageId, selectedNodeId }
}

function modelFixture(): CardsGraphModel {
    const symbol: CardsSymbol = {
        id: 'Analyze',
        nodeId: 'sym:Analyze',
        fileId: 'pkg/api/server.ts',
        name: 'Analyze',
        kind: 'Method',
        loc: 12,
        degree: 3,
        rendered: true,
        incoming: [],
        outgoing: [],
    }
    const file: CardsFile = {
        id: 'pkg/api/server.ts',
        nodeId: 'file:pkg/api/server.ts',
        name: 'server.ts',
        packageId: 'pkg/api',
        color: '#d4a574',
        loc: 120,
        symbolCount: 1,
        renderedSymbolCount: 1,
        hiddenSymbolCount: 0,
        symbols: [symbol],
    }
    const pkg: CardsPackage = {
        id: 'pkg/api',
        nodeId: 'pkg:pkg/api',
        title: 'pkg/api',
        color: '#d4a574',
        islandCount: 1,
        fileCount: 1,
        spread: 0,
        files: [file],
    }
    const layer: CardsLayer = {
        id: 'layer-runtime',
        nodeId: 'layer:layer-runtime',
        title: 'Runtime',
        color: '#d4a574',
        packageCount: 1,
        fileCount: 1,
        symbolCount: 1,
        packages: [pkg],
    }
    const nodeToSelection = new Map<string, CardsSelection>([
        [layer.nodeId, { kind: 'layer', id: layer.id, nodeId: layer.nodeId, layer }],
        [pkg.nodeId, { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg }],
        [file.nodeId, { kind: 'file', id: file.id, nodeId: file.nodeId, file, pkg }],
        [symbol.nodeId, { kind: 'symbol', id: symbol.id, nodeId: symbol.nodeId, symbol, file, pkg }],
    ])
    return {
        nodes: [],
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map([[pkg.id, layer]]),
        detailByPackage: new Map(),
        layers: [layer],
        packages: [pkg],
        files: [file],
        symbols: [symbol],
        relations: [],
        nodeToSelection,
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 1,
            files: 1,
            symbols: 1,
            renderedSymbols: 1,
            hiddenSymbols: 0,
            relations: 0,
            renderedRelations: 0,
        },
        issues: [],
    }
}
