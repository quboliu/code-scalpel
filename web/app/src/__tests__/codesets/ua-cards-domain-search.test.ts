import { describe, expect, it } from 'vitest'

import {
    createCardsDomainGraph,
    type CardsDomainFlowEdge,
    type CardsDomainFlowNode,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainGraph'
import {
    buildCardsDomainSearchHits,
    buildCardsDomainSearchResults,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainSearch'
import type {
    CardsFile,
    CardsGraphModel,
    CardsLayer,
    CardsPackage,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('Cards domain search', () => {
    const locale = getCardsLocale('zh')

    it('searches native domain nodes without projecting reveal IDs back to structural graph IDs', () => {
        const graph = createCardsDomainGraph([
            nativeDomainNode('domain:runtime', 'domain', 'Runtime orchestration', 'Coordinates runtime queues'),
            nativeDomainNode('flow:runtime-build', 'flow', 'Runtime build flow', 'Schedules extractor batches', {
                sourceNodeId: 'pkg/runtime',
                packageId: 'pkg/runtime',
                domainId: 'domain:runtime',
                flowId: 'flow:runtime-build',
            }),
            nativeDomainNode('step:extract-structure', 'step', 'extract-structure.ts', 'Builds the import map', {
                sourceNodeId: 'pkg/runtime/extract-structure.ts',
                packageId: 'pkg/runtime',
                fileId: 'pkg/runtime/extract-structure.ts',
                domainId: 'domain:runtime',
                flowId: 'flow:runtime-build',
            }),
        ], [
            domainEdge('edge:domain-flow', 'domain:runtime', 'flow:runtime-build'),
            domainEdge('edge:flow-step', 'flow:runtime-build', 'step:extract-structure'),
        ], [{
            id: 'domain:runtime',
            name: 'Runtime',
            description: 'Runtime domain',
            nodeIds: ['domain:runtime', 'flow:runtime-build', 'step:extract-structure'],
        }])

        const results = buildCardsDomainSearchResults({ graph, model: emptyModel(), locale }, 'extract structure', 'semantic')

        expect(results[0]).toMatchObject({
            nodeId: 'step:extract-structure',
            revealNodeId: 'step:extract-structure',
            label: 'extract-structure.ts',
            scope: 'domain',
            source: 'domain',
        })
        expect(results[0].selection).toBeUndefined()
        expect(buildCardsDomainSearchHits({ graph, model: emptyModel(), locale }, 'runtime build', 'semantic').has('flow:runtime-build')).toBe(true)
    })

    it('searches projected domain nodes and keeps projected reveal targets source-aware', () => {
        const model = projectedModel()

        const results = buildCardsDomainSearchResults({ graph: null, model, locale }, 'extract structure', 'semantic')

        expect(results[0]).toMatchObject({
            nodeId: 'pkg:pkg/runtime:step:pkg/runtime/extract-structure.ts',
            revealNodeId: 'file:pkg/runtime/extract-structure.ts',
            label: 'extract-structure.ts',
            scope: 'domain',
            source: 'domain',
        })
        expect(results[0].selection).toBeUndefined()
        expect(buildCardsDomainSearchHits({ graph: null, model, locale }, 'extract structure', 'semantic').has('pkg:pkg/runtime:step:pkg/runtime/extract-structure.ts')).toBe(true)
    })

    it('returns empty domain results for blank queries', () => {
        expect(buildCardsDomainSearchResults({ graph: null, model: projectedModel(), locale }, ' ')).toEqual([])
        expect(buildCardsDomainSearchHits({ graph: null, model: projectedModel(), locale }, '')).toEqual(new Set())
    })
})

function nativeDomainNode(
    id: string,
    kind: CardsDomainFlowNode['data']['kind'],
    label: string,
    summary: string,
    overrides: Partial<CardsDomainFlowNode['data']> = {},
): CardsDomainFlowNode {
    return {
        id,
        type: `${kind}-card`,
        position: { x: 0, y: 0 },
        data: {
            kind,
            label,
            summary,
            metric: kind,
            accent: '#d4a574',
            sourceNodeId: id,
            ...overrides,
        },
    }
}

function domainEdge(id: string, source: string, target: string): CardsDomainFlowEdge {
    return {
        id,
        source,
        target,
        data: { relType: 'flow_step' },
    }
}

function projectedModel(): CardsGraphModel {
    const file: CardsFile = {
        id: 'pkg/runtime/extract-structure.ts',
        nodeId: 'file:pkg/runtime/extract-structure.ts',
        name: 'extract-structure.ts',
        packageId: 'pkg/runtime',
        color: '#5a9e6f',
        loc: 120,
        symbolCount: 2,
        renderedSymbolCount: 2,
        hiddenSymbolCount: 0,
        symbols: [],
    }
    const pkg: CardsPackage = {
        id: 'pkg/runtime',
        nodeId: 'pkg:pkg/runtime',
        title: 'pkg/runtime',
        color: '#d4a574',
        islandCount: 1,
        fileCount: 1,
        spread: 0.1,
        files: [file],
    }
    const layer: CardsLayer = {
        id: 'Runtime',
        nodeId: 'layer:Runtime',
        title: 'Runtime',
        color: '#d4a574',
        packageCount: 1,
        fileCount: 1,
        symbolCount: 2,
        packages: [pkg],
    }
    return {
        ...emptyModel(),
        layers: [layer],
        packages: [pkg],
        files: [file],
        layerByPackage: new Map([[pkg.id, layer]]),
        nodeToSelection: new Map([
            [layer.nodeId, { kind: 'layer', id: layer.id, nodeId: layer.nodeId, layer }],
            [pkg.nodeId, { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg }],
            [file.nodeId, { kind: 'file', id: file.id, nodeId: file.nodeId, file, pkg }],
        ]),
        stats: {
            packages: 1,
            files: 1,
            symbols: 0,
            renderedSymbols: 0,
            hiddenSymbols: 0,
            relations: 0,
            renderedRelations: 0,
        },
    }
}

function emptyModel(): CardsGraphModel {
    return {
        nodes: [],
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map(),
        detailByPackage: new Map(),
        layers: [],
        packages: [],
        files: [],
        symbols: [],
        relations: [],
        nodeToSelection: new Map(),
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 0,
            files: 0,
            symbols: 0,
            renderedSymbols: 0,
            hiddenSymbols: 0,
            relations: 0,
            renderedRelations: 0,
        },
        issues: [],
    }
}
