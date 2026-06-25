import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FilesPanel } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsFilesPanel'
import type {
    CardsFile,
    CardsGraphModel,
    CardsPackage,
    CardsSelection,
    CardsSymbol,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('Cards FilesPanel UA file explorer parity', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('derives the active file from a selected symbol and expands its parent folders', async () => {
        const model = createFilesPanelModel()

        render(
            <FilesPanel
                model={model}
                locale={getCardsLocale('zh')}
                activeSelection={model.buttonSymbolSelection}
                onReveal={vi.fn()}
                onOpenCode={vi.fn()}
            />,
        )

        await waitFor(() => expect(screen.getByText('Button.tsx')).toBeTruthy())

        expect(screen.getByTitle('src').getAttribute('aria-expanded')).toBe('true')
        expect(screen.getByTitle('src/components').getAttribute('aria-expanded')).toBe('true')
        expect(screen.getByText('Button.tsx').closest('button')?.getAttribute('aria-current')).toBe('true')
    })

    it('filters by file name or path while keeping folder context', () => {
        const model = createFilesPanelModel()

        render(
            <FilesPanel
                model={model}
                locale={getCardsLocale('zh')}
                activeSelection={null}
                onReveal={vi.fn()}
                onOpenCode={vi.fn()}
            />,
        )

        fireEvent.change(screen.getByTestId('ua-cards-file-search-input'), { target: { value: 'button' } })

        expect(screen.getByText('src')).toBeTruthy()
        expect(screen.getByText('components')).toBeTruthy()
        expect(screen.getByText('Button.tsx')).toBeTruthy()
        expect(screen.queryByText('api.ts')).toBeNull()
        expect(screen.getByTestId('ua-cards-file-search-count').textContent).toContain('1 个匹配文件')

        fireEvent.change(screen.getByTestId('ua-cards-file-search-input'), { target: { value: 'server/api' } })

        expect(screen.getByText('server')).toBeTruthy()
        expect(screen.getByText('api.ts')).toBeTruthy()
        expect(screen.queryByText('Button.tsx')).toBeNull()
    })

    it('shows a stable no-results state and clears the search', () => {
        const model = createFilesPanelModel()

        render(
            <FilesPanel
                model={model}
                locale={getCardsLocale('zh')}
                activeSelection={null}
                onReveal={vi.fn()}
                onOpenCode={vi.fn()}
            />,
        )

        fireEvent.change(screen.getByTestId('ua-cards-file-search-input'), { target: { value: 'missing-file' } })

        expect(screen.getByTestId('ua-cards-file-search-empty').textContent).toContain('没有匹配文件')
        expect(screen.queryByText('Button.tsx')).toBeNull()

        fireEvent.click(screen.getByTestId('ua-cards-file-search-clear'))

        expect(screen.getByText('已分析文件')).toBeTruthy()
        expect(screen.queryByTestId('ua-cards-file-search-empty')).toBeNull()
    })

    it('reveals the selected file from a filtered search result', () => {
        vi.useFakeTimers()
        const model = createFilesPanelModel()
        const onReveal = vi.fn()

        render(
            <FilesPanel
                model={model}
                locale={getCardsLocale('zh')}
                activeSelection={null}
                onReveal={onReveal}
                onOpenCode={vi.fn()}
            />,
        )

        fireEvent.change(screen.getByTestId('ua-cards-file-search-input'), { target: { value: 'api' } })
        fireEvent.click(screen.getByText('api.ts'))
        vi.advanceTimersByTime(180)

        expect(onReveal).toHaveBeenCalledWith('file:server/api.ts')
    })
})

type FilesPanelTestModel = CardsGraphModel & {
    buttonSymbolSelection: Extract<CardsSelection, { kind: 'symbol' }>
}

function createFilesPanelModel(): FilesPanelTestModel {
    const buttonSymbol: CardsSymbol = {
        id: 'sym:Button',
        nodeId: 'symbol:sym:Button',
        fileId: 'src/components/Button.tsx',
        name: 'Button',
        kind: 'Function',
        loc: 24,
        degree: 2,
        rendered: true,
        incoming: [],
        outgoing: [],
    }
    const apiSymbol: CardsSymbol = {
        id: 'sym:createApi',
        nodeId: 'symbol:sym:createApi',
        fileId: 'server/api.ts',
        name: 'createApi',
        kind: 'Function',
        loc: 16,
        degree: 1,
        rendered: true,
        incoming: [],
        outgoing: [],
    }
    const buttonFile: CardsFile = file('src/components/Button.tsx', 'Button.tsx', '#d4a574', [buttonSymbol])
    const apiFile: CardsFile = file('server/api.ts', 'api.ts', '#4a7c9b', [apiSymbol])
    const pkg: CardsPackage = {
        id: 'app',
        nodeId: 'pkg:app',
        title: 'app',
        color: '#d4a574',
        islandCount: 1,
        fileCount: 2,
        spread: 0.1,
        files: [buttonFile, apiFile],
    }
    const buttonFileSelection: Extract<CardsSelection, { kind: 'file' }> = {
        kind: 'file',
        id: buttonFile.id,
        nodeId: buttonFile.nodeId,
        file: buttonFile,
        pkg,
    }
    const apiFileSelection: Extract<CardsSelection, { kind: 'file' }> = {
        kind: 'file',
        id: apiFile.id,
        nodeId: apiFile.nodeId,
        file: apiFile,
        pkg,
    }
    const buttonSymbolSelection: Extract<CardsSelection, { kind: 'symbol' }> = {
        kind: 'symbol',
        id: buttonSymbol.id,
        nodeId: buttonSymbol.nodeId,
        symbol: buttonSymbol,
        file: buttonFile,
        pkg,
    }
    const apiSymbolSelection: Extract<CardsSelection, { kind: 'symbol' }> = {
        kind: 'symbol',
        id: apiSymbol.id,
        nodeId: apiSymbol.nodeId,
        symbol: apiSymbol,
        file: apiFile,
        pkg,
    }

    const nodeToSelectionEntries: Array<[string, CardsSelection]> = [
        [buttonFile.nodeId, buttonFileSelection],
        [apiFile.nodeId, apiFileSelection],
        [buttonSymbol.nodeId, buttonSymbolSelection],
        [apiSymbol.nodeId, apiSymbolSelection],
    ]

    return {
        nodes: [],
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map(),
        detailByPackage: new Map(),
        layers: [],
        packages: [pkg],
        files: [buttonFile, apiFile],
        symbols: [buttonSymbol, apiSymbol],
        relations: [],
        nodeToSelection: new Map(nodeToSelectionEntries),
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 1,
            files: 2,
            symbols: 2,
            renderedSymbols: 2,
            hiddenSymbols: 0,
            relations: 0,
            renderedRelations: 0,
        },
        issues: [],
        buttonSymbolSelection,
    }
}

function file(id: string, name: string, color: string, symbols: CardsSymbol[]): CardsFile {
    return {
        id,
        nodeId: `file:${id}`,
        name,
        packageId: 'app',
        color,
        loc: 42,
        symbolCount: symbols.length,
        renderedSymbolCount: symbols.length,
        hiddenSymbolCount: 0,
        symbols,
    }
}
