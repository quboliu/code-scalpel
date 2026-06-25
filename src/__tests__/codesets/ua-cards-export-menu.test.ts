import { describe, expect, it } from 'vitest'

import {
    buildCardsActiveGraphExport,
    buildCardsActiveGraphSvg,
    buildCardsCleanSvg,
    buildCardsCurrentGraphExport,
    buildCardsDomainGraphExport,
    buildCardsEdgesCsv,
    buildCardsKnowledgeGraphExport,
    buildCardsNodesCsv,
    buildCardsOnboardingGuideMarkdown,
    buildCardsOverviewExport,
    buildCardsVisibleGraph,
    rowsToCsv,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsExportPayloads'
import type { CardsFlowEdge, CardsFlowNode, CardsGraphModel } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { createCardsDomainGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainGraph'
import { createCardsKnowledgeGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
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
        expect(guide).toContain('| Active source | structural |')
    })

    it('builds a sanitized current graph JSON export', () => {
        const graph = buildCardsCurrentGraphExport(
            fixtureModel(),
            fixtureNodesWithHidden(),
            fixtureEdgesWithHidden(),
            { x: 10, y: 20, zoom: 0.75 },
            '2026-06-18T00:00:00.000Z',
        )

        expect(graph.exportSource).toBe('structural')
        expect(graph.exportScope).toBe('current-visible-graph')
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

    it('builds a UA KnowledgeGraph JSON export without runtime indexes', () => {
        const graph = createCardsKnowledgeGraph([
            {
                id: 'knowledge:file',
                sourceNodeId: 'file-node',
                kind: 'article',
                label: 'analyzer.ts',
                subtitle: 'Runtime',
                detail: 'File summary',
                communityId: 'runtime',
                layerId: 'Runtime',
                color: '#7ba4c9',
                degree: 1,
                inDegree: 0,
                outDegree: 1,
                radius: 24,
                meta: { path: 'pkg/analyzer.ts' },
                tags: ['go'],
            },
            {
                id: 'knowledge:symbol',
                sourceNodeId: 'symbol-node',
                kind: 'entity',
                label: 'Analyze',
                subtitle: 'method',
                detail: 'Symbol summary',
                communityId: 'runtime',
                fileId: 'file-analyzer',
                symbolId: 'symbol-analyze',
                color: '#d4a574',
                degree: 1,
                inDegree: 1,
                outDegree: 0,
                radius: 22,
            },
        ], [
            {
                id: 'knowledge:mentions',
                source: 'knowledge:file',
                target: 'knowledge:symbol',
                type: 'mentions',
                relType: 'CALLS',
                label: 'mentions',
                weight: 1,
                directed: true,
                visual: { stroke: '#d4a574', strokeWidth: 1, opacity: 0.5 },
            },
        ], [{
            order: 1,
            title: 'Runtime tour',
            description: 'Read the runtime path.',
            nodeIds: ['knowledge:file', 'knowledge:symbol'],
            languageLesson: 'Follow the call chain.',
        }])

        const exported = buildCardsKnowledgeGraphExport(graph, '2026-06-18T00:00:00.000Z')

        expect(exported).toMatchObject({
            exportedAt: '2026-06-18T00:00:00.000Z',
            exportSource: 'knowledge',
            exportScope: 'full-graph',
            kind: 'knowledge',
            stats: { nodes: 2, edges: 1, communities: 1 },
            communityIds: ['runtime'],
            nodes: [
                { id: 'knowledge:file', kind: 'article', meta: { path: 'pkg/analyzer.ts' }, tags: ['go'] },
                { id: 'knowledge:symbol', kind: 'entity', meta: null, tags: [] },
            ],
            edges: [{ id: 'knowledge:mentions', source: 'knowledge:file', target: 'knowledge:symbol', directed: true }],
            tour: [{ order: 1, title: 'Runtime tour', nodeIds: ['knowledge:file', 'knowledge:symbol'] }],
        })
        expect(Object.keys(exported)).not.toContain('nodeById')
        expect(Object.keys(exported)).not.toContain('edgeIdsByNode')
        expect(JSON.stringify(exported)).not.toContain('[object Map]')
    })

    it('builds a UA DomainGraph JSON export without runtime indexes', () => {
        const graph = createCardsDomainGraph([
            {
                id: 'domain:runtime',
                type: 'domain-cluster-card',
                position: { x: 0, y: 0 },
                style: { width: 320, height: 180 },
                data: {
                    kind: 'domain',
                    label: 'Runtime',
                    summary: 'Runtime domain',
                    metric: '1 flow',
                    accent: '#d4a574',
                    sourceNodeId: 'domain:runtime',
                    domainId: 'domain:runtime',
                },
            },
            {
                id: 'flow:runtime',
                type: 'domain-flow-card',
                position: { x: 360, y: 0 },
                style: { width: 260, height: 126 },
                data: {
                    kind: 'flow',
                    label: 'Runtime flow',
                    summary: 'Runtime package flow',
                    metric: '1 file',
                    accent: '#7ba4c9',
                    sourceNodeId: 'pkg-runtime',
                    packageId: 'pkg-runtime',
                    flowId: 'flow:runtime',
                    entryPoint: 'runtime',
                },
            },
        ], [{
            id: 'domain:contains_flow',
            source: 'domain:runtime',
            target: 'flow:runtime',
            type: 'smoothstep',
            data: { label: 'contains flow', relType: 'contains_flow' },
        }], [{
            id: 'domain:runtime',
            name: 'Runtime',
            description: 'Runtime domain',
            nodeIds: ['domain:runtime', 'flow:runtime'],
        }], [{
            order: 0,
            title: 'Runtime tour',
            description: 'Read runtime.',
            nodeIds: ['domain:runtime', 'flow:runtime'],
            languageLesson: 'Follow the domain flow.',
        }])

        const exported = buildCardsDomainGraphExport(graph, '2026-06-18T00:00:00.000Z')

        expect(exported).toMatchObject({
            exportedAt: '2026-06-18T00:00:00.000Z',
            exportSource: 'domain',
            exportScope: 'full-graph',
            kind: 'domain',
            stats: { nodes: 2, edges: 1, domains: 1, flows: 1, steps: 0 },
            layers: [{ id: 'domain:runtime', nodeIds: ['domain:runtime', 'flow:runtime'] }],
            nodes: [
                { id: 'domain:runtime', data: { kind: 'domain', label: 'Runtime', domainId: 'domain:runtime' } },
                { id: 'flow:runtime', data: { kind: 'flow', label: 'Runtime flow', packageId: 'pkg-runtime' } },
            ],
            edges: [{ id: 'domain:contains_flow', source: 'domain:runtime', target: 'flow:runtime' }],
            tour: [{ order: 0, title: 'Runtime tour', nodeIds: ['domain:runtime', 'flow:runtime'] }],
        })
        expect(Object.keys(exported)).not.toContain('nodeById')
        expect(Object.keys(exported)).not.toContain('edgeIdsByNode')
        expect(JSON.stringify(exported)).not.toContain('[object Map]')
    })

    it('selects source-aware JSON payloads and fails closed for missing active graph data', () => {
        const model = fixtureModel()
        const knowledgeGraph = fixtureKnowledgeGraph()
        const domainGraph = fixtureDomainGraph()

        const structural = buildCardsActiveGraphExport({
            source: 'structural',
            model,
            structuralNodes: fixtureNodesWithHidden(),
            structuralEdges: fixtureEdgesWithHidden(),
            viewport: { x: 4, y: 5, zoom: 0.5 },
            knowledgeGraph,
            domainGraph,
            exportedAt: '2026-06-18T00:00:00.000Z',
        })
        expect(structural).toMatchObject({
            source: 'structural',
            scope: 'current-visible-graph',
            filename: 'code-scalpel-cards-graph.json',
            payload: {
                exportSource: 'structural',
                exportScope: 'current-visible-graph',
                viewport: { x: 4, y: 5, zoom: 0.5 },
            },
        })
        expect(structural?.payload.nodes.map((node) => node.id)).toEqual(['pkg-node', 'file-node'])

        const knowledge = buildCardsActiveGraphExport({
            source: 'knowledge',
            model,
            structuralNodes: [],
            structuralEdges: [],
            viewport: { x: 0, y: 0, zoom: 1 },
            knowledgeGraph,
            domainGraph,
            exportedAt: '2026-06-18T00:00:00.000Z',
        })
        expect(knowledge).toMatchObject({
            source: 'knowledge',
            scope: 'full-graph',
            filename: 'code-scalpel-cards-knowledge-graph.json',
            payload: {
                exportSource: 'knowledge',
                exportScope: 'full-graph',
                kind: 'knowledge',
                stats: { nodes: 2, edges: 1, communities: 1 },
            },
        })

        const domain = buildCardsActiveGraphExport({
            source: 'domain',
            model,
            structuralNodes: fixtureNodes(),
            structuralEdges: fixtureEdges(),
            viewport: { x: 0, y: 0, zoom: 1 },
            knowledgeGraph,
            domainGraph,
            exportedAt: '2026-06-18T00:00:00.000Z',
        })
        expect(domain).toMatchObject({
            source: 'domain',
            scope: 'full-graph',
            filename: 'code-scalpel-cards-domain-graph.json',
            payload: {
                exportSource: 'domain',
                exportScope: 'full-graph',
                kind: 'domain',
                stats: { nodes: 2, edges: 1, domains: 1, flows: 1, steps: 0 },
            },
        })

        expect(buildCardsActiveGraphExport({
            source: 'domain',
            model,
            structuralNodes: fixtureNodes(),
            structuralEdges: fixtureEdges(),
            viewport: { x: 0, y: 0, zoom: 1 },
            knowledgeGraph,
            domainGraph: null,
            exportedAt: '2026-06-18T00:00:00.000Z',
        })).toBeNull()
    })

    it('builds source-aware SVG exports without falling back to structural graph data', () => {
        const knowledge = buildCardsActiveGraphSvg({
            source: 'knowledge',
            structuralNodes: [],
            structuralEdges: [],
            knowledgeGraph: fixtureKnowledgeGraph(),
            domainGraph: null,
        })
        expect(knowledge).toMatchObject({
            source: 'knowledge',
            scope: 'full-graph',
            filename: 'code-scalpel-cards-knowledge-graph.svg',
        })
        expect(knowledge?.svgContent).toContain('analyzer.ts')
        expect(knowledge?.svgContent).not.toContain('Runtime &lt;core&gt;')

        const domain = buildCardsActiveGraphSvg({
            source: 'domain',
            structuralNodes: [],
            structuralEdges: [],
            knowledgeGraph: null,
            domainGraph: fixtureDomainGraph(),
        })
        expect(domain).toMatchObject({
            source: 'domain',
            scope: 'full-graph',
            filename: 'code-scalpel-cards-domain-graph.svg',
        })
        expect(domain?.svgContent).toContain('Runtime flow')

        expect(buildCardsActiveGraphSvg({
            source: 'domain',
            structuralNodes: fixtureNodes(),
            structuralEdges: fixtureEdges(),
            knowledgeGraph: null,
            domainGraph: null,
        })).toBeNull()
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

function fixtureKnowledgeGraph() {
    return createCardsKnowledgeGraph([
        {
            id: 'knowledge:file',
            sourceNodeId: 'file-node',
            kind: 'article',
            label: 'analyzer.ts',
            subtitle: 'Runtime',
            detail: 'File summary',
            communityId: 'runtime',
            layerId: 'Runtime',
            color: '#7ba4c9',
            degree: 1,
            inDegree: 0,
            outDegree: 1,
            radius: 24,
            meta: { path: 'pkg/analyzer.ts' },
            tags: ['go'],
        },
        {
            id: 'knowledge:symbol',
            sourceNodeId: 'symbol-node',
            kind: 'entity',
            label: 'Analyze',
            subtitle: 'method',
            detail: 'Symbol summary',
            communityId: 'runtime',
            fileId: 'file-analyzer',
            symbolId: 'symbol-analyze',
            color: '#d4a574',
            degree: 1,
            inDegree: 1,
            outDegree: 0,
            radius: 22,
        },
    ], [
        {
            id: 'knowledge:mentions',
            source: 'knowledge:file',
            target: 'knowledge:symbol',
            type: 'mentions',
            relType: 'CALLS',
            label: 'mentions',
            weight: 1,
            directed: true,
            visual: { stroke: '#d4a574', strokeWidth: 1, opacity: 0.5 },
        },
    ], [{
        order: 1,
        title: 'Runtime tour',
        description: 'Read the runtime path.',
        nodeIds: ['knowledge:file', 'knowledge:symbol'],
        languageLesson: 'Follow the call chain.',
    }])
}

function fixtureDomainGraph() {
    return createCardsDomainGraph([
        {
            id: 'domain:runtime',
            type: 'domain-cluster-card',
            position: { x: 0, y: 0 },
            style: { width: 320, height: 180 },
            data: {
                kind: 'domain',
                label: 'Runtime',
                summary: 'Runtime domain',
                metric: '1 flow',
                accent: '#d4a574',
                sourceNodeId: 'domain:runtime',
                domainId: 'domain:runtime',
            },
        },
        {
            id: 'flow:runtime',
            type: 'domain-flow-card',
            position: { x: 360, y: 0 },
            style: { width: 260, height: 126 },
            data: {
                kind: 'flow',
                label: 'Runtime flow',
                summary: 'Runtime package flow',
                metric: '1 file',
                accent: '#7ba4c9',
                sourceNodeId: 'pkg-runtime',
                packageId: 'pkg-runtime',
                flowId: 'flow:runtime',
                entryPoint: 'runtime',
            },
        },
    ], [{
        id: 'domain:contains_flow',
        source: 'domain:runtime',
        target: 'flow:runtime',
        type: 'smoothstep',
        data: { label: 'contains flow', relType: 'contains_flow' },
    }], [{
        id: 'domain:runtime',
        name: 'Runtime',
        description: 'Runtime domain',
        nodeIds: ['domain:runtime', 'flow:runtime'],
    }], [{
        order: 0,
        title: 'Runtime tour',
        description: 'Read runtime.',
        nodeIds: ['domain:runtime', 'flow:runtime'],
        languageLesson: 'Follow the domain flow.',
    }])
}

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
