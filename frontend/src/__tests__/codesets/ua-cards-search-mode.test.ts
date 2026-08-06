import { describe, expect, it } from 'vitest'

import type {
    CardsFile,
    CardsFlowNode,
    CardsGraphModel,
    CardsLayer,
    CardsPackage,
    CardsRelation,
    CardsSelection,
    CardsSymbol,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import {
    buildSearchHits,
    buildSearchResults,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph'
import { buildCardsSearchProjection } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsSearchProjection'
import type { CardsKnowledgeGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import { getCardsLocale } from './helpers/cardsLocale'

describe('ua cards search modes', () => {
    it('keeps fuzzy search on direct node text', () => {
        const model = modelFixture()
        const results = buildSearchResults(model, 'newcontextassembler', getCardsLocale('zh'), 'fuzzy')

        expect(results[0]).toMatchObject({
            nodeId: 'sym:sym:NewContextAssembler',
            revealNodeId: 'sym:sym:NewContextAssembler',
            label: 'NewContextAssembler',
            scope: 'structure',
            source: 'structural',
        })
    })

    it('matches UA-style multi-token fuzzy queries through Fuse', () => {
        const model = modelFixture()
        const results = buildSearchResults(model, 'retriever prompt', getCardsLocale('zh'), 'fuzzy')

        expect(results[0]).toMatchObject({
            nodeId: 'sym:sym:BuildRetrieverPrompt',
            label: 'BuildRetrieverPrompt',
        })
    })

    it('uses semantic graph context for visible node highlights', () => {
        const model = modelFixture()
        const analyzerFileNode = model.detailByPackage.get('pkg/rag')?.nodes.find((node) => node.id === 'file:pkg/rag/analyzer.go')

        expect(analyzerFileNode).toBeDefined()
        expect(buildSearchHits(model, 'retriever', [analyzerFileNode!], 'fuzzy').has(analyzerFileNode!.id)).toBe(false)
        expect(buildSearchHits(model, 'retriever', [analyzerFileNode!], 'semantic').has(analyzerFileNode!.id)).toBe(true)
    })

    it('ranks related symbols through relation context in semantic mode', () => {
        const model = modelFixture()
        const results = buildSearchResults(model, 'assembler', getCardsLocale('zh'), 'semantic')

        expect(results.some((result) => result.label === 'Analyze')).toBe(true)
        expect(results.find((result) => result.label === 'Analyze')?.relevance).toBeGreaterThan(40)
    })

    it('projects hidden symbol semantic results back to their file card', () => {
        const model = modelFixture()
        const results = buildSearchResults(model, 'vector', getCardsLocale('zh'), 'semantic')

        expect(results[0]).toMatchObject({
            nodeId: 'file:pkg/rag/analyzer.go',
            label: 'CreateVectorIndex',
            detail: 'pkg/rag/analyzer.go · 聚合',
        })
    })

    it('builds the structural search projection behind one interface', () => {
        const model = modelFixture()
        const locale = getCardsLocale('zh')
        const detailSlice = model.detailByPackage.get('pkg/rag')!
        const projection = buildCardsSearchProjection({
            viewMode: 'structural',
            model,
            locale,
            query: ' assembler ',
            searchMode: 'semantic',
            activeLayerId: null,
            activePackageId: 'pkg/rag',
            graphSliceNodes: detailSlice.nodes,
            visibleNodes: detailSlice.nodes,
            knowledgeGraph: emptyKnowledgeGraph(),
            domainGraph: null,
        })

        expect(projection.normalizedQuery).toBe('assembler')
        expect(projection.results.some((result) => result.label === 'Analyze')).toBe(true)
        expect(projection.structuralHitIds.has('sym:sym:Analyze')).toBe(true)
        expect(projection.knowledgeHitIds.size).toBe(0)
        expect(projection.domainResults).toEqual([])
    })
})

function emptyKnowledgeGraph(): CardsKnowledgeGraph {
    return {
        nodes: [],
        edges: [],
        nodeById: new Map(),
        adjacencyByNode: new Map(),
        edgeIdsByNode: new Map(),
        communityIds: [],
        tour: [],
        stats: {
            nodes: 0,
            edges: 0,
            communities: 0,
        },
    }
}

function modelFixture(): CardsGraphModel {
    const analyze = symbol('sym:Analyze', 'Analyze', 'Method', 'pkg/rag/analyzer.go', 6, true)
    const prompt = symbol('sym:BuildRetrieverPrompt', 'BuildRetrieverPrompt', 'Function', 'pkg/rag/analyzer.go', 4, true)
    const hiddenVector = symbol('sym:CreateVectorIndex', 'CreateVectorIndex', 'Function', 'pkg/rag/analyzer.go', 2, false)
    const assembler = symbol('sym:NewContextAssembler', 'NewContextAssembler', 'Function', 'pkg/rag/context.go', 5, true)

    const relation: CardsRelation = {
        id: 'rel:Analyze:NewContextAssembler',
        source: analyze.id,
        target: assembler.id,
        sourceNodeId: analyze.nodeId,
        targetNodeId: assembler.nodeId,
        relType: 'CALLS',
        scope: 'cross-file',
        aggregated: false,
    }
    analyze.outgoing = [relation]
    assembler.incoming = [relation]

    const analyzerFile = file('pkg/rag/analyzer.go', 'analyzer.go', [analyze, prompt, hiddenVector])
    const contextFile = file('pkg/rag/context.go', 'context.go', [assembler])
    const pkg: CardsPackage = {
        id: 'pkg/rag',
        nodeId: 'pkg:pkg/rag',
        title: 'pkg/rag',
        color: '#d4a574',
        islandCount: 1,
        fileCount: 2,
        spread: 0.1,
        files: [analyzerFile, contextFile],
    }
    const layer: CardsLayer = {
        id: 'Shared Packages',
        nodeId: 'layer:Shared Packages',
        title: 'Shared Packages',
        color: '#d4a574',
        packageCount: 1,
        fileCount: 2,
        symbolCount: 4,
        packages: [pkg],
    }

    const nodes = [
        node(layer.nodeId, layer.title, 'package', layer.id, '1 packages · 2 files'),
        node(pkg.nodeId, pkg.title, 'package', pkg.title, '2 files · 4 symbols'),
        node(analyzerFile.nodeId, analyzerFile.name, 'file', analyzerFile.id, pkg.title),
        node(contextFile.nodeId, contextFile.name, 'file', contextFile.id, pkg.title),
        node(analyze.nodeId, analyze.name, 'symbol', analyze.kind, analyze.fileId),
        node(prompt.nodeId, prompt.name, 'symbol', prompt.kind, prompt.fileId),
        node(assembler.nodeId, assembler.name, 'symbol', assembler.kind, assembler.fileId),
    ]
    const nodeToSelection = new Map<string, CardsSelection>([
        [layer.nodeId, { kind: 'layer', id: layer.id, nodeId: layer.nodeId, layer }],
        [pkg.nodeId, { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg }],
        [analyzerFile.nodeId, { kind: 'file', id: analyzerFile.id, nodeId: analyzerFile.nodeId, file: analyzerFile, pkg }],
        [contextFile.nodeId, { kind: 'file', id: contextFile.id, nodeId: contextFile.nodeId, file: contextFile, pkg }],
        [analyze.nodeId, { kind: 'symbol', id: analyze.id, nodeId: analyze.nodeId, symbol: analyze, file: analyzerFile, pkg }],
        [prompt.nodeId, { kind: 'symbol', id: prompt.id, nodeId: prompt.nodeId, symbol: prompt, file: analyzerFile, pkg }],
        [assembler.nodeId, { kind: 'symbol', id: assembler.id, nodeId: assembler.nodeId, symbol: assembler, file: contextFile, pkg }],
    ])

    return {
        nodes,
        edges: [],
        overviewNodes: [nodes[0]],
        overviewEdges: [],
        packageOverviewByLayer: new Map([[layer.id, { nodes: [nodes[1]], edges: [] }]]),
        layerByPackage: new Map([[pkg.id, layer]]),
        detailByPackage: new Map([[pkg.id, { nodes: nodes.slice(2), edges: [] }]]),
        layers: [layer],
        packages: [pkg],
        files: [analyzerFile, contextFile],
        symbols: [analyze, prompt, hiddenVector, assembler],
        relations: [relation],
        nodeToSelection,
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 1,
            files: 2,
            symbols: 4,
            renderedSymbols: 3,
            hiddenSymbols: 1,
            relations: 1,
            renderedRelations: 1,
        },
        issues: [],
    }
}

function symbol(id: string, name: string, kind: string, fileId: string, degree: number, rendered: boolean): CardsSymbol {
    return {
        id,
        nodeId: `sym:${id}`,
        fileId,
        name,
        kind,
        loc: 12,
        degree,
        rendered,
        incoming: [],
        outgoing: [],
    }
}

function file(id: string, name: string, symbols: CardsSymbol[]): CardsFile {
    return {
        id,
        nodeId: `file:${id}`,
        name,
        packageId: 'pkg/rag',
        color: '#d4a574',
        loc: symbols.reduce((sum, item) => sum + item.loc, 0),
        symbolCount: symbols.length,
        renderedSymbolCount: symbols.filter((item) => item.rendered).length,
        hiddenSymbolCount: symbols.filter((item) => !item.rendered).length,
        symbols,
    }
}

function node(id: string, label: string, kind: CardsFlowNode['data']['kind'], subtitle: string, detail: string): CardsFlowNode {
    return {
        id,
        position: { x: 0, y: 0 },
        data: {
            kind,
            label,
            subtitle,
            detail,
            accent: '#d4a574',
            metric: '',
        },
    }
}
