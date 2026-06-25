import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CardsSearchBar } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsSearchBar'
import type { CardsSearchResult } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes'
import type { CardsPackage, CardsSelection } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('CardsSearchBar keyboard navigation', () => {
    it('moves the active result with arrow keys', () => {
        render(<SearchHarness />)
        const input = screen.getByRole('combobox')

        expect(screen.getAllByRole('option')[0].getAttribute('aria-selected')).toBe('true')

        fireEvent.keyDown(input, { key: 'ArrowDown' })
        expect(screen.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true')

        fireEvent.keyDown(input, { key: 'ArrowUp' })
        expect(screen.getAllByRole('option')[0].getAttribute('aria-selected')).toBe('true')
    })

    it('reveals the active result on Enter and closes the dropdown', () => {
        const onReveal = vi.fn()
        render(<SearchHarness onReveal={onReveal} />)
        const input = screen.getByRole('combobox')

        fireEvent.keyDown(input, { key: 'ArrowDown' })
        fireEvent.keyDown(input, { key: 'Enter' })

        expect(onReveal).toHaveBeenCalledWith(expect.objectContaining({ label: 'BuildPrompt' }))
        expect(screen.queryByRole('listbox')).toBeNull()
    })

    it('closes the dropdown on Escape without bubbling to outer shortcuts', () => {
        const outer = vi.fn()
        render(
            <div onKeyDown={outer}>
                <SearchHarness />
            </div>,
        )

        fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })

        expect(screen.queryByRole('listbox')).toBeNull()
        expect(outer).not.toHaveBeenCalled()
    })

    it('syncs mouse hover with the active keyboard result', () => {
        render(<SearchHarness />)
        const options = screen.getAllByRole('option')

        fireEvent.mouseEnter(options[2])

        expect(options[2].getAttribute('aria-selected')).toBe('true')
    })

    it('closes the dropdown when clicking outside the search container', () => {
        render(<SearchHarness />)

        fireEvent.mouseDown(document.body)

        expect(screen.queryByRole('listbox')).toBeNull()
    })

    it('keeps the dropdown open when clicking inside the search container', () => {
        render(<SearchHarness />)

        fireEvent.mouseDown(screen.getAllByRole('option')[1])

        expect(screen.queryByRole('listbox')).not.toBeNull()
    })
})

function SearchHarness({ onReveal = vi.fn() }: { onReveal?: (result: CardsSearchResult) => void }) {
    const [query, setQuery] = useState('Analyze')
    const [open, setOpen] = useState(true)
    return (
        <CardsSearchBar
            locale={getCardsLocale('zh')}
            query={query}
            setQuery={setQuery}
            open={open}
            setOpen={setOpen}
            mode="fuzzy"
            setMode={vi.fn()}
            results={results()}
            onReveal={onReveal}
        />
    )
}

function results(): CardsSearchResult[] {
    return [
        result('sym:Analyze', 'Analyze'),
        result('sym:BuildPrompt', 'BuildPrompt'),
        result('sym:CreateContext', 'CreateContext'),
    ]
}

function result(nodeId: string, label: string): CardsSearchResult {
    return {
        nodeId,
        label,
        type: 'Method',
        detail: 'pkg/rag/context.go',
        relevance: 95,
        selection: selection(nodeId, label),
    }
}

function selection(nodeId: string, label: string): CardsSelection {
    const pkg: CardsPackage = {
        id: 'pkg/rag',
        nodeId: 'pkg:pkg/rag',
        title: 'pkg/rag',
        color: '#d4a574',
        islandCount: 1,
        fileCount: 1,
        spread: 0,
        files: [],
    }
    return {
        kind: 'package',
        id: label,
        nodeId,
        pkg,
    }
}
