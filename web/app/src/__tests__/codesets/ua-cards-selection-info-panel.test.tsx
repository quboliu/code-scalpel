import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { InfoPanel } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsSelectionInfoPanel'
import type {
    CardsFile,
    CardsFlowEdge,
    CardsGraphModel,
    CardsPackage,
    CardsRelation,
    CardsSelection,
    CardsSymbol,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('Cards InfoPanel UA node info parity', () => {
    it('renders the empty UA-style selection state with graph metrics', () => {
        const model = createModel()

        render(<InfoPanel selection={null} model={model} locale={getCardsLocale('zh')} onPick={vi.fn()} onOpenCode={vi.fn()} />)

        expect(screen.getByText('选择节点查看详情')).toBeTruthy()
        expect(screen.getByText('文件')).toBeTruthy()
        expect(screen.getByText('符号')).toBeTruthy()
    })

    it('renders package children with cohesion and navigable file rows', () => {
        const model = createModel()
        const onPick = vi.fn()

        render(<InfoPanel selection={model.packageSelection} model={model} locale={getCardsLocale('zh')} onPick={onPick} onOpenCode={vi.fn()} />)

        expect(screen.getByTestId('ua-cards-node-identity').textContent).toContain('pkg/rag')
        expect(screen.getByText('内聚性')).toBeTruthy()
        expect(screen.getByTestId('ua-cards-child-nodes').textContent).toContain('pkg/rag/context.ts')

        fireEvent.click(screen.getByText('pkg/rag/context.ts'))
        expect(onPick).toHaveBeenCalledWith('file:pkg/rag/context.ts')
    })

    it('renders file source location and defined symbols', () => {
        const model = createModel()
        const onPick = vi.fn()
        const onOpenCode = vi.fn()

        render(<InfoPanel selection={model.fileSelection} model={model} locale={getCardsLocale('zh')} onPick={onPick} onOpenCode={onOpenCode} />)

        expect(screen.getByTestId('ua-cards-source-locator').textContent).toContain('pkg/rag/context.ts')
        expect(screen.getByTestId('ua-cards-source-locator').textContent).toContain('完整文件')
        expect(screen.getByTestId('ua-cards-child-nodes').textContent).toContain('Analyze')
        expect(screen.getByTestId('ua-cards-child-nodes').textContent).toContain('L10-L18')

        fireEvent.click(screen.getByText('打开代码'))
        expect(onOpenCode).toHaveBeenCalledWith(model.fileSelection)

        fireEvent.click(screen.getByText('Analyze'))
        expect(onPick).toHaveBeenCalledWith('symbol:Analyze')
    })

    it('renders symbol line range and one-hop relationship direction', () => {
        const model = createModel()
        const onPick = vi.fn()
        const onOpenCode = vi.fn()

        render(<InfoPanel selection={model.symbolSelection} model={model} locale={getCardsLocale('zh')} onPick={onPick} onOpenCode={onOpenCode} />)

        expect(screen.getByText('Method').getAttribute('style')).toContain('--color-node-function')
        expect(screen.getByTestId('ua-cards-source-locator').textContent).toContain('L10-L18')
        expect(screen.getByTestId('ua-cards-relationship-panel').textContent).toContain('->')
        expect(screen.getByTestId('ua-cards-relationship-panel').textContent).toContain('Build')

        fireEvent.click(screen.getByText('打开代码'))
        expect(onOpenCode).toHaveBeenCalledWith(model.symbolSelection)

        fireEvent.click(screen.getByTestId('ua-cards-relationship-row'))
        expect(onPick).toHaveBeenCalledWith('symbol:Build')
    })
})

type TestModel = CardsGraphModel & {
    packageSelection: Extract<CardsSelection, { kind: 'package' }>
    fileSelection: Extract<CardsSelection, { kind: 'file' }>
    symbolSelection: Extract<CardsSelection, { kind: 'symbol' }>
}

function createModel(): TestModel {
    const relation: CardsRelation = {
        id: 'rel:Analyze->Build',
        source: 'Analyze',
        target: 'Build',
        sourceNodeId: 'symbol:Analyze',
        targetNodeId: 'symbol:Build',
        relType: 'CALLS',
        scope: 'symbol',
        aggregated: false,
    }
    const analyze: CardsSymbol = {
        id: 'Analyze',
        nodeId: 'symbol:Analyze',
        fileId: 'pkg/rag/context.ts',
        name: 'Analyze',
        kind: 'Method',
        loc: 18,
        degree: 3,
        startLine: 10,
        endLine: 18,
        rendered: true,
        incoming: [],
        outgoing: [relation],
    }
    const build: CardsSymbol = {
        id: 'Build',
        nodeId: 'symbol:Build',
        fileId: 'pkg/rag/context.ts',
        name: 'Build',
        kind: 'Function',
        loc: 9,
        degree: 1,
        startLine: 24,
        endLine: 29,
        rendered: true,
        incoming: [relation],
        outgoing: [],
    }
    const file: CardsFile = {
        id: 'pkg/rag/context.ts',
        nodeId: 'file:pkg/rag/context.ts',
        name: 'context.ts',
        packageId: 'pkg/rag',
        color: '#d4a574',
        loc: 96,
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
        spread: 0.2,
        files: [file],
    }
    const packageSelection: Extract<CardsSelection, { kind: 'package' }> = { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg }
    const fileSelection: Extract<CardsSelection, { kind: 'file' }> = { kind: 'file', id: file.id, nodeId: file.nodeId, file, pkg }
    const symbolSelection: Extract<CardsSelection, { kind: 'symbol' }> = { kind: 'symbol', id: analyze.id, nodeId: analyze.nodeId, symbol: analyze, file, pkg }
    const buildSelection: Extract<CardsSelection, { kind: 'symbol' }> = { kind: 'symbol', id: build.id, nodeId: build.nodeId, symbol: build, file, pkg }
    const nodeToSelection = new Map<string, CardsSelection>([
        [pkg.nodeId, packageSelection],
        [file.nodeId, fileSelection],
        [analyze.nodeId, symbolSelection],
        [build.nodeId, buildSelection],
    ])
    const edge: CardsFlowEdge = {
        id: relation.id,
        source: relation.sourceNodeId,
        target: relation.targetNodeId,
        data: {
            kind: 'relation',
            relType: relation.relType,
            scope: relation.scope,
            sourceEntity: relation.source,
            targetEntity: relation.target,
        },
    }

    return {
        nodes: [],
        edges: [edge],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map(),
        detailByPackage: new Map([[pkg.id, { nodes: [], edges: [edge] }]]),
        layers: [],
        packages: [pkg],
        files: [file],
        symbols: [analyze, build],
        relations: [relation],
        nodeToSelection,
        neighborsByNode: new Map([
            [analyze.nodeId, new Set([build.nodeId])],
            [build.nodeId, new Set([analyze.nodeId])],
        ]),
        edgeIdsByNode: new Map([
            [analyze.nodeId, new Set([edge.id])],
            [build.nodeId, new Set([edge.id])],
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
        packageSelection,
        fileSelection,
        symbolSelection,
    }
}
