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
import { getCardsLocale } from './helpers/cardsLocale'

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

        fireEvent.click(screen.getByTestId('ua-cards-child-nodes').querySelector('button')!)
        expect(onPick).toHaveBeenCalledWith('symbol:Analyze')
    })

    it('renders languageNotes collapsible and tags chips for symbol with these fields', () => {
        const model = createModel()
        const notes = 'A Method is a function with a receiver in Go, giving it access to the type.'
        model.symbolSelection.symbol.languageNotes = notes
        model.symbolSelection.symbol.tags = ['go-method', 'receiver']

        render(<InfoPanel selection={model.symbolSelection} model={model} locale={getCardsLocale('zh')} onPick={vi.fn()} onOpenCode={vi.fn()} />)

        // Section present but content hidden until expanded
        expect(screen.getByTestId('ua-cards-language-notes')).toBeTruthy()
        expect(screen.queryByTestId('ua-cards-language-notes-content')).toBeNull()

        // Expand
        fireEvent.click(screen.getByTestId('ua-cards-language-notes-toggle'))
        expect(screen.getByTestId('ua-cards-language-notes-content').textContent).toContain(notes)

        // Tags shown as chips
        const tagRow = screen.getByTestId('ua-cards-symbol-tags')
        expect(tagRow.textContent).toContain('go-method')
        expect(tagRow.textContent).toContain('receiver')
    })

    it('does not render languageNotes section or tags row when symbol has none', () => {
        const model = createModel()

        render(<InfoPanel selection={model.symbolSelection} model={model} locale={getCardsLocale('zh')} onPick={vi.fn()} onOpenCode={vi.fn()} />)

        expect(screen.queryByTestId('ua-cards-language-notes')).toBeNull()
        expect(screen.queryByTestId('ua-cards-symbol-tags')).toBeNull()
    })

    it('groups symbol one-hop relationships by direction and type', () => {
        const model = createModel()
        const onPick = vi.fn()
        const onOpenCode = vi.fn()

        render(<InfoPanel selection={model.symbolSelection} model={model} locale={getCardsLocale('zh')} onPick={onPick} onOpenCode={onOpenCode} />)

        expect(screen.getByText('Method').getAttribute('style')).toContain('--color-node-function')
        expect(screen.getByTestId('ua-cards-source-locator').textContent).toContain('L10-L18')
        expect(screen.getByTestId('ua-cards-relationship-panel').textContent).toContain('出边')
        expect(screen.getByTestId('ua-cards-relationship-panel').textContent).toContain('CALLS')
        expect(screen.getByTestId('ua-cards-relationship-panel').textContent).toContain('入边')
        expect(screen.getByTestId('ua-cards-relationship-panel').textContent).toContain('REFERENCES')
        expect(screen.getAllByTestId('ua-cards-relationship-group')).toHaveLength(2)
        expect(screen.getAllByTestId('ua-cards-relationship-group-count').map((item) => item.textContent)).toEqual(['1', '1'])

        fireEvent.click(screen.getByText('打开代码'))
        expect(onOpenCode).toHaveBeenCalledWith(model.symbolSelection)

        const rows = screen.getAllByTestId('ua-cards-relationship-row')
        fireEvent.click(rows[0])
        expect(onPick).toHaveBeenCalledWith('symbol:Build')
        fireEvent.click(rows[1])
        expect(onPick).toHaveBeenCalledWith('symbol:Bootstrap')
    })
})

type TestModel = CardsGraphModel & {
    packageSelection: Extract<CardsSelection, { kind: 'package' }>
    fileSelection: Extract<CardsSelection, { kind: 'file' }>
    symbolSelection: Extract<CardsSelection, { kind: 'symbol' }>
}

function createModel(): TestModel {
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
        incoming: [referencesRelation],
        outgoing: [callsRelation],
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
        incoming: [callsRelation],
        outgoing: [],
    }
    const bootstrap: CardsSymbol = {
        id: 'Bootstrap',
        nodeId: 'symbol:Bootstrap',
        fileId: 'pkg/rag/context.ts',
        name: 'Bootstrap',
        kind: 'Function',
        loc: 7,
        degree: 1,
        startLine: 31,
        endLine: 37,
        rendered: true,
        incoming: [],
        outgoing: [referencesRelation],
    }
    const file: CardsFile = {
        id: 'pkg/rag/context.ts',
        nodeId: 'file:pkg/rag/context.ts',
        name: 'context.ts',
        packageId: 'pkg/rag',
        color: '#d4a574',
        loc: 96,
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
    const packageSelection: Extract<CardsSelection, { kind: 'package' }> = { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg }
    const fileSelection: Extract<CardsSelection, { kind: 'file' }> = { kind: 'file', id: file.id, nodeId: file.nodeId, file, pkg }
    const symbolSelection: Extract<CardsSelection, { kind: 'symbol' }> = { kind: 'symbol', id: analyze.id, nodeId: analyze.nodeId, symbol: analyze, file, pkg }
    const buildSelection: Extract<CardsSelection, { kind: 'symbol' }> = { kind: 'symbol', id: build.id, nodeId: build.nodeId, symbol: build, file, pkg }
    const bootstrapSelection: Extract<CardsSelection, { kind: 'symbol' }> = { kind: 'symbol', id: bootstrap.id, nodeId: bootstrap.nodeId, symbol: bootstrap, file, pkg }
    const nodeToSelection = new Map<string, CardsSelection>([
        [pkg.nodeId, packageSelection],
        [file.nodeId, fileSelection],
        [analyze.nodeId, symbolSelection],
        [build.nodeId, buildSelection],
        [bootstrap.nodeId, bootstrapSelection],
    ])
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
    const referencesEdge: CardsFlowEdge = {
        id: referencesRelation.id,
        source: referencesRelation.sourceNodeId,
        target: referencesRelation.targetNodeId,
        data: {
            kind: 'relation',
            relType: referencesRelation.relType,
            scope: referencesRelation.scope,
            sourceEntity: referencesRelation.source,
            targetEntity: referencesRelation.target,
        },
    }

    return {
        nodes: [],
        edges: [callsEdge, referencesEdge],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map(),
        detailByPackage: new Map([[pkg.id, { nodes: [], edges: [callsEdge, referencesEdge] }]]),
        layers: [],
        packages: [pkg],
        files: [file],
        symbols: [analyze, build, bootstrap],
        relations: [callsRelation, referencesRelation],
        nodeToSelection,
        neighborsByNode: new Map([
            [analyze.nodeId, new Set([build.nodeId, bootstrap.nodeId])],
            [build.nodeId, new Set([analyze.nodeId])],
            [bootstrap.nodeId, new Set([analyze.nodeId])],
        ]),
        edgeIdsByNode: new Map([
            [analyze.nodeId, new Set([callsEdge.id, referencesEdge.id])],
            [build.nodeId, new Set([callsEdge.id])],
            [bootstrap.nodeId, new Set([referencesEdge.id])],
        ]),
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
        packageSelection,
        fileSelection,
        symbolSelection,
    }
}
