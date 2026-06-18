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
import { buildCardsExplainPrompt } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsExplainContext'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('buildCardsExplainPrompt', () => {
    it('builds a package deep-dive prompt with cohesion, children, and relationships', () => {
        const model = modelFixture()
        const selection = model.nodeToSelection.get('pkg:pkg/rag')
        expect(selection).toBeDefined()

        const prompt = buildCardsExplainPrompt(model, selection!, getCardsLocale('zh'))

        expect(prompt).toContain('# 深度解释: pkg/rag')
        expect(prompt).toContain('内聚性')
        expect(prompt).toContain('## 内部组件')
        expect(prompt).toContain('context.go')
        expect(prompt).toContain('## 关系路径')
        expect(prompt).toContain('Analyze (context.go) --[CALLS]--> NewContextAssembler (assembler.go)')
    })

    it('builds a file prompt with defined symbols and connected components', () => {
        const model = modelFixture()
        const selection = model.nodeToSelection.get('file:pkg/rag/context.go')
        expect(selection).toBeDefined()

        const prompt = buildCardsExplainPrompt(model, selection!, getCardsLocale('zh'))

        expect(prompt).toContain('# 深度解释: context.go')
        expect(prompt).toContain('`pkg/rag/context.go`')
        expect(prompt).toContain('Analyze')
        expect(prompt).toContain('## 关联组件')
        expect(prompt).toContain('NewContextAssembler')
    })

    it('builds a symbol prompt with one-hop relation instructions', () => {
        const model = modelFixture()
        const selection = model.nodeToSelection.get('sym:Analyze')
        expect(selection).toBeDefined()

        const prompt = buildCardsExplainPrompt(model, selection!, getCardsLocale('en'))

        expect(prompt).toContain('# Deep Dive: Analyze')
        expect(prompt).toContain('Relationship Paths')
        expect(prompt).toContain('Analyze (context.go) --[CALLS]--> NewContextAssembler (assembler.go)')
        expect(prompt).toContain('Explain the meaning and potential impact of each relationship path.')
    })
})

function modelFixture(): CardsGraphModel {
    const contextFile = fileFixture('pkg/rag/context.go', 'pkg/rag')
    const assemblerFile = fileFixture('pkg/rag/assembler.go', 'pkg/rag')
    const analyze = symbolFixture('Analyze', contextFile.id, 'sym:Analyze', 12, 24)
    const newContextAssembler = symbolFixture('NewContextAssembler', assemblerFile.id, 'sym:NewContextAssembler', 8, 18)
    contextFile.symbols = [analyze]
    contextFile.symbolCount = 1
    contextFile.renderedSymbolCount = 1
    contextFile.loc = analyze.loc
    assemblerFile.symbols = [newContextAssembler]
    assemblerFile.symbolCount = 1
    assemblerFile.renderedSymbolCount = 1
    assemblerFile.loc = newContextAssembler.loc

    const pkg = packageFixture('pkg/rag', [contextFile, assemblerFile])
    const layer = layerFixture('Runtime rag', [pkg])
    const relation: CardsRelation = {
        id: 'rel:calls',
        source: analyze.id,
        target: newContextAssembler.id,
        sourceNodeId: analyze.nodeId,
        targetNodeId: newContextAssembler.nodeId,
        relType: 'CALLS',
        scope: 'runtime assembly',
        aggregated: false,
    }
    analyze.outgoing = [relation]
    analyze.degree = 1
    newContextAssembler.incoming = [relation]
    newContextAssembler.degree = 1

    const nodeToSelection = new Map<string, CardsSelection>([
        [layer.nodeId, { kind: 'layer', id: layer.id, nodeId: layer.nodeId, layer }],
        [pkg.nodeId, { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg }],
        [contextFile.nodeId, { kind: 'file', id: contextFile.id, nodeId: contextFile.nodeId, file: contextFile, pkg }],
        [assemblerFile.nodeId, { kind: 'file', id: assemblerFile.id, nodeId: assemblerFile.nodeId, file: assemblerFile, pkg }],
        [analyze.nodeId, { kind: 'symbol', id: analyze.id, nodeId: analyze.nodeId, symbol: analyze, file: contextFile, pkg }],
        [newContextAssembler.nodeId, { kind: 'symbol', id: newContextAssembler.id, nodeId: newContextAssembler.nodeId, symbol: newContextAssembler, file: assemblerFile, pkg }],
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
        files: [contextFile, assemblerFile],
        symbols: [analyze, newContextAssembler],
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

function layerFixture(id: string, packages: CardsPackage[]): CardsLayer {
    return {
        id,
        nodeId: `layer:${id}`,
        title: id,
        color: '#5ba6c9',
        packageCount: packages.length,
        fileCount: packages.reduce((sum, pkg) => sum + pkg.files.length, 0),
        symbolCount: packages.reduce((sum, pkg) => sum + pkg.files.reduce((fileSum, file) => fileSum + file.symbolCount, 0), 0),
        packages,
    }
}

function packageFixture(id: string, files: CardsFile[]): CardsPackage {
    return {
        id,
        nodeId: `pkg:${id}`,
        title: id,
        color: '#d4a574',
        islandCount: 1,
        fileCount: files.length,
        spread: 0.2,
        files,
    }
}

function fileFixture(id: string, packageId: string): CardsFile {
    return {
        id,
        nodeId: `file:${id}`,
        name: id.split('/').at(-1) ?? id,
        packageId,
        color: '#d4a574',
        loc: 0,
        symbolCount: 0,
        renderedSymbolCount: 0,
        hiddenSymbolCount: 0,
        symbols: [],
    }
}

function symbolFixture(name: string, fileId: string, nodeId: string, startLine: number, endLine: number): CardsSymbol {
    return {
        id: nodeId,
        nodeId,
        fileId,
        name,
        kind: 'Method',
        loc: endLine - startLine + 1,
        degree: 0,
        startLine,
        endLine,
        rendered: true,
        incoming: [],
        outgoing: [],
    }
}
