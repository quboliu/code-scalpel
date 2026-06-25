import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useCardsKeyboardShortcuts } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsKeyboardShortcuts'

describe('useCardsKeyboardShortcuts', () => {
    it('toggles the help overlay with the UA help shortcut', () => {
        render(<KeyboardProbe />)

        expect(screen.getByTestId('help-open').textContent).toBe('closed')

        fireEvent.keyDown(document, { key: '?', shiftKey: true })
        expect(screen.getByTestId('help-open').textContent).toBe('open')

        fireEvent.keyDown(document, { key: '?', shiftKey: true })
        expect(screen.getByTestId('help-open').textContent).toBe('closed')
    })

    it('does not trigger non-text shortcuts from text entry targets', () => {
        render(<KeyboardProbe />)

        fireEvent.keyDown(screen.getByTestId('text-entry'), { key: 'f' })

        expect(screen.getByTestId('filter-open').textContent).toBe('closed')
    })
})

function KeyboardProbe() {
    const [helpOpen, setHelpOpen] = useState(false)
    const [filterPanelOpen, setFilterPanelOpen] = useState(false)
    const [pathFinderOpen, setPathFinderOpen] = useState(false)
    const [exportMenuOpen, setExportMenuOpen] = useState(false)

    useCardsKeyboardShortcuts({
        filterPanelOpen,
        closeFilterPanel: () => setFilterPanelOpen(false),
        pathFinderOpen,
        closePathFinder: () => setPathFinderOpen(false),
        openPathFinder: () => setPathFinderOpen((open) => !open),
        exportMenuOpen,
        closeExportMenu: () => setExportMenuOpen(false),
        codeViewerExpanded: false,
        collapseCodeViewer: vi.fn(),
        hasCodeViewerSelection: false,
        hasSelectedNode: false,
        closeCodeViewer: vi.fn(),
        clearSelection: vi.fn(),
        closeSearch: vi.fn(),
        commandPaletteOpen: false,
        openCommandPalette: vi.fn(),
        closeCommandPalette: vi.fn(),
        helpOpen,
        closeHelp: () => setHelpOpen(false),
        openSearch: vi.fn(),
        openHelp: () => setHelpOpen(true),
        canGoBack: false,
        goBack: vi.fn(),
        tourActive: false,
        onTourPrevious: vi.fn(),
        onTourNext: vi.fn(),
        toggleDiffMode: vi.fn(),
        toggleFilterPanel: () => setFilterPanelOpen((open) => !open),
        toggleExportMenu: () => setExportMenuOpen((open) => !open),
    })

    return (
        <div>
            <span data-testid="help-open">{helpOpen ? 'open' : 'closed'}</span>
            <span data-testid="filter-open">{filterPanelOpen ? 'open' : 'closed'}</span>
            <span data-testid="pathfinder-open">{pathFinderOpen ? 'open' : 'closed'}</span>
            <span data-testid="export-open">{exportMenuOpen ? 'open' : 'closed'}</span>
            <input data-testid="text-entry" />
        </div>
    )
}
