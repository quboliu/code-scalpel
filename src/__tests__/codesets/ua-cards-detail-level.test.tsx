import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsDetailLevelToggle } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDetailLevelToggle'
import {
    expandedFileIdsForCardsDetailLevel,
    nodeKindsForCardsDetailLevel,
    resolveCardsDetailLevel,
    shouldPromoteRevealToSymbolDetailLevel,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDetailLevel'
import type { CardsFile, CardsPackage, CardsSymbol } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('Cards detail level parity', () => {
    it('maps detail levels to node kind presets', () => {
        expect(nodeKindsForCardsDetailLevel('file')).toEqual({ container: true, package: true, file: true, symbol: false, portal: true })
        expect(nodeKindsForCardsDetailLevel('symbol')).toEqual({ container: true, package: true, file: true, symbol: true, portal: true })
    })

    it('resolves custom state when node kind filters do not match a preset', () => {
        expect(resolveCardsDetailLevel({ container: true, package: true, file: true, symbol: false, portal: true })).toBe('file')
        expect(resolveCardsDetailLevel({ container: true, package: true, file: true, symbol: true, portal: true })).toBe('symbol')
        expect(resolveCardsDetailLevel({ container: true, package: false, file: true, symbol: true, portal: true })).toBe('custom')
    })

    it('expands all rendered files when symbol detail is active in a package', () => {
        const pkg = {
            files: [
                { id: 'a.ts', renderedSymbolCount: 2 },
                { id: 'b.ts', renderedSymbolCount: 0 },
                { id: 'c.ts', renderedSymbolCount: 1 },
            ],
        } as CardsPackage

        const expanded = expandedFileIdsForCardsDetailLevel('symbol', pkg, new Set(['manual.ts']))

        expect(Array.from(expanded).sort()).toEqual(['a.ts', 'c.ts', 'manual.ts'])
        expect(expandedFileIdsForCardsDetailLevel('file', pkg, new Set(['manual.ts']))).toEqual(new Set(['manual.ts']))
    })

    it('renders the active detail level and emits preset changes', () => {
        const onChange = vi.fn()
        render(<CardsDetailLevelToggle locale={getCardsLocale('zh')} detailLevel="file" onChange={onChange} />)

        expect(screen.getByTestId('ua-cards-detail-level-file').className).toContain('modeToggleActive')
        fireEvent.click(screen.getByTestId('ua-cards-detail-level-symbol'))
        expect(onChange).toHaveBeenCalledWith('symbol')
    })

    it('promotes explicit symbol reveal to symbol detail level only', () => {
        const { pkg, file, symbol } = selectionFixture()

        expect(shouldPromoteRevealToSymbolDetailLevel({ kind: 'symbol', id: symbol.id, nodeId: symbol.nodeId, symbol, file, pkg })).toBe(true)
        expect(shouldPromoteRevealToSymbolDetailLevel({ kind: 'file', id: file.id, nodeId: file.nodeId, file, pkg })).toBe(false)
        expect(shouldPromoteRevealToSymbolDetailLevel({ kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg })).toBe(false)
        expect(shouldPromoteRevealToSymbolDetailLevel(null)).toBe(false)
    })
})

function selectionFixture(): { pkg: CardsPackage; file: CardsFile; symbol: CardsSymbol } {
    const symbol: CardsSymbol = {
        id: 'Client',
        nodeId: 'symbol:Client',
        fileId: 'pkg/graph/client.go',
        name: 'Client',
        kind: 'Struct',
        loc: 12,
        degree: 4,
        rendered: true,
        incoming: [],
        outgoing: [],
    }
    const file: CardsFile = {
        id: 'pkg/graph/client.go',
        nodeId: 'file:pkg/graph/client.go',
        name: 'client.go',
        packageId: 'pkg/graph',
        color: '#d4a574',
        loc: 80,
        symbolCount: 1,
        renderedSymbolCount: 1,
        hiddenSymbolCount: 0,
        symbols: [symbol],
    }
    const pkg: CardsPackage = {
        id: 'pkg/graph',
        nodeId: 'pkg:pkg/graph',
        title: 'pkg/graph',
        color: '#d4a574',
        islandCount: 1,
        fileCount: 1,
        spread: 0,
        files: [file],
    }
    return {
        pkg,
        file,
        symbol,
    }
}
