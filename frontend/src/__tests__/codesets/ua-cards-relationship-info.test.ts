import { describe, expect, it } from 'vitest'

import { buildCardsRelationshipInfo } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsRelationshipInfo'
import type {
    CardsFile,
    CardsFlowEdge,
    CardsGraphModel,
    CardsPackage,
    CardsRelation,
    CardsSelection,
    CardsSymbol,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from './helpers/cardsLocale'

describe('buildCardsRelationshipInfo', () => {
    it('keeps symbol one-hop relation direction, labels, and entity paths', () => {
        const model = createRelationshipModel()
        const info = buildCardsRelationshipInfo(model.symbolSelection, model, getCardsLocale('zh'))

        expect(info.counts).toMatchObject({
            total: 3,
            outgoing: 2,
            incoming: 1,
            internal: 0,
            coupling: 3,
        })
        expect(info.groups.map((group) => `${group.directionLabel}:${group.relType}`)).toEqual([
            '出边:CALLS',
            '出边:IMPORTS',
            '入边:REFERENCES',
        ])
        expect(info.rows[0].relatedLabel).toBe('Build')
        expect(info.rows[0].entityPath).toContain('Analyze @ pkg/rag/context.ts L10-L18')
    })

    it('projects package relationships from child symbol facts instead of only package node edges', () => {
        const model = createRelationshipModel()
        const info = buildCardsRelationshipInfo(model.packageSelection, model, getCardsLocale('zh'))

        expect(info.counts).toMatchObject({
            total: 4,
            outgoing: 2,
            incoming: 0,
            internal: 2,
            coupling: 2,
        })
        expect(info.metrics).toContainEqual({ label: '耦合性', value: 2 })
        expect(info.rows.map((row) => row.relType)).toEqual(['IMPORTS', 'IMPORTS', 'CALLS', 'REFERENCES'])
        expect(info.rows.find((row) => row.direction === 'internal')?.directionLabel).toBe('内部')
    })

    it('projects file relationships through symbols and keeps clickable fallback nodes', () => {
        const model = createRelationshipModel()
        const info = buildCardsRelationshipInfo(model.fileSelection, model, getCardsLocale('en'))

        expect(info.counts.total).toBe(3)
        expect(info.counts.internal).toBe(2)
        expect(info.counts.coupling).toBe(1)
        expect(info.rows.find((row) => row.relType === 'IMPORTS')?.relatedNodeId).toBe('symbol:BuildPrompt')
        expect(info.groups.map((group) => `${group.directionLabel}:${group.relType}`)).toContain('Internal:CALLS')
    })
})

type RelationshipModel = CardsGraphModel & {
    packageSelection: Extract<CardsSelection, { kind: 'package' }>
    fileSelection: Extract<CardsSelection, { kind: 'file' }>
    symbolSelection: Extract<CardsSelection, { kind: 'symbol' }>
}

function createRelationshipModel(): RelationshipModel {
    const callsRelation = relationFixture('Analyze', 'Build', 'symbol:Analyze', 'symbol:Build', 'CALLS')
    const referencesRelation = relationFixture('Bootstrap', 'Analyze', 'symbol:Bootstrap', 'symbol:Analyze', 'REFERENCES')
    const importsRelation = relationFixture('Analyze', 'BuildPrompt', 'symbol:Analyze', 'symbol:BuildPrompt', 'IMPORTS', 'cross-package')

    const analyze = symbolFixture('Analyze', 'pkg/rag/context.ts', 'symbol:Analyze', 10, 18, [referencesRelation], [callsRelation, importsRelation])
    const build = symbolFixture('Build', 'pkg/rag/context.ts', 'symbol:Build', 24, 29, [callsRelation], [])
    const bootstrap = symbolFixture('Bootstrap', 'pkg/rag/context.ts', 'symbol:Bootstrap', 31, 37, [], [referencesRelation])
    const buildPrompt = symbolFixture('BuildPrompt', 'pkg/prompt/prompt.ts', 'symbol:BuildPrompt', 8, 14, [importsRelation], [])

    const ragFile = fileFixture('pkg/rag/context.ts', 'pkg/rag', [analyze, build, bootstrap])
    const promptFile = fileFixture('pkg/prompt/prompt.ts', 'pkg/prompt', [buildPrompt])
    const ragPackage = packageFixture('pkg/rag', [ragFile])
    const promptPackage = packageFixture('pkg/prompt', [promptFile])

    const packageSelection: Extract<CardsSelection, { kind: 'package' }> = {
        kind: 'package',
        id: ragPackage.id,
        nodeId: ragPackage.nodeId,
        pkg: ragPackage,
    }
    const promptPackageSelection: Extract<CardsSelection, { kind: 'package' }> = {
        kind: 'package',
        id: promptPackage.id,
        nodeId: promptPackage.nodeId,
        pkg: promptPackage,
    }
    const fileSelection: Extract<CardsSelection, { kind: 'file' }> = {
        kind: 'file',
        id: ragFile.id,
        nodeId: ragFile.nodeId,
        file: ragFile,
        pkg: ragPackage,
    }
    const symbolSelection: Extract<CardsSelection, { kind: 'symbol' }> = {
        kind: 'symbol',
        id: analyze.id,
        nodeId: analyze.nodeId,
        symbol: analyze,
        file: ragFile,
        pkg: ragPackage,
    }
    const nodeToSelection = new Map<string, CardsSelection>([
        [ragPackage.nodeId, packageSelection],
        [promptPackage.nodeId, promptPackageSelection],
        [ragFile.nodeId, fileSelection],
        [promptFile.nodeId, { kind: 'file', id: promptFile.id, nodeId: promptFile.nodeId, file: promptFile, pkg: promptPackage }],
        [analyze.nodeId, symbolSelection],
        [build.nodeId, { kind: 'symbol', id: build.id, nodeId: build.nodeId, symbol: build, file: ragFile, pkg: ragPackage }],
        [bootstrap.nodeId, { kind: 'symbol', id: bootstrap.id, nodeId: bootstrap.nodeId, symbol: bootstrap, file: ragFile, pkg: ragPackage }],
        [buildPrompt.nodeId, { kind: 'symbol', id: buildPrompt.id, nodeId: buildPrompt.nodeId, symbol: buildPrompt, file: promptFile, pkg: promptPackage }],
    ])

    const dependencyEdge: CardsFlowEdge = {
        id: 'pkg-dep:pkg/rag->pkg/prompt',
        source: ragPackage.nodeId,
        target: promptPackage.nodeId,
        data: {
            kind: 'dependency',
            relType: 'IMPORTS',
            sourceEntity: ragPackage.id,
            targetEntity: promptPackage.id,
            count: 2,
        },
    }

    return {
        nodes: [],
        edges: [dependencyEdge],
        overviewNodes: [],
        overviewEdges: [dependencyEdge],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map(),
        detailByPackage: new Map(),
        layers: [],
        packages: [ragPackage, promptPackage],
        files: [ragFile, promptFile],
        symbols: [analyze, build, bootstrap, buildPrompt],
        relations: [callsRelation, referencesRelation, importsRelation],
        nodeToSelection,
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 2,
            files: 2,
            symbols: 4,
            renderedSymbols: 4,
            hiddenSymbols: 0,
            relations: 3,
            renderedRelations: 3,
        },
        issues: [],
        packageSelection,
        fileSelection,
        symbolSelection,
    }
}

function relationFixture(
    source: string,
    target: string,
    sourceNodeId: string,
    targetNodeId: string,
    relType: string,
    scope = 'symbol',
): CardsRelation {
    return {
        id: `rel:${source}->${target}:${relType}`,
        source,
        target,
        sourceNodeId,
        targetNodeId,
        relType,
        scope,
        aggregated: false,
    }
}

function symbolFixture(
    name: string,
    fileId: string,
    nodeId: string,
    startLine: number,
    endLine: number,
    incoming: CardsRelation[],
    outgoing: CardsRelation[],
): CardsSymbol {
    return {
        id: name,
        nodeId,
        fileId,
        name,
        kind: 'Function',
        loc: endLine - startLine + 1,
        degree: incoming.length + outgoing.length,
        startLine,
        endLine,
        rendered: true,
        incoming,
        outgoing,
    }
}

function fileFixture(id: string, packageId: string, symbols: CardsSymbol[]): CardsFile {
    return {
        id,
        nodeId: `file:${id}`,
        name: id.split('/').at(-1) ?? id,
        packageId,
        color: '#d4a574',
        loc: symbols.reduce((sum, symbol) => sum + symbol.loc, 0),
        symbolCount: symbols.length,
        renderedSymbolCount: symbols.length,
        hiddenSymbolCount: 0,
        symbols,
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
