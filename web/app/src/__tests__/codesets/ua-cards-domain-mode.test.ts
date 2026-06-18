import { describe, expect, it } from 'vitest'

import type {
    CardsFile,
    CardsGraphModel,
    CardsLayer,
    CardsPackage,
    CardsRelation,
    CardsSelection,
    CardsSymbol,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { layoutCardsDomainSlice } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainElkLayout'
import { buildCardsDomainDetail, buildCardsDomainOverview, filterCardsDomainSlice } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainGraph'
import { createInitialFilterState } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('Cards domain mode foundation', () => {
    it('derives UA-style domain overview and detail slices from layers, packages, and files', () => {
        const model = modelFixture()
        const overview = buildCardsDomainOverview(model, getCardsLocale('zh'))

        expect(overview.nodes.map((node) => node.type)).toEqual(['domain-cluster-card', 'domain-cluster-card'])
        expect(overview.nodes[0].data.label).toBe('Runtime graph')
        expect(overview.edges).toHaveLength(1)
        expect(overview.edges[0]).toMatchObject({
            source: 'layer:Runtime graph',
            target: 'layer:Runtime agent',
        })

        const detail = buildCardsDomainDetail(model.layers[0], getCardsLocale('zh'))
        expect(detail.nodes.some((node) => node.type === 'domain-flow-card' && node.id === 'pkg:pkg/graph')).toBe(true)
        expect(detail.nodes.some((node) => node.type === 'domain-step-card' && node.data.sourceNodeId === 'file:pkg/graph/renderer.go')).toBe(true)
        expect(detail.edges.some((edge) => edge.source === 'pkg:pkg/graph')).toBe(true)
    })

    it('lays out domain overview and detail slices with ELK without dropping nodes or edges', async () => {
        const model = modelFixture()
        const overview = buildCardsDomainOverview(model, getCardsLocale('zh'))
        const overviewLayout = await layoutCardsDomainSlice(overview, 'overview')

        expect(overviewLayout.nodes).toHaveLength(overview.nodes.length)
        expect(overviewLayout.edges).toHaveLength(overview.edges.length)
        expect(overviewLayout.nodes.every((node) => Number.isFinite(node.position.x) && Number.isFinite(node.position.y))).toBe(true)
        expect(hasPositionChanged(overview.nodes, overviewLayout.nodes)).toBe(true)

        const detail = buildCardsDomainDetail(model.layers[0], getCardsLocale('zh'))
        const detailLayout = await layoutCardsDomainSlice(detail, 'detail')

        expect(detailLayout.nodes).toHaveLength(detail.nodes.length)
        expect(detailLayout.edges).toHaveLength(detail.edges.length)
        expect(detailLayout.nodes.every((node) => Number.isFinite(node.position.x) && Number.isFinite(node.position.y))).toBe(true)
        expect(hasPositionChanged(detail.nodes, detailLayout.nodes)).toBe(true)
    })

    it('applies existing Cards filters to domain overview and detail slices', () => {
        const model = modelFixture()
        const locale = getCardsLocale('zh')
        const overview = buildCardsDomainOverview(model, locale)

        const packageOff = {
            ...createInitialFilterState(model),
            nodeKinds: { package: false, file: true, symbol: true },
        }
        expect(filterCardsDomainSlice(overview, packageOff, model).nodes).toHaveLength(0)

        const layerOnly = createInitialFilterState(model)
        layerOnly.layerIds = new Set(['Runtime graph'])
        const layerFiltered = filterCardsDomainSlice(overview, layerOnly, model)
        expect(layerFiltered.nodes.map((node) => node.data.label)).toEqual(['Runtime graph'])
        expect(layerFiltered.edges).toHaveLength(0)

        const edgeOff = {
            ...createInitialFilterState(model),
            edgeCategories: { ...createInitialFilterState(model).edgeCategories, domain: false },
        }
        expect(filterCardsDomainSlice(overview, edgeOff, model).edges).toHaveLength(0)

        const detail = buildCardsDomainDetail(model.layers[0], locale)
        const fileOff = {
            ...createInitialFilterState(model),
            nodeKinds: { package: true, file: false, symbol: true },
        }
        const detailFiltered = filterCardsDomainSlice(detail, fileOff, model)
        expect(detailFiltered.nodes.map((node) => node.data.kind)).toEqual(['flow'])
        expect(detailFiltered.edges).toHaveLength(0)
    })
})

function hasPositionChanged(before: { id: string; position: { x: number; y: number } }[], after: { id: string; position: { x: number; y: number } }[]): boolean {
    const beforeById = new Map(before.map((node) => [node.id, node.position]))
    return after.some((node) => {
        const previous = beforeById.get(node.id)
        return !previous || previous.x !== node.position.x || previous.y !== node.position.y
    })
}

function modelFixture(): CardsGraphModel {
    const graphFile = fileFixture('pkg/graph/renderer.go', 'pkg/graph', 12)
    const agentFile = fileFixture('pkg/agent/run.go', 'pkg/agent', 8)
    const graphPackage = packageFixture('pkg/graph', [graphFile])
    const agentPackage = packageFixture('pkg/agent', [agentFile])
    const layers: CardsLayer[] = [
        layerFixture('Runtime graph', [graphPackage]),
        layerFixture('Runtime agent', [agentPackage]),
    ]
    const graphSymbol = symbolFixture('sym:GraphRenderer', graphFile.id, 'sym:sym:GraphRenderer')
    const agentSymbol = symbolFixture('sym:RunAgent', agentFile.id, 'sym:sym:RunAgent')
    const relation: CardsRelation = {
        id: 'rel:1',
        source: graphSymbol.id,
        target: agentSymbol.id,
        sourceNodeId: graphSymbol.nodeId,
        targetNodeId: agentSymbol.nodeId,
        relType: 'CALLS',
        aggregated: false,
    }
    const layerByPackage = new Map<string, CardsLayer>([
        [graphPackage.id, layers[0]],
        [agentPackage.id, layers[1]],
    ])
    const nodeToSelection = new Map<string, CardsSelection>([
        [layers[0].nodeId, { kind: 'layer', id: layers[0].id, nodeId: layers[0].nodeId, layer: layers[0] }],
        [layers[1].nodeId, { kind: 'layer', id: layers[1].id, nodeId: layers[1].nodeId, layer: layers[1] }],
        [graphPackage.nodeId, { kind: 'package', id: graphPackage.id, nodeId: graphPackage.nodeId, pkg: graphPackage }],
        [agentPackage.nodeId, { kind: 'package', id: agentPackage.id, nodeId: agentPackage.nodeId, pkg: agentPackage }],
        [graphFile.nodeId, { kind: 'file', id: graphFile.id, nodeId: graphFile.nodeId, file: graphFile, pkg: graphPackage }],
        [agentFile.nodeId, { kind: 'file', id: agentFile.id, nodeId: agentFile.nodeId, file: agentFile, pkg: agentPackage }],
        [graphSymbol.nodeId, { kind: 'symbol', id: graphSymbol.id, nodeId: graphSymbol.nodeId, symbol: graphSymbol, file: graphFile, pkg: graphPackage }],
        [agentSymbol.nodeId, { kind: 'symbol', id: agentSymbol.id, nodeId: agentSymbol.nodeId, symbol: agentSymbol, file: agentFile, pkg: agentPackage }],
    ])
    return {
        nodes: [],
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage,
        detailByPackage: new Map(),
        layers,
        packages: [graphPackage, agentPackage],
        files: [graphFile, agentFile],
        symbols: [graphSymbol, agentSymbol],
        relations: [relation],
        nodeToSelection,
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 2,
            files: 2,
            symbols: 2,
            renderedSymbols: 2,
            hiddenSymbols: 0,
            relations: 1,
            renderedRelations: 1,
        },
        issues: [],
    }
}

function layerFixture(title: string, packages: CardsPackage[]): CardsLayer {
    return {
        id: title,
        nodeId: `layer:${title}`,
        title,
        color: '#d4a574',
        packageCount: packages.length,
        fileCount: packages.reduce((sum, pkg) => sum + pkg.fileCount, 0),
        symbolCount: packages.reduce((sum, pkg) => sum + pkg.files.reduce((pkgSum, file) => pkgSum + file.symbolCount, 0), 0),
        packages,
    }
}

function packageFixture(title: string, files: CardsFile[]): CardsPackage {
    return {
        id: title,
        nodeId: `pkg:${title}`,
        title,
        color: '#d4a574',
        islandCount: 1,
        fileCount: files.length,
        spread: 0.1,
        files,
    }
}

function fileFixture(id: string, packageId: string, symbolCount: number): CardsFile {
    return {
        id,
        nodeId: `file:${id}`,
        name: id.split('/').at(-1) ?? id,
        packageId,
        color: '#5a9e6f',
        loc: 100,
        symbolCount,
        renderedSymbolCount: symbolCount,
        hiddenSymbolCount: 0,
        symbols: [],
    }
}

function symbolFixture(id: string, fileId: string, nodeId: string): CardsSymbol {
    return {
        id,
        nodeId,
        fileId,
        name: id,
        kind: 'function',
        loc: 10,
        degree: 1,
        rendered: true,
        incoming: [],
        outgoing: [],
    }
}
