import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsDetailLevelToggle } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsDetailLevelToggle'
import {
    expandedFileIdsForCardsDetailLevel,
    nodeKindsForCardsDetailLevel,
    resolveCardsDetailLevel,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDetailLevel'
import type { CardsPackage } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('Cards detail level parity', () => {
    it('maps detail levels to node kind presets', () => {
        expect(nodeKindsForCardsDetailLevel('file')).toEqual({ package: true, file: true, symbol: false })
        expect(nodeKindsForCardsDetailLevel('symbol')).toEqual({ package: true, file: true, symbol: true })
    })

    it('resolves custom state when node kind filters do not match a preset', () => {
        expect(resolveCardsDetailLevel({ package: true, file: true, symbol: false })).toBe('file')
        expect(resolveCardsDetailLevel({ package: true, file: true, symbol: true })).toBe('symbol')
        expect(resolveCardsDetailLevel({ package: false, file: true, symbol: true })).toBe('custom')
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
})
