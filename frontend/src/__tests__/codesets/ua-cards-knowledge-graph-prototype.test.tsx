import { fireEvent, render, screen } from '@testing-library/react'
import type { ComponentType, ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { CardsKnowledgeGraphCanvas } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsKnowledgeGraphCanvas'
import {
    applyCardsKnowledgeSelection,
    buildCardsKnowledgeGraph,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import { layoutCardsKnowledgeGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeForceLayout'
import type {
    CardsFile,
    CardsGraphModel,
    CardsLayer,
    CardsPackage,
    CardsRelation,
    CardsSelection,
    CardsSymbol,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'

vi.mock('@xyflow/react', () => ({
    Background: () => <div data-testid="cards-knowledge-background" />,
    BackgroundVariant: { Dots: 'dots' },
    Controls: () => <div data-testid="cards-knowledge-controls" />,
    getSmoothStepPath: () => ['M 0 0 L 1 1', 0, 0],
    Handle: () => null,
    MarkerType: { ArrowClosed: 'arrowclosed' },
    MiniMap: () => <div data-testid="cards-knowledge-minimap" />,
    Position: {
        Top: 'top',
        Bottom: 'bottom',
        Left: 'left',
        Right: 'right',
    },
    ReactFlow: ({
        children,
        nodes,
        edges,
        nodeTypes,
        onPaneClick,
    }: {
        children?: ReactNode
        nodes: Array<{ id: string; type?: string; data: Record<string, unknown> }>
        edges: Array<{ id: string; data?: Record<string, unknown> }>
        nodeTypes?: Record<string, ComponentType<{ id: string; data: Record<string, unknown> }>>
        onPaneClick?: () => void
    }) => (
        <div
            data-testid="cards-knowledge-react-flow"
            data-node-count={nodes.length}
            data-edge-count={edges.length}
            onClick={onPaneClick}
        >
            {edges.map((edge) => (
                <div
                    key={edge.id}
                    data-testid={`cards-knowledge-edge-${edge.id}`}
                    data-highlighted={String(edge.data?.isHighlighted ?? false)}
                    data-dimmed={String(edge.data?.isDimmed ?? false)}
                />
            ))}
            {nodes.map((node) => {
                const Component = nodeTypes?.[node.type ?? '']
                return Component ? <Component key={node.id} id={node.id} data={node.data} /> : null
            })}
            {children}
        </div>
    ),
    ReactFlowProvider: ({ children }: { children?: ReactNode }) => <>{children}</>,
    useReactFlow: () => ({
        getNode: vi.fn(() => null),
        setCenter: vi.fn(),
    }),
}))

describe('Cards KnowledgeGraph prototype', () => {
    it('projects Cards model layers, packages, files, symbols, and knowledge edges', () => {
        const graph = buildCardsKnowledgeGraph(modelFixture())

        expect(graph.stats.nodes).toBe(6)
        expect(graph.nodes.map((node) => node.kind)).toEqual(['layer', 'package', 'file', 'symbol', 'symbol', 'symbol'])
        expect(graph.nodeById.get('pkg:pkg/rag')?.communityId).toBe('application')
        expect(graph.nodeById.get('symbol:Analyze')?.layerId).toBe('application')

        const callEdge = graph.edges.find((edge) => edge.relType === 'CALLS')
        expect(callEdge).toMatchObject({
            source: 'symbol:Analyze',
            target: 'symbol:Build',
            type: 'calls',
            directed: true,
        })
        expect(callEdge?.visual.stroke).toBe('#d4a574')

        const analyze = graph.nodeById.get('symbol:Analyze')
        const bootstrap = graph.nodeById.get('symbol:Bootstrap')
        expect(analyze?.degree).toBeGreaterThan(bootstrap?.degree ?? 0)
        expect(analyze?.radius).toBeGreaterThan(bootstrap?.radius ?? 0)
    })

    it('lays out the same knowledge graph deterministically', () => {
        const graph = buildCardsKnowledgeGraph(modelFixture())
        const first = layoutCardsKnowledgeGraph(graph, { width: 900, height: 620, seed: 41, ticks: 120 })
        const second = layoutCardsKnowledgeGraph(graph, { width: 900, height: 620, seed: 41, ticks: 120 })

        expect(positionSnapshot(second.nodes)).toEqual(positionSnapshot(first.nodes))
        expect(first.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y))).toBe(true)
        expect(first.bounds.width).toBeGreaterThan(0)
        expect(first.bounds.height).toBeGreaterThan(0)
    })

    it('marks selected nodes, one-hop neighbors, highlighted edges, and unrelated dimmed nodes', () => {
        const graph = buildCardsKnowledgeGraph(modelFixture())
        const selected = applyCardsKnowledgeSelection(graph, 'symbol:Analyze')

        expect(selected.selection.neighborIds).toEqual(new Set([
            'symbol:Analyze',
            'file:pkg/rag/context.ts',
            'symbol:Build',
            'symbol:Bootstrap',
        ]))
        expect(selected.nodes.find((node) => node.id === 'symbol:Analyze')?.isSelected).toBe(true)
        expect(selected.nodes.find((node) => node.id === 'symbol:Build')?.isNeighbor).toBe(true)
        expect(selected.nodes.find((node) => node.id === 'pkg:pkg/rag')?.isDimmed).toBe(true)
        expect(selected.edges.find((edge) => edge.relType === 'CALLS')?.isHighlighted).toBe(true)
        expect(selected.edges.find((edge) => edge.source === 'pkg:pkg/rag' && edge.target === 'file:pkg/rag/context.ts')?.isDimmed).toBe(true)
    })

    it('renders ReactFlow canvas with selection state and node selection callback', () => {
        const graph = buildCardsKnowledgeGraph(modelFixture())
        const layout = layoutCardsKnowledgeGraph(graph, { width: 900, height: 620, seed: 7, ticks: 90 })
        const callEdge = layout.edges.find((edge) => edge.relType === 'CALLS')
        const onSelect = vi.fn()

        render(
            <CardsKnowledgeGraphCanvas
                nodes={layout.nodes}
                edges={layout.edges}
                selection="symbol:Analyze"
                onSelect={onSelect}
            />,
        )

        expect(screen.getByTestId('cards-knowledge-canvas')).toBeTruthy()
        expect(screen.getByTestId('cards-knowledge-react-flow').getAttribute('data-node-count')).toBe('6')
        expect(screen.getByTestId('cards-knowledge-react-flow').getAttribute('data-edge-count')).toBe(String(layout.edges.length))
        expect(screen.getByTestId('cards-knowledge-controls')).toBeTruthy()
        expect(screen.getByTestId('cards-knowledge-minimap')).toBeTruthy()
        expect(screen.getByTestId('cards-knowledge-node-symbol:Analyze').getAttribute('data-selected')).toBe('true')
        expect(screen.getByTestId('cards-knowledge-node-symbol:Build').getAttribute('data-neighbor')).toBe('true')
        expect(screen.getByTestId('cards-knowledge-node-symbol:Analyze').getAttribute('data-search-hit')).toBe('false')
        expect(screen.getByTestId('cards-knowledge-node-pkg:pkg/rag').getAttribute('data-dimmed')).toBe('true')
        expect(callEdge).toBeTruthy()
        expect(screen.getByTestId(`cards-knowledge-edge-${callEdge?.id}`).getAttribute('data-highlighted')).toBe('true')

        fireEvent.click(screen.getByTestId('cards-knowledge-node-symbol:Build'))
        expect(onSelect).toHaveBeenCalledWith('symbol:Build')

        fireEvent.click(screen.getByTestId('cards-knowledge-react-flow'))
        expect(onSelect).toHaveBeenCalledWith(null)
    })

    it('renders search hit overlay without replacing selection state', () => {
        const graph = buildCardsKnowledgeGraph(modelFixture())

        render(
            <CardsKnowledgeGraphCanvas
                nodes={graph.nodes}
                edges={graph.edges}
                searchHitIds={new Set(['symbol:Build'])}
            />,
        )

        expect(screen.getByTestId('cards-knowledge-node-symbol:Build').getAttribute('data-search-hit')).toBe('true')
        expect(screen.getByTestId('cards-knowledge-node-symbol:Analyze').getAttribute('data-search-hit')).toBe('false')
        expect(screen.getByTestId('cards-knowledge-node-symbol:Analyze').getAttribute('data-dimmed')).toBe('true')
    })
})

function positionSnapshot(nodes: Array<{ id: string; x: number; y: number }>): Array<[string, number, number]> {
    return nodes
        .slice()
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((node) => [node.id, node.x, node.y])
}

function modelFixture(): CardsGraphModel {
    const callsRelation: CardsRelation = {
        id: 'rel:Analyze->Build',
        source: 'Analyze',
        target: 'Build',
        sourceNodeId: 'symbol:Analyze',
        targetNodeId: 'symbol:Build',
        relType: 'CALLS',
        scope: 'symbol',
        aggregated: false,
    }
    const referencesRelation: CardsRelation = {
        id: 'rel:Bootstrap->Analyze',
        source: 'Bootstrap',
        target: 'Analyze',
        sourceNodeId: 'symbol:Bootstrap',
        targetNodeId: 'symbol:Analyze',
        relType: 'REFERENCES',
        scope: 'symbol',
        aggregated: false,
    }
    const analyze: CardsSymbol = symbolFixture('Analyze', 'Method', 10, 18, [referencesRelation], [callsRelation])
    const build: CardsSymbol = symbolFixture('Build', 'Function', 24, 31, [callsRelation], [])
    const bootstrap: CardsSymbol = symbolFixture('Bootstrap', 'Function', 36, 42, [], [referencesRelation])
    const file: CardsFile = {
        id: 'pkg/rag/context.ts',
        nodeId: 'file:pkg/rag/context.ts',
        name: 'context.ts',
        packageId: 'pkg/rag',
        color: '#7ba4c9',
        loc: 120,
        symbolCount: 3,
        renderedSymbolCount: 3,
        hiddenSymbolCount: 0,
        symbols: [analyze, build, bootstrap],
    }
    const pkg: CardsPackage = {
        id: 'pkg/rag',
        nodeId: 'pkg:pkg/rag',
        title: 'pkg/rag',
        color: '#d4a574',
        islandCount: 1,
        fileCount: 1,
        spread: 0.2,
        files: [file],
    }
    const layer: CardsLayer = {
        id: 'application',
        nodeId: 'layer:application',
        title: 'Application',
        color: '#5a9e6f',
        packageCount: 1,
        fileCount: 1,
        symbolCount: 3,
        packages: [pkg],
    }
    const selections: CardsSelection[] = [
        { kind: 'layer', id: layer.id, nodeId: layer.nodeId, layer },
        { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg },
        { kind: 'file', id: file.id, nodeId: file.nodeId, file, pkg },
        { kind: 'symbol', id: analyze.id, nodeId: analyze.nodeId, symbol: analyze, file, pkg },
        { kind: 'symbol', id: build.id, nodeId: build.nodeId, symbol: build, file, pkg },
        { kind: 'symbol', id: bootstrap.id, nodeId: bootstrap.nodeId, symbol: bootstrap, file, pkg },
    ]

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
        files: [file],
        symbols: [analyze, build, bootstrap],
        relations: [callsRelation, referencesRelation],
        nodeToSelection: new Map(selections.map((selection) => [selection.nodeId, selection])),
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 1,
            files: 1,
            symbols: 3,
            renderedSymbols: 3,
            hiddenSymbols: 0,
            relations: 2,
            renderedRelations: 2,
        },
        issues: [],
    }
}

function symbolFixture(
    name: string,
    kind: string,
    startLine: number,
    endLine: number,
    incoming: CardsRelation[],
    outgoing: CardsRelation[],
): CardsSymbol {
    return {
        id: name,
        nodeId: `symbol:${name}`,
        fileId: 'pkg/rag/context.ts',
        name,
        kind,
        loc: endLine - startLine + 1,
        degree: incoming.length + outgoing.length,
        startLine,
        endLine,
        rendered: true,
        incoming,
        outgoing,
    }
}
