import { useState } from 'react'
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useCardsNavigation } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation'

// useCardsNavigation 的 node 深链走公开 next/navigation API；本套件验证导航历史，
// 提供稳定的无 node URL 与 router 桩即可，深链同步自然 no-op。
vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn() }),
    useSearchParams: () => new URLSearchParams(''),
    usePathname: () => '/codesets/p1/graph',
}))
import {
    cardsNavigationContextForNodeId,
    cardsNavigationContextsForNodeHistory,
    describeCardsNavigationContext,
    jumpCardsNavigationContextHistory,
    popCardsNavigationContextHistory,
    pushCardsNavigationContextHistory,
    type CardsNavigationContext,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsNavigationHistory'
import type { CardsFile, CardsGraphModel, CardsLayer, CardsPackage, CardsSelection, CardsSymbol } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from './helpers/cardsLocale'
import type { CardsGraphViewMode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes'

describe('cardsNavigationHistory', () => {
    it('does not push missing, unchanged, or adjacent duplicate node visits', () => {
        expect(pushCardsNavigationContextHistory([], ctx(null, null, null), ctx(null, null, 'file:a.ts'))).toEqual([])
        expect(pushCardsNavigationContextHistory([], ctx(null, null, 'file:a.ts'), ctx(null, null, null))).toEqual([])
        expect(pushCardsNavigationContextHistory([], ctx(null, null, 'file:a.ts'), ctx(null, null, 'file:a.ts'))).toEqual([])
        expect(pushCardsNavigationContextHistory([ctx(null, null, 'file:a.ts')], ctx(null, null, 'file:a.ts'), ctx(null, null, 'sym:Analyze'))).toEqual([ctx(null, null, 'file:a.ts')])
    })

    it('pushes current selected context and pops it back later', () => {
        const fileContext = ctx('layer-runtime', 'pkg/api', 'file:pkg/api/server.ts')
        const symbolContext = ctx('layer-runtime', 'pkg/api', 'sym:Analyze')
        const packageContext = ctx('layer-runtime', null, 'pkg:pkg/api')
        const first = pushCardsNavigationContextHistory([], fileContext, symbolContext)
        const second = pushCardsNavigationContextHistory(first, symbolContext, packageContext)

        expect(second).toEqual([fileContext, symbolContext])
        expect(popCardsNavigationContextHistory(second)).toEqual({ context: symbolContext, history: [fileContext] })
        expect(popCardsNavigationContextHistory([fileContext])).toEqual({ context: fileContext, history: [] })
        expect(popCardsNavigationContextHistory([])).toEqual({ context: null, history: [] })
    })

    it('keeps only the newest entries when the limit is exceeded', () => {
        const history = Array.from({ length: 4 }, (_, index) => ctx(null, null, `node-${index}`))
        const next = pushCardsNavigationContextHistory(history, ctx(null, null, 'node-4'), ctx(null, null, 'node-5'), 3)

        expect(next).toEqual([ctx(null, null, 'node-2'), ctx(null, null, 'node-3'), ctx(null, null, 'node-4')])
    })

    it('jumps to a specific history item and truncates later entries', () => {
        const history = [
            ctx(null, null, 'layer:runtime'),
            ctx(null, null, 'pkg:pkg/api'),
            ctx(null, null, 'file:pkg/api/server.ts'),
            ctx(null, null, 'sym:Analyze'),
        ]

        expect(jumpCardsNavigationContextHistory(history, 1)).toEqual({ context: ctx(null, null, 'pkg:pkg/api'), history: [ctx(null, null, 'layer:runtime')] })
        expect(jumpCardsNavigationContextHistory(history, -1)).toEqual({ context: null, history })
        expect(jumpCardsNavigationContextHistory(history, 4)).toEqual({ context: null, history })
    })

    it('derives visible contexts from node history without storing pure layer breadcrumbs', () => {
        const model = modelFixture()
        const history = [
            ctx('layer-runtime', 'pkg/api', 'file:pkg/api/server.ts'),
            ctx('layer-runtime', 'pkg/api', 'sym:Analyze'),
            ctx('layer-runtime', null, 'pkg:pkg/api'),
        ]

        expect(cardsNavigationContextsForNodeHistory(history, model)).toEqual([
            ctx('layer-runtime', 'pkg/api', 'file:pkg/api/server.ts'),
            ctx('layer-runtime', 'pkg/api', 'sym:Analyze'),
            ctx('layer-runtime', null, 'pkg:pkg/api'),
        ])
        expect(cardsNavigationContextForNodeId(model, 'unknown:node')).toEqual(ctx(null, null, 'unknown:node'))
        expect(cardsNavigationContextForNodeId(model, 'kg:topic', 'knowledge')).toEqual(ctx(null, null, 'kg:topic', 'knowledge'))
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
        expect(describeCardsNavigationContext(ctx(null, null, 'kg:topic', 'knowledge'), model, locale)).toMatchObject({
            kind: '知识',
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

    it('restores graph view mode when history goes back across source-aware entries', () => {
        const model = modelFixture()
        const { result } = renderHook(() => {
            const [mode, setMode] = useState<CardsGraphViewMode>('structural')
            const navigation = useCardsNavigation(model, mode, setMode)
            return { mode, setMode, navigation }
        })

        act(() => result.current.navigation.revealNode('file:pkg/api/server.ts'))
        act(() => result.current.navigation.revealNode('sym:Analyze'))
        act(() => {
            result.current.navigation.syncGraphViewMode('knowledge')
            result.current.setMode('knowledge')
        })
        act(() => result.current.navigation.focusProjectNode('kg:topic'))
        act(() => result.current.navigation.focusProjectNode('kg:claim'))

        expect(result.current.mode).toBe('knowledge')
        expect(result.current.navigation.navigationHistory).toEqual([
            ctx('layer-runtime', 'pkg/api', 'file:pkg/api/server.ts'),
            ctx(null, null, 'kg:topic', 'knowledge'),
        ])

        act(() => result.current.navigation.goHistoryBack())
        expect(result.current.mode).toBe('knowledge')
        expect(result.current.navigation.selectedNodeId).toBe('kg:topic')

        act(() => result.current.navigation.goHistoryBack())
        expect(result.current.mode).toBe('structural')
        expect(result.current.navigation.selectedNodeId).toBe('file:pkg/api/server.ts')
    })
})

function ctx(
    activeLayerId: string | null = null,
    activePackageId: string | null = null,
    selectedNodeId: string | null = null,
    graphViewMode: CardsGraphViewMode = 'structural',
): CardsNavigationContext {
    return { graphViewMode, activeLayerId, activePackageId, selectedNodeId }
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
