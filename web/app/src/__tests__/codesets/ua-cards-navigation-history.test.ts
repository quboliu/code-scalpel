import { describe, expect, it } from 'vitest'

import {
    describeCardsNavigationContext,
    jumpCardsNavigationHistory,
    popCardsNavigationHistory,
    pushCardsNavigationContext,
    type CardsNavigationContext,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsNavigationHistory'
import type { CardsFile, CardsGraphModel, CardsLayer, CardsPackage, CardsSelection, CardsSymbol } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('cardsNavigationHistory', () => {
    it('does not push unchanged or adjacent duplicate contexts', () => {
        const overview = ctx()
        const layer = ctx('layer-a')

        expect(pushCardsNavigationContext([], overview, overview)).toEqual([])
        expect(pushCardsNavigationContext([overview], overview, layer)).toEqual([overview])
    })

    it('pushes current context and pops it back later', () => {
        const overview = ctx()
        const layer = ctx('layer-a')
        const pkg = ctx('layer-a', 'pkg-a')

        const first = pushCardsNavigationContext([], overview, layer)
        const second = pushCardsNavigationContext(first, layer, pkg)

        expect(second).toEqual([overview, layer])
        expect(popCardsNavigationHistory(second)).toEqual({ context: layer, history: [overview] })
        expect(popCardsNavigationHistory([overview])).toEqual({ context: overview, history: [] })
        expect(popCardsNavigationHistory([])).toEqual({ context: null, history: [] })
    })

    it('keeps only the newest entries when the limit is exceeded', () => {
        const history = Array.from({ length: 4 }, (_, index) => ctx(`layer-${index}`))
        const next = pushCardsNavigationContext(history, ctx('layer-4'), ctx('layer-5'), 3)

        expect(next).toEqual([ctx('layer-2'), ctx('layer-3'), ctx('layer-4')])
    })

    it('jumps to a specific history item and truncates later entries', () => {
        const overview = ctx()
        const layer = ctx('layer-a')
        const pkg = ctx('layer-a', 'pkg-a')
        const file = ctx('layer-a', 'pkg-a', 'file:a.ts')
        const history = [overview, layer, pkg, file]

        expect(jumpCardsNavigationHistory(history, 1)).toEqual({ context: layer, history: [overview] })
        expect(jumpCardsNavigationHistory(history, -1)).toEqual({ context: null, history })
        expect(jumpCardsNavigationHistory(history, 4)).toEqual({ context: null, history })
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
