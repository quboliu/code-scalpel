import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useState, type ComponentType, type ReactNode } from 'react'

import CardsGraphView from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView'
import { CARDS_ONBOARDING_DISMISSED_STORAGE_KEY } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsOnboarding'
import type {
    CardsFile,
    CardsFlowEdge,
    CardsFlowNode,
    CardsGraphModel,
    CardsLayer,
    CardsPackage,
    CardsRelation,
    CardsSelection,
    CardsSymbol,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import {
    adaptCardsUaKnowledgeGraph,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaKnowledgeAdapter'
import type {
    CardsUaKnowledgeGraph,
    CardsUaProjectMeta,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes'
import { getCardsLocale, type CardsLocaleCode } from './helpers/cardsLocale'

vi.mock('@xyflow/react', () => ({
    Background: () => null,
    BackgroundVariant: { Dots: 'dots' },
    Controls: () => null,
    getSmoothStepPath: () => ['M 0 0 L 1 1', 0, 0],
    Handle: () => null,
    MarkerType: { ArrowClosed: 'arrowclosed' },
    MiniMap: () => null,
    Position: {
        Top: 'top',
        Bottom: 'bottom',
        Left: 'left',
        Right: 'right',
    },
    ReactFlow: ({
        children,
        nodes = [],
        nodeTypes,
        onPaneClick,
    }: {
        children?: ReactNode
        nodes?: Array<{ id: string; type?: string; data: Record<string, unknown> }>
        nodeTypes?: Record<string, ComponentType<{ id: string; data: Record<string, unknown> }>>
        onPaneClick?: () => void
    }) => (
        <div data-testid="ua-cards-react-flow" onClick={onPaneClick}>
            {nodeTypes?.['knowledge-card'] && nodes.map((node) => {
                const Component = nodeTypes[node.type ?? '']
                return Component ? <Component key={node.id} id={node.id} data={node.data} /> : null
            })}
            {children}
        </div>
    ),
    ReactFlowProvider: ({ children }: { children?: ReactNode }) => <>{children}</>,
    useReactFlow: () => ({
        fitView: vi.fn(),
        getEdges: vi.fn(() => []),
        getNode: vi.fn(() => null),
        getNodes: vi.fn(() => []),
        getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 1 })),
        setCenter: vi.fn(),
        setViewport: vi.fn(),
    }),
}))

// CardsGraphView 的 node 深链走公开 next/navigation API；本套件提供稳定的
// 无 node URL 与 router 桩，深链同步不参与既有 parity 断言。
vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn() }),
    useSearchParams: () => new URLSearchParams(''),
    usePathname: () => '/codesets/p1/graph',
}))

describe('Cards UA parity smoke', () => {
    beforeEach(() => {
        window.localStorage.clear()
        window.localStorage.setItem(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY, '1')
        window.requestAnimationFrame = (callback) => window.setTimeout(callback, 0)
        window.cancelAnimationFrame = (id) => window.clearTimeout(id)
    })

    it('covers overview, language switch, search reveal, detail level, relationship, path panel, and dismissed onboarding', async () => {
        render(<CardsParityHarness />)

        expect(screen.queryByTestId('ua-cards-onboarding-overlay')).toBeNull()
        expect(screen.getByPlaceholderText('搜索 package、文件、符号或关系...')).toBeTruthy()
        expect(screen.getAllByText('项目概览').length).toBeGreaterThan(0)
        expect(screen.getByTestId('ua-cards-dashboard-main').textContent).toContain('Code Scalpel Cards')

        fireEvent.click(screen.getByRole('button', { name: '语言' }))
        fireEvent.click(screen.getByTestId('ua-cards-language-option-en'))

        expect(screen.getByPlaceholderText('Search packages, files, symbols, or relations...')).toBeTruthy()
        expect(screen.getByTestId('ua-cards-persona-overview').textContent).toBe('Overview')

        fireEvent.click(screen.getByTestId('ua-cards-mode-knowledge'))
        expect(screen.getByTestId('cards-knowledge-canvas')).toBeTruthy()
        expect(screen.getByTestId('ua-cards-mode-knowledge').className).toContain('modeToggleActive')

        fireEvent.click(screen.getByTestId('cards-knowledge-node-symbol:AnalyzeFlow'))
        await waitFor(() => {
            expect(screen.getByTestId('ua-cards-knowledge-info-panel').textContent).toContain('AnalyzeFlow')
        })

        fireEvent.click(screen.getByTestId('ua-cards-mode-structural'))
        expect(screen.getByTestId('ua-cards-react-flow')).toBeTruthy()

        const searchInput = screen.getByTestId('ua-cards-search-input')
        fireEvent.change(searchInput, { target: { value: 'AnalyzeFlow' } })
        fireEvent.click(within(screen.getByRole('listbox')).getByText('AnalyzeFlow'))

        await waitFor(() => {
            expect(screen.getByTestId('ua-cards-node-identity').textContent).toContain('AnalyzeFlow')
        })

        expect(screen.getByTestId('ua-cards-source-locator').textContent).toContain('pkg/rag/context.ts')
        expect(screen.getByTestId('ua-cards-relationship-panel').textContent).toContain('Outgoing')
        expect(screen.getByTestId('ua-cards-relationship-panel').textContent).toContain('CALLS')
        expect(screen.getByTestId('ua-cards-relationship-panel').textContent).toContain('BuildPrompt')

        fireEvent.click(screen.getByTestId('ua-cards-detail-level-symbol'))

        expect(screen.getByTestId('ua-cards-detail-level-symbol').className).toContain('modeToggleActive')
        expect(screen.getByTestId('ua-cards-node-identity').textContent).toContain('AnalyzeFlow')

        fireEvent.click(screen.getByTestId('ua-cards-path-button'))

        expect(screen.getByTestId('ua-cards-path-from').textContent).toContain('AnalyzeFlow')
        expect(screen.getByTestId('ua-cards-path-to').textContent).toContain('BuildPrompt')
        fireEvent.change(screen.getByTestId('ua-cards-path-to'), { target: { value: 'symbol:BuildPrompt' } })
        fireEvent.click(screen.getByTestId('ua-cards-path-find'))

        expect(screen.getByTestId('ua-cards-path-result').textContent).toContain('Path Found')
        expect(screen.getByTestId('ua-cards-path-result').textContent).toContain('AnalyzeFlow')
        expect(screen.getByTestId('ua-cards-path-result').textContent).toContain('BuildPrompt')
    })

    it('uses native UA knowledge graph data before the projected Cards knowledge graph', () => {
        render(<CardsParityHarness nativeKnowledge />)

        fireEvent.click(screen.getByTestId('ua-cards-mode-knowledge'))

        expect(screen.getByTestId('cards-knowledge-node-article:native-knowledge')).toBeTruthy()
        expect(screen.queryByTestId('cards-knowledge-node-symbol:AnalyzeFlow')).toBeNull()

        const searchInput = screen.getByTestId('ua-cards-search-input')
        fireEvent.change(searchInput, { target: { value: 'Native' } })

        expect(screen.getByTestId('cards-knowledge-node-article:native-knowledge').getAttribute('data-search-hit')).toBe('true')
        fireEvent.click(within(screen.getByRole('listbox')).getByText('Native Knowledge'))

        expect(screen.getByTestId('cards-knowledge-node-article:native-knowledge').getAttribute('data-selected')).toBe('true')
        expect(screen.getByTestId('ua-cards-knowledge-info-panel').textContent).toContain('Native Knowledge')
    })
})

function CardsParityHarness({ nativeKnowledge = false }: { nativeKnowledge?: boolean }) {
    const [localeCode, setLocaleCode] = useState<CardsLocaleCode>('zh')
    const nativeKnowledgeGraph = nativeKnowledge
        ? adaptCardsUaKnowledgeGraph(nativeKnowledgeGraphFixture()).graph
        : null
    return (
        <CardsGraphView
            projectId="ua-cards-parity-smoke"
            model={createSmokeModel()}
            locale={getCardsLocale(localeCode)}
            localeCode={localeCode}
            nativeKnowledgeGraph={nativeKnowledgeGraph}
            onLocaleChange={setLocaleCode}
        />
    )
}

function nativeKnowledgeGraphFixture(): CardsUaKnowledgeGraph {
    return {
        version: '1.0.0',
        kind: 'knowledge',
        project: projectFixture(),
        nodes: [{
            id: 'article:native-knowledge',
            type: 'article',
            name: 'Native Knowledge',
            summary: 'Loaded from UA native graph',
            tags: [],
            complexity: 'moderate',
            knowledgeMeta: {
                category: 'Cards',
                content: 'Native graph takes precedence over projection.',
            },
        }],
        edges: [],
        layers: [],
        tour: [],
    }
}

function projectFixture(): CardsUaProjectMeta {
    return {
        name: 'fixture-project',
        languages: ['typescript'],
        frameworks: ['next'],
        description: 'Fixture graph',
        analyzedAt: '2026-06-19T00:00:00.000Z',
        gitCommitHash: 'abc123',
    }
}

function createSmokeModel(): CardsGraphModel {
    const callsRelation: CardsRelation = {
        id: 'rel:AnalyzeFlow->BuildPrompt',
        source: 'AnalyzeFlow',
        target: 'BuildPrompt',
        sourceNodeId: 'symbol:AnalyzeFlow',
        targetNodeId: 'symbol:BuildPrompt',
        relType: 'CALLS',
        scope: 'symbol',
        aggregated: false,
    }
    const analyze: CardsSymbol = {
        id: 'AnalyzeFlow',
        nodeId: 'symbol:AnalyzeFlow',
        fileId: 'pkg/rag/context.ts',
        name: 'AnalyzeFlow',
        kind: 'Method',
        loc: 18,
        degree: 1,
        startLine: 10,
        endLine: 18,
        rendered: true,
        incoming: [],
        outgoing: [callsRelation],
    }
    const build: CardsSymbol = {
        id: 'BuildPrompt',
        nodeId: 'symbol:BuildPrompt',
        fileId: 'pkg/rag/context.ts',
        name: 'BuildPrompt',
        kind: 'Function',
        loc: 12,
        degree: 1,
        startLine: 24,
        endLine: 31,
        rendered: true,
        incoming: [callsRelation],
        outgoing: [],
    }
    const file: CardsFile = {
        id: 'pkg/rag/context.ts',
        nodeId: 'file:pkg/rag/context.ts',
        name: 'context.ts',
        packageId: 'pkg/rag',
        color: '#d4a574',
        loc: 120,
        symbolCount: 2,
        renderedSymbolCount: 2,
        hiddenSymbolCount: 0,
        symbols: [analyze, build],
    }
    const pkg: CardsPackage = {
        id: 'pkg/rag',
        nodeId: 'pkg:pkg/rag',
        title: 'pkg/rag',
        color: '#d4a574',
        islandCount: 1,
        fileCount: 1,
        spread: 0.25,
        files: [file],
    }
    const layer: CardsLayer = {
        id: 'runtime-api',
        nodeId: 'layer:runtime-api',
        title: 'Runtime API',
        color: '#3b82f6',
        packageCount: 1,
        fileCount: 1,
        symbolCount: 2,
        packages: [pkg],
    }
    const overviewNodes = [
        node(layer.nodeId, 'package', 'Runtime API', '1 package', '2 symbols', layer.color, { x: 0, y: 0 }),
    ]
    const packageNodes = [
        node(pkg.nodeId, 'package', pkg.title, '1 file', '2 symbols', pkg.color, { x: 0, y: 0 }),
    ]
    const detailNodes = [
        node(file.nodeId, 'file', file.name, pkg.title, '2 symbols', file.color, { x: 0, y: 0 }),
        node(analyze.nodeId, 'symbol', analyze.name, file.name, 'Method', file.color, { x: 280, y: 0 }),
        node(build.nodeId, 'symbol', build.name, file.name, 'Function', file.color, { x: 560, y: 0 }),
    ]
    const callsEdge: CardsFlowEdge = {
        id: callsRelation.id,
        source: callsRelation.sourceNodeId,
        target: callsRelation.targetNodeId,
        data: {
            kind: 'relation',
            relType: callsRelation.relType,
            scope: callsRelation.scope,
            sourceEntity: callsRelation.source,
            targetEntity: callsRelation.target,
        },
    }
    const layerSelection: Extract<CardsSelection, { kind: 'layer' }> = {
        kind: 'layer',
        id: layer.id,
        nodeId: layer.nodeId,
        layer,
    }
    const packageSelection: Extract<CardsSelection, { kind: 'package' }> = {
        kind: 'package',
        id: pkg.id,
        nodeId: pkg.nodeId,
        pkg,
    }
    const fileSelection: Extract<CardsSelection, { kind: 'file' }> = {
        kind: 'file',
        id: file.id,
        nodeId: file.nodeId,
        file,
        pkg,
    }
    const analyzeSelection: Extract<CardsSelection, { kind: 'symbol' }> = {
        kind: 'symbol',
        id: analyze.id,
        nodeId: analyze.nodeId,
        symbol: analyze,
        file,
        pkg,
    }
    const buildSelection: Extract<CardsSelection, { kind: 'symbol' }> = {
        kind: 'symbol',
        id: build.id,
        nodeId: build.nodeId,
        symbol: build,
        file,
        pkg,
    }

    return {
        nodes: overviewNodes,
        edges: [],
        overviewNodes,
        overviewEdges: [],
        packageOverviewByLayer: new Map([[layer.id, { nodes: packageNodes, edges: [] }]]),
        layerByPackage: new Map([[pkg.id, layer]]),
        detailByPackage: new Map([[pkg.id, { nodes: detailNodes, edges: [callsEdge] }]]),
        layers: [layer],
        packages: [pkg],
        files: [file],
        symbols: [analyze, build],
        relations: [callsRelation],
        nodeToSelection: new Map<string, CardsSelection>([
            [layer.nodeId, layerSelection],
            [pkg.nodeId, packageSelection],
            [file.nodeId, fileSelection],
            [analyze.nodeId, analyzeSelection],
            [build.nodeId, buildSelection],
        ]),
        neighborsByNode: new Map([
            [analyze.nodeId, new Set([build.nodeId])],
            [build.nodeId, new Set([analyze.nodeId])],
        ]),
        edgeIdsByNode: new Map([
            [analyze.nodeId, new Set([callsEdge.id])],
            [build.nodeId, new Set([callsEdge.id])],
        ]),
        stats: {
            packages: 1,
            files: 1,
            symbols: 2,
            renderedSymbols: 2,
            hiddenSymbols: 0,
            relations: 1,
            renderedRelations: 1,
        },
        issues: [],
    }
}

function node(
    id: string,
    kind: CardsFlowNode['data']['kind'],
    label: string,
    subtitle: string,
    metric: string,
    accent: string,
    position: { x: number; y: number },
): CardsFlowNode {
    return {
        id,
        type: kind,
        position,
        sourcePosition: 'bottom' as never,
        targetPosition: 'top' as never,
        data: {
            kind,
            label,
            subtitle,
            detail: subtitle,
            accent,
            metric,
        },
    }
}
