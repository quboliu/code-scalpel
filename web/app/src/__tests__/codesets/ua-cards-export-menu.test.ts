import { describe, expect, it } from 'vitest'

import {
    buildCardsCleanSvg,
    buildCardsCurrentGraphExport,
    buildCardsEdgesCsv,
    buildCardsNodesCsv,
    buildCardsOnboardingGuideMarkdown,
    buildCardsOverviewExport,
    buildCardsVisibleGraph,
    rowsToCsv,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsExportPayloads'
import type { CardsFlowEdge, CardsFlowNode, CardsGraphModel } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('cardsExportPayloads', () => {
    it('escapes CSV values', () => {
        expect(rowsToCsv([['name', 'path'], ['A "quote"', 'pkg/foo,bar.ts']])).toBe('name,path\n"A ""quote""","pkg/foo,bar.ts"\n')
    })

    it('builds overview and model CSV exports', () => {
        const model = fixtureModel()

        expect(buildCardsOverviewExport(model, '2026-06-18T00:00:00.000Z')).toMatchObject({
            exportedAt: '2026-06-18T00:00:00.000Z',
            stats: { packages: 1, files: 1, symbols: 1 },
            layers: [{ id: 'layer-runtime', nodeId: 'layer-node', packages: 1, files: 1, symbols: 1 }],
            packages: [{ id: 'pkg-runtime', nodeId: 'pkg-node', title: 'Runtime', files: 1, symbols: 1 }],
        })
        expect(buildCardsNodesCsv(model)).toContain('symbol,symbol-analyze,symbol-node,Analyze,pkg-runtime,file-analyzer,method,12,3')
        expect(buildCardsEdgesCsv(model)).toContain('rel-1,file-node,symbol-node,file-analyzer,symbol-analyze,calls,,false')
    })

    it('builds a UA-style onboarding guide markdown export', () => {
        const guide = buildCardsOnboardingGuideMarkdown(
            fixtureModel(),
            getCardsLocale('zh'),
            '2026-06-18T00:00:00.000Z',
        )

        expect(guide).toContain('# 项目导读')
        expect(guide).toContain('## 架构层')
        expect(guide).toContain('### 1. Runtime')
        expect(guide).toContain('## 推荐导览')
        expect(guide).toContain('## 文件地图')
        expect(guide).toContain('`file-analyzer`')
        expect(guide).toContain('## 复杂度热点')
        expect(guide).toContain('Analyze')
        expect(guide).toContain('## 关系摘要')
        expect(guide).toContain('--[calls]-->')
    })

    it('builds a sanitized current graph JSON export', () => {
        const graph = buildCardsCurrentGraphExport(
            fixtureModel(),
            fixtureNodesWithHidden(),
            fixtureEdgesWithHidden(),
            { x: 10, y: 20, zoom: 0.75 },
            '2026-06-18T00:00:00.000Z',
        )

        expect(graph.viewport).toEqual({ x: 10, y: 20, zoom: 0.75 })
        expect(graph.nodes.map((node) => node.id)).toEqual(['pkg-node', 'file-node'])
        expect(graph.edges.map((edge) => edge.id)).toEqual(['edge-1'])
        expect(graph.nodes[0]).toEqual({
            id: 'pkg-node',
            type: 'cardsNode',
            position: { x: 0, y: 0 },
            width: 240,
            height: 120,
            data: {
                kind: 'package',
                label: 'Runtime <core>',
                subtitle: 'Runtime package',
                detail: '1 file',
                accent: '#33aaff',
                metric: '1 file',
                mutedMetric: null,
                eyebrow: null,
            },
        })
        expect(graph.edges[0].data).toEqual({
            kind: 'relation',
            relType: 'calls',
            scope: null,
            sourceEntity: 'pkg-runtime',
            targetEntity: 'file-analyzer',
        })
    })

    it('normalizes current graph exports to visible nodes and valid visible edges', () => {
        const visibleGraph = buildCardsVisibleGraph(fixtureNodesWithHidden(), fixtureEdgesWithHidden())

        expect(visibleGraph.nodes.map((node) => node.id)).toEqual(['pkg-node', 'file-node'])
        expect(visibleGraph.edges.map((edge) => edge.id)).toEqual(['edge-1'])
    })

    it('builds clean SVG with escaped labels and curved edges', () => {
        const svg = buildCardsCleanSvg(fixtureNodesWithHidden(), fixtureEdgesWithHidden())

        expect(svg).not.toBeNull()
        expect(svg?.width).toBeGreaterThan(300)
        expect(svg?.height).toBeGreaterThan(170)
        expect(svg?.svgContent).toContain('<path d="M')
        expect(svg?.svgContent).toContain('Runtime &lt;core&gt;')
        expect(svg?.svgContent).not.toContain('Hidden dependency')
        expect(svg?.svgContent).toContain('stroke="#33aaff"')
    })

    it('returns null for clean SVG when the current graph has no visible nodes', () => {
        expect(buildCardsCleanSvg(fixtureNodes().map((node) => ({ ...node, hidden: true })), fixtureEdges())).toBeNull()
    })
})

function fixtureModel(): CardsGraphModel {
    const relation = {
        id: 'rel-1',
        source: 'file-analyzer',
        target: 'symbol-analyze',
        sourceNodeId: 'file-node',
        targetNodeId: 'symbol-node',
        relType: 'calls',
        aggregated: false,
    }
    const symbol = {
        id: 'symbol-analyze',
        nodeId: 'symbol-node',
        fileId: 'file-analyzer',
        name: 'Analyze',
        kind: 'method',
        loc: 12,
        degree: 3,
        rendered: true,
        incoming: [relation],
        outgoing: [],
    }
    const file = {
        id: 'file-analyzer',
        nodeId: 'file-node',
        name: 'analyzer.ts',
        packageId: 'pkg-runtime',
        color: '#33aaff',
        loc: 120,
        symbolCount: 1,
        renderedSymbolCount: 1,
        hiddenSymbolCount: 0,
        symbols: [symbol],
    }
    const pkg = {
        id: 'pkg-runtime',
        nodeId: 'pkg-node',
        title: 'Runtime',
        color: '#33aaff',
        islandCount: 1,
        fileCount: 1,
        spread: 0,
        files: [file],
    }
    const layer = {
        id: 'layer-runtime',
        nodeId: 'layer-node',
        title: 'Runtime',
        color: '#33aaff',
        packageCount: 1,
        fileCount: 1,
        symbolCount: 1,
        packages: [pkg],
    }

    return {
        nodes: fixtureNodes(),
        edges: fixtureEdges(),
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map(),
        detailByPackage: new Map(),
        layers: [layer],
        packages: [pkg],
        files: [file],
        symbols: [symbol],
        relations: [relation],
        nodeToSelection: new Map(),
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 1,
            files: 1,
            symbols: 1,
            renderedSymbols: 1,
            hiddenSymbols: 0,
            relations: 1,
            renderedRelations: 1,
        },
        issues: [],
    }
}

function fixtureNodes(): CardsFlowNode[] {
    return [
        {
            id: 'pkg-node',
            type: 'cardsNode',
            position: { x: 0, y: 0 },
            width: 240,
            height: 120,
            data: {
                kind: 'package',
                label: 'Runtime <core>',
                subtitle: 'Runtime package',
                detail: '1 file',
                accent: '#33aaff',
                metric: '1 file',
            },
        },
        {
            id: 'file-node',
            type: 'cardsNode',
            position: { x: 360, y: 80 },
            width: 220,
            height: 112,
            data: {
                kind: 'file',
                label: 'analyzer.ts',
                subtitle: 'Runtime',
                detail: '120 loc',
                accent: '#d4a574',
                metric: '1 symbol',
            },
        },
    ]
}

function fixtureNodesWithHidden(): CardsFlowNode[] {
    return [
        ...fixtureNodes(),
        {
            id: 'hidden-node',
            type: 'cardsNode',
            hidden: true,
            position: { x: 720, y: 120 },
            width: 220,
            height: 112,
            data: {
                kind: 'file',
                label: 'Hidden dependency',
                subtitle: 'Filtered',
                detail: 'hidden',
                accent: '#999999',
                metric: 'hidden',
            },
        },
    ]
}

function fixtureEdges(): CardsFlowEdge[] {
    return [
        {
            id: 'edge-1',
            source: 'pkg-node',
            target: 'file-node',
            type: 'smoothstep',
            data: {
                kind: 'relation',
                relType: 'calls',
                sourceEntity: 'pkg-runtime',
                targetEntity: 'file-analyzer',
            },
        },
    ]
}

function fixtureEdgesWithHidden(): CardsFlowEdge[] {
    return [
        ...fixtureEdges(),
        {
            id: 'edge-hidden-target',
            source: 'pkg-node',
            target: 'hidden-node',
            type: 'smoothstep',
            data: {
                kind: 'relation',
                relType: 'calls',
                sourceEntity: 'pkg-runtime',
                targetEntity: 'hidden-dependency',
            },
        },
        {
            id: 'edge-hidden-flag',
            source: 'pkg-node',
            target: 'file-node',
            type: 'smoothstep',
            hidden: true,
            data: {
                kind: 'relation',
                relType: 'calls',
                sourceEntity: 'pkg-runtime',
                targetEntity: 'file-analyzer',
            },
        },
    ]
}
