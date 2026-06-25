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
import { buildCardsChatContext, buildCardsChatContextPrompt } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsChatContext'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('ua cards chat context', () => {
    it('builds query context from semantic search and one-hop relations', () => {
        const model = modelFixture()
        const context = buildCardsChatContext(model, 'assembler', getCardsLocale('zh'), 'semantic')

        expect(context.directResults.map((result) => result.label)).toContain('NewContextAssembler')
        expect(context.relevantSelections.some((selection) => selection.kind === 'symbol' && selection.symbol.name === 'Analyze')).toBe(true)
        expect(context.relevantLayers.map((layer) => layer.title)).toContain('Shared Packages')
        expect(context.relevantRelations).toHaveLength(1)
    })

    it('formats a markdown prompt for LLM chat context', () => {
        const prompt = buildCardsChatContextPrompt(modelFixture(), 'assembler', getCardsLocale('zh'), 'semantic')

        expect(prompt).toContain('# 查询上下文: assembler')
        expect(prompt).toContain('## 直接命中')
        expect(prompt).toContain('NewContextAssembler')
        expect(prompt).toContain('## 相关组件')
        expect(prompt).toContain('Analyze')
        expect(prompt).toContain('Analyze (pkg/rag/analyzer.go) --[CALLS]--> NewContextAssembler (pkg/rag/context.go)')
        expect(prompt).toContain('## 使用要求')
    })
})

function modelFixture(): CardsGraphModel {
    const analyze = symbol('sym:Analyze', 'Analyze', 'Method', 'pkg/rag/analyzer.go', 6)
    const assembler = symbol('sym:NewContextAssembler', 'NewContextAssembler', 'Function', 'pkg/rag/context.go', 5)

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

    const analyzerFile = file('pkg/rag/analyzer.go', 'analyzer.go', [analyze])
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
        symbolCount: 2,
        packages: [pkg],
    }
    const nodes = [
        node(layer.nodeId, layer.title, 'package', layer.id, '1 packages · 2 files'),
        node(pkg.nodeId, pkg.title, 'package', pkg.title, '2 files · 2 symbols'),
        node(analyzerFile.nodeId, analyzerFile.name, 'file', analyzerFile.id, pkg.title),
        node(contextFile.nodeId, contextFile.name, 'file', contextFile.id, pkg.title),
        node(analyze.nodeId, analyze.name, 'symbol', analyze.kind, analyze.fileId),
        node(assembler.nodeId, assembler.name, 'symbol', assembler.kind, assembler.fileId),
    ]
    const nodeToSelection = new Map<string, CardsSelection>([
        [layer.nodeId, { kind: 'layer', id: layer.id, nodeId: layer.nodeId, layer }],
        [pkg.nodeId, { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg }],
        [analyzerFile.nodeId, { kind: 'file', id: analyzerFile.id, nodeId: analyzerFile.nodeId, file: analyzerFile, pkg }],
        [contextFile.nodeId, { kind: 'file', id: contextFile.id, nodeId: contextFile.nodeId, file: contextFile, pkg }],
        [analyze.nodeId, { kind: 'symbol', id: analyze.id, nodeId: analyze.nodeId, symbol: analyze, file: analyzerFile, pkg }],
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
        symbols: [analyze, assembler],
        relations: [relation],
        nodeToSelection,
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 1,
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

function symbol(id: string, name: string, kind: string, fileId: string, degree: number): CardsSymbol {
    return {
        id,
        nodeId: `sym:${id}`,
        fileId,
        name,
        kind,
        loc: 12,
        degree,
        rendered: true,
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
        renderedSymbolCount: symbols.length,
        hiddenSymbolCount: 0,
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
