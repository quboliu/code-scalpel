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
    buildCardsDiffAnalysisMarkdown,
    buildCardsDiffOverlay,
    buildCardsDiffToggleState,
    parseCardsDiffFilesFromSearch,
    parseCardsDiffFilesText,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDiffOverlay'
import { getCardsLocale } from './helpers/cardsLocale'

describe('ua cards diff overlay', () => {
    it('parses query diff files before local storage and normalizes paths', () => {
        expect(parseCardsDiffFilesFromSearch(
            '?view=cards&diffFiles=/repo/source/pkg/rag/context.go,./pkg/api/server.go',
            'pkg/ignored.go',
        )).toEqual(['pkg/rag/context.go', 'pkg/api/server.go'])
    })

    it('parses local storage JSON when query has no diff files', () => {
        expect(parseCardsDiffFilesFromSearch(
            '?view=cards',
            '["./pkg/rag/context.go","pkg/rag/context.go","pkg/api/server.go"]',
        )).toEqual(['pkg/rag/context.go', 'pkg/api/server.go'])
    })

    it('parses editable diff source text with mixed separators and de-duplication', () => {
        expect(parseCardsDiffFilesText(`
            ./pkg/rag/context.go
            pkg/api/server.go; /pkg/rag/context.go, pkg/agent/tool.go
        `)).toEqual(['pkg/rag/context.go', 'pkg/api/server.go', 'pkg/agent/tool.go'])
    })

    it('builds stable diff toggle state from counts', () => {
        expect(buildCardsDiffToggleState({
            diffMode: true,
            changedCount: 0,
            affectedCount: 5,
        })).toEqual({
            hasDiff: false,
            overlayActive: false,
            changedCount: 0,
            affectedCount: 5,
        })
        expect(buildCardsDiffToggleState({
            diffMode: true,
            changedCount: 2,
            affectedCount: 5,
        })).toEqual({
            hasDiff: true,
            overlayActive: true,
            changedCount: 2,
            affectedCount: 5,
        })
    })

    it('marks changed files, visible symbols, ancestors, and one-hop affected endpoints', () => {
        const model = modelFixture()
        const overlay = buildCardsDiffOverlay(model, ['repo/source/pkg/rag/context.go'])

        expect(overlay.unmappedFiles).toEqual([])
        expect(overlay.mappedFiles.map((file) => file.id)).toEqual(['pkg/rag/context.go'])
        expect(overlay.changedNodeIds.has('file:pkg/rag/context.go')).toBe(true)
        expect(overlay.changedNodeIds.has('sym:NewContextAssembler')).toBe(true)
        expect(overlay.changedNodeIds.has('sym:hiddenContextHelper')).toBe(false)
        expect(overlay.changedNodeIds.has('pkg:pkg/rag')).toBe(true)
        expect(overlay.changedNodeIds.has('layer:Shared Packages')).toBe(true)
        expect(overlay.affectedNodeIds.has('sym:Analyze')).toBe(true)
        expect(overlay.affectedNodeIds.has('file:pkg/rag/analyzer.go')).toBe(true)
        expect(overlay.affectedNodeIds.has('pkg:pkg/rag')).toBe(false)
        expect(overlay.impactedRelationIds).toEqual(new Set([
            'rel:Analyze:NewContextAssembler',
            'rel:hiddenContextHelper:Analyze',
        ]))
    })

    it('reports unmapped files without enabling false changed nodes', () => {
        const overlay = buildCardsDiffOverlay(modelFixture(), ['pkg/rag/missing.go'])

        expect(overlay.unmappedFiles).toEqual(['pkg/rag/missing.go'])
        expect(overlay.changedNodeIds.size).toBe(0)
        expect(overlay.affectedNodeIds.size).toBe(0)
        expect(overlay.impactedRelationIds.size).toBe(0)
    })

    it('formats diff impact analysis markdown', () => {
        const model = modelFixture()
        const overlay = buildCardsDiffOverlay(model, ['pkg/rag/context.go', 'pkg/rag/missing.go'])
        const markdown = buildCardsDiffAnalysisMarkdown(model, overlay, getCardsLocale('zh'), '2026-06-18T22:02:00.000Z')

        expect(markdown).toContain('# 差异影响分析')
        expect(markdown).toContain('## 变更组件')
        expect(markdown).toContain('context.go')
        expect(markdown).toContain('## 受影响组件')
        expect(markdown).toContain('Analyze')
        expect(markdown).toContain('## 相关关系路径')
        expect(markdown).toContain('hiddenContextHelper')
        expect(markdown).toContain('--[CALLS]-->')
        expect(markdown).toContain('## 未映射文件')
        expect(markdown).toContain('pkg/rag/missing.go')
        expect(markdown).toContain('## 风险评估')
    })
})

function modelFixture(): CardsGraphModel {
    const analyze = symbol('Analyze', 'Analyze', 'Method', 'pkg/rag/analyzer.go', true)
    const assembler = symbol('NewContextAssembler', 'NewContextAssembler', 'Function', 'pkg/rag/context.go', true)
    const hiddenContextHelper = symbol('hiddenContextHelper', 'hiddenContextHelper', 'Function', 'pkg/rag/context.go', false)

    const analyzerFile = file('pkg/rag/analyzer.go', 'analyzer.go', [analyze])
    const contextFile = file('pkg/rag/context.go', 'context.go', [assembler, hiddenContextHelper])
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
        symbolCount: 3,
        packages: [pkg],
    }

    const relationOne: CardsRelation = {
        id: 'rel:Analyze:NewContextAssembler',
        source: analyze.id,
        target: assembler.id,
        sourceNodeId: analyze.nodeId,
        targetNodeId: assembler.nodeId,
        relType: 'CALLS',
        scope: 'cross-file',
        aggregated: false,
    }
    const relationTwo: CardsRelation = {
        id: 'rel:hiddenContextHelper:Analyze',
        source: hiddenContextHelper.id,
        target: analyze.id,
        sourceNodeId: contextFile.nodeId,
        targetNodeId: analyze.nodeId,
        relType: 'CALLS',
        scope: 'cross-file',
        aggregated: true,
    }
    analyze.incoming = [relationOne, relationTwo]
    assembler.outgoing = []
    assembler.incoming = [relationOne]
    hiddenContextHelper.outgoing = [relationTwo]

    const nodes = [
        node(layer.nodeId, layer.title, 'package', layer.id, '1 packages · 2 files'),
        node(pkg.nodeId, pkg.title, 'package', pkg.title, '2 files · 3 symbols'),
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
        symbols: [analyze, assembler, hiddenContextHelper],
        relations: [relationOne, relationTwo],
        nodeToSelection,
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 1,
            files: 2,
            symbols: 3,
            renderedSymbols: 2,
            hiddenSymbols: 1,
            relations: 2,
            renderedRelations: 2,
        },
        issues: [],
    }
}

function symbol(name: string, label: string, kind: string, fileId: string, rendered: boolean): CardsSymbol {
    return {
        id: `sym:${name}`,
        nodeId: `sym:${name}`,
        fileId,
        name: label,
        kind,
        loc: 12,
        degree: 3,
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
