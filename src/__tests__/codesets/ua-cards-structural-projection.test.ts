import { describe, expect, it } from 'vitest'

import {
    buildCardsStructuralProjection,
    type CardsStructuralProjectionOptions,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsStructuralProjection'
import type {
    CardsFile,
    CardsFlowEdge,
    CardsFlowNode,
    CardsGraphModel,
    CardsPackage,
    CardsSelection,
    CardsSymbol,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { createInitialFilterState } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph'
import { getCardsLocale } from './helpers/cardsLocale'

describe('buildCardsStructuralProjection', () => {
    it('localizes nodes and hides function symbols when the symbol view toggle is off', () => {
        const model = modelFixture()
        const projection = buildProjection({
            model,
            visibleNodes: [fileNode(model.files[0]), symbolNode(model.symbols[0])],
            showFunctionsInSymbolView: false,
        })

        expect(projection.nodes.find((node) => node.id === 'file:server')?.hidden).toBe(false)
        expect(projection.nodes.find((node) => node.id === 'sym:Analyze')?.hidden).toBe(true)
        expect(projection.visibleNodeIds.has('sym:Analyze')).toBe(false)
        expect(projection.nodes.find((node) => node.id === 'file:server')?.data.eyebrow).toBe('File')
    })

    it('applies selection, search, path, tour and diff decoration in one projection pass', () => {
        const model = modelFixture()
        const nodes = [packageNode('pkg:api'), packageNode('pkg:db')]
        const edges = [edge('edge:api-db', 'pkg:api', 'pkg:db')]
        const projection = buildProjection({
            model,
            visibleNodes: nodes,
            visibleEdges: edges,
            selectedNodeId: 'pkg:api',
            normalizedQuery: 'db',
            searchHitIds: new Set(['pkg:db']),
            pathNodeIds: new Set(['pkg:api']),
            pathEdgeIds: new Set(['edge:api-db']),
            tourHighlightedNodeIds: new Set(['pkg:db']),
            diffMode: true,
            changedNodeIds: new Set(['pkg:api']),
            affectedNodeIds: new Set(['pkg:db']),
        })

        const selected = projection.nodes.find((node) => node.id === 'pkg:api')
        const neighbor = projection.nodes.find((node) => node.id === 'pkg:db')

        expect(selected?.selected).toBe(true)
        expect(selected?.data.isPathHit).toBe(true)
        expect(selected?.data.isDiffChanged).toBe(true)
        expect(neighbor?.data.isNeighbor).toBe(true)
        expect(neighbor?.data.isSearchHit).toBe(true)
        expect(neighbor?.data.isTourHit).toBe(true)
        expect(neighbor?.data.isDiffAffected).toBe(true)
        expect(projection.selectedEdgeCount).toBe(1)
        expect(projection.edges[0].animated).toBe(true)
    })

    it('reports an invisible focused node without losing the underlying graph', () => {
        const projection = buildProjection({
            visibleNodes: [packageNode('pkg:api'), packageNode('pkg:db')],
            visibleEdges: [edge('edge:api-db', 'pkg:api', 'pkg:db')],
            focusedNodeId: 'pkg:missing',
        })

        expect(projection.focusedNodeVisible).toBe(false)
        expect(projection.viewNodes.map((node) => node.id)).toEqual(['pkg:api', 'pkg:db'])
        expect(projection.viewEdges.map((item) => item.id)).toEqual(['edge:api-db'])
    })
})

function buildProjection(overrides: Partial<CardsStructuralProjectionOptions> = {}) {
    const model = overrides.model ?? modelFixture()
    return buildCardsStructuralProjection({
        model,
        locale: getCardsLocale('en'),
        visibleNodes: [],
        visibleEdges: [],
        filters: createInitialFilterState(model),
        activePackageId: null,
        detailExpandedFileIds: new Set(),
        showFunctionsInSymbolView: true,
        containerSearchHitCounts: new Map(),
        focusedNodeId: null,
        selectedNodeId: null,
        normalizedQuery: '',
        searchHitIds: new Set(),
        pathNodeIds: new Set(),
        pathEdgeIds: new Set(),
        tourHighlightedNodeIds: new Set(),
        diffMode: false,
        changedNodeIds: new Set(),
        affectedNodeIds: new Set(),
        ...overrides,
    })
}

function modelFixture(): CardsGraphModel {
    const symbol: CardsSymbol = {
        id: 'Analyze',
        nodeId: 'sym:Analyze',
        fileId: 'pkg/api/server.ts',
        name: 'Analyze',
        kind: 'Method',
        loc: 42,
        degree: 5,
        rendered: true,
        incoming: [],
        outgoing: [],
    }
    const file: CardsFile = {
        id: 'pkg/api/server.ts',
        nodeId: 'file:server',
        name: 'server.ts',
        packageId: 'pkg/api',
        color: '#d4a574',
        loc: 180,
        symbolCount: 1,
        renderedSymbolCount: 1,
        hiddenSymbolCount: 0,
        symbols: [symbol],
    }
    const pkg: CardsPackage = {
        id: 'pkg/api',
        nodeId: 'pkg:api',
        title: 'pkg/api',
        color: '#d4a574',
        islandCount: 1,
        fileCount: 1,
        spread: 0,
        files: [file],
    }
    const nodeToSelection = new Map<string, CardsSelection>([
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
        layerByPackage: new Map(),
        detailByPackage: new Map(),
        layers: [],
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

function packageNode(id: string): CardsFlowNode {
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

function fileNode(file: CardsFile): CardsFlowNode {
    return {
        id: file.nodeId,
        type: 'file-card',
        position: { x: 0, y: 0 },
        data: {
            kind: 'file',
            label: file.name,
            subtitle: file.id,
            detail: '',
            accent: '#d4a574',
            metric: '',
        },
    }
}

function symbolNode(symbol: CardsSymbol): CardsFlowNode {
    return {
        id: symbol.nodeId,
        type: 'symbol-card',
        position: { x: 240, y: 0 },
        data: {
            kind: 'symbol',
            label: symbol.name,
            subtitle: symbol.fileId,
            detail: '',
            accent: '#d4a574',
            metric: '',
        },
    }
}

function edge(id: string, source: string, target: string): CardsFlowEdge {
    return {
        id,
        source,
        target,
        data: {
            kind: 'relation',
            relType: 'CALLS',
            sourceEntity: source,
            targetEntity: target,
        },
    }
}
