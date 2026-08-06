import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useCardsRevealCoordinator } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsRevealCoordinator'
import type { CardsDomainFlowNode, CardsDomainGraph } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDomainGraph'
import type {
    CardsFile,
    CardsGraphModel,
    CardsPackage,
    CardsSelection,
    CardsSymbol,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import type {
    CardsKnowledgeGraph,
    CardsKnowledgeNode,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import type { CardsTourReference } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsTour'
import type { CardsGraphViewMode, CardsSearchResult } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes'

describe('useCardsRevealCoordinator', () => {
    it('promotes symbol reveal to symbol detail before expanding and selecting', () => {
        const fixture = modelFixture()
        const applyDetailLevel = vi.fn()
        const expandLayerContainerForSelection = vi.fn()
        const revealSelection = vi.fn()
        const revealNode = vi.fn()
        const { result } = renderRevealCoordinator({
            model: fixture.model,
            applyDetailLevel,
            expandLayerContainerForSelection,
            revealSelection,
            revealNode,
        })

        act(() => result.current.revealNodeWithDetail(fixture.symbolSelection.nodeId))

        expect(applyDetailLevel).toHaveBeenCalledWith('symbol')
        expect(expandLayerContainerForSelection).toHaveBeenCalledWith(fixture.symbolSelection)
        expect(revealSelection).toHaveBeenCalledWith(fixture.symbolSelection, fixture.symbolSelection.nodeId)
        expect(revealNode).not.toHaveBeenCalled()
    })

    it('closes search after falling native domain misses back to structural reveal', () => {
        const fixture = modelFixture()
        const applyDetailLevel = vi.fn()
        const revealSelection = vi.fn()
        const focusProjectNode = vi.fn()
        const closeSearch = vi.fn()
        const { result } = renderRevealCoordinator({
            model: fixture.model,
            domainGraph: domainGraphFixture(['domain:native']),
            applyDetailLevel,
            revealSelection,
            focusProjectNode,
            closeSearch,
        })

        act(() => result.current.revealSearchResult(searchResult({
            scope: 'domain',
            nodeId: 'domain:projected',
            revealNodeId: fixture.symbolSelection.nodeId,
        })))

        expect(focusProjectNode).not.toHaveBeenCalled()
        expect(applyDetailLevel).toHaveBeenCalledWith('symbol')
        expect(revealSelection).toHaveBeenCalledWith(fixture.symbolSelection, fixture.symbolSelection.nodeId)
        expect(closeSearch).toHaveBeenCalledTimes(1)
    })

    it('focuses native knowledge and domain search targets without structural fallback', () => {
        const fixture = modelFixture()
        const revealSelection = vi.fn()
        const revealNode = vi.fn()
        const focusProjectNode = vi.fn()
        const closeSearch = vi.fn()
        const { result } = renderRevealCoordinator({
            model: fixture.model,
            knowledgeGraph: knowledgeGraphFixture(['knowledge:topic']),
            domainGraph: domainGraphFixture(['domain:native']),
            revealSelection,
            revealNode,
            focusProjectNode,
            closeSearch,
        })

        act(() => result.current.revealSearchResult(searchResult({
            scope: 'knowledge',
            nodeId: 'knowledge:topic',
        })))
        act(() => result.current.revealSearchResult(searchResult({
            scope: 'domain',
            nodeId: 'domain:native',
        })))

        expect(focusProjectNode).toHaveBeenNthCalledWith(1, 'knowledge:topic')
        expect(focusProjectNode).toHaveBeenNthCalledWith(2, 'domain:native')
        expect(revealSelection).not.toHaveBeenCalled()
        expect(revealNode).not.toHaveBeenCalled()
        expect(closeSearch).toHaveBeenCalledTimes(2)
    })

    it('reveals tour references only for the active source and known graph nodes', () => {
        const fixture = modelFixture()
        const revealSelection = vi.fn()
        const focusProjectNode = vi.fn()
        const { result } = renderRevealCoordinator({
            model: fixture.model,
            graphViewMode: 'knowledge',
            knowledgeGraph: knowledgeGraphFixture(['knowledge:topic']),
            domainGraph: domainGraphFixture(['domain:native']),
            revealSelection,
            focusProjectNode,
        })

        act(() => result.current.revealTourReference(tourReference('structural', fixture.packageSelection.nodeId)))
        act(() => result.current.revealTourReference(tourReference('knowledge', 'knowledge:missing')))
        act(() => result.current.revealTourReference(tourReference('knowledge', 'knowledge:topic')))

        expect(revealSelection).not.toHaveBeenCalled()
        expect(focusProjectNode).toHaveBeenCalledTimes(1)
        expect(focusProjectNode).toHaveBeenCalledWith('knowledge:topic')
    })
})

function renderRevealCoordinator(overrides: Partial<Parameters<typeof useCardsRevealCoordinator>[0]> = {}) {
    const fixture = modelFixture()
    return renderHook(() => useCardsRevealCoordinator({
        model: fixture.model,
        graphViewMode: 'structural',
        knowledgeGraph: knowledgeGraphFixture(),
        domainGraph: null,
        applyDetailLevel: vi.fn(),
        expandLayerContainerForSelection: vi.fn(),
        revealSelection: vi.fn(),
        revealNode: vi.fn(),
        focusProjectNode: vi.fn(),
        closeSearch: vi.fn(),
        ...overrides,
    }))
}

function searchResult(overrides: Partial<CardsSearchResult>): CardsSearchResult {
    return {
        nodeId: 'node:a',
        label: 'Result',
        type: 'Node',
        detail: '',
        relevance: 1,
        ...overrides,
    }
}

function tourReference(source: CardsGraphViewMode, nodeId: string): CardsTourReference {
    return {
        source,
        nodeId,
        title: nodeId,
        subtitle: '',
        kind: source === 'structural' ? 'package' : source,
    }
}

function modelFixture() {
    const pkg: CardsPackage = {
        id: 'pkg/api',
        nodeId: 'pkg:api',
        title: 'pkg/api',
        color: '#4f46e5',
        islandCount: 1,
        fileCount: 1,
        spread: 0,
        files: [],
    }
    const file: CardsFile = {
        id: 'pkg/api/server.ts',
        nodeId: 'file:server',
        name: 'server.ts',
        packageId: pkg.id,
        color: '#4f46e5',
        loc: 100,
        symbolCount: 1,
        renderedSymbolCount: 1,
        hiddenSymbolCount: 0,
        symbols: [],
    }
    const symbol: CardsSymbol = {
        id: 'Analyze',
        nodeId: 'symbol:Analyze',
        fileId: file.id,
        name: 'Analyze',
        kind: 'Function',
        loc: 12,
        degree: 1,
        rendered: true,
        incoming: [],
        outgoing: [],
    }
    file.symbols = [symbol]
    pkg.files = [file]
    const packageSelection: CardsSelection = { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg }
    const symbolSelection: CardsSelection = { kind: 'symbol', id: symbol.id, nodeId: symbol.nodeId, symbol, file, pkg }
    const model: CardsGraphModel = {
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
        nodeToSelection: new Map<string, CardsSelection>([
            [packageSelection.nodeId, packageSelection],
            [symbolSelection.nodeId, symbolSelection],
        ]),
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
    return { model, packageSelection, symbolSelection }
}

function knowledgeGraphFixture(ids: string[] = []): CardsKnowledgeGraph {
    const nodes = ids.map(knowledgeNode)
    return {
        nodes,
        edges: [],
        nodeById: new Map(nodes.map((node) => [node.id, node])),
        adjacencyByNode: new Map(),
        edgeIdsByNode: new Map(),
        communityIds: [],
        tour: [],
        stats: {
            nodes: nodes.length,
            edges: 0,
            communities: 0,
        },
    }
}

function knowledgeNode(id: string): CardsKnowledgeNode {
    return {
        id,
        sourceNodeId: id,
        kind: 'topic',
        label: id,
        subtitle: '',
        detail: '',
        communityId: 'test',
        color: '#4f46e5',
        degree: 0,
        inDegree: 0,
        outDegree: 0,
        radius: 24,
    }
}

function domainGraphFixture(ids: string[]): CardsDomainGraph {
    const nodes = ids.map(domainNode)
    return {
        nodes,
        edges: [],
        nodeById: new Map(nodes.map((node) => [node.id, node])),
        edgeIdsByNode: new Map(),
        layers: [],
        tour: [],
        stats: {
            nodes: nodes.length,
            edges: 0,
            domains: nodes.length,
            flows: 0,
            steps: 0,
        },
    }
}

function domainNode(id: string): CardsDomainFlowNode {
    return {
        id,
        type: 'domain-card',
        position: { x: 0, y: 0 },
        data: {
            kind: 'domain',
            label: id,
            summary: '',
            metric: '',
            accent: '#4f46e5',
            sourceNodeId: id,
        },
    }
}
