import { useEffect } from 'react'

import {
    cardsShortcutById,
    cardsShortcutMatches,
    isCardsTextEntryTarget,
} from '../../lib/cardsShortcutRegistry'

export function useCardsKeyboardShortcuts({
    filterPanelOpen,
    closeFilterPanel,
    pathFinderOpen,
    closePathFinder,
    codeViewerExpanded,
    collapseCodeViewer,
    hasCodeViewerSelection,
    closeCodeViewer,
    clearSelection,
    closeSearch,
    commandPaletteOpen,
    openCommandPalette,
    closeCommandPalette,
    helpOpen,
    closeHelp,
    openSearch,
    openHelp,
}: {
    filterPanelOpen: boolean
    closeFilterPanel: () => void
    pathFinderOpen: boolean
    closePathFinder: () => void
    codeViewerExpanded: boolean
    collapseCodeViewer: () => void
    hasCodeViewerSelection: boolean
    closeCodeViewer: () => void
    clearSelection: () => void
    closeSearch: () => void
    commandPaletteOpen: boolean
    openCommandPalette: () => void
    closeCommandPalette: () => void
    helpOpen: boolean
    closeHelp: () => void
    openSearch: () => void
    openHelp: () => void
}) {
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const textEntry = isCardsTextEntryTarget(event.target)
            if (matchesShortcut(event, 'commandPalette', textEntry)) {
                event.preventDefault()
                event.stopPropagation()
                openCommandPalette()
                return
            }
            if (matchesShortcut(event, 'search', textEntry)) {
                event.preventDefault()
                event.stopPropagation()
                openSearch()
                return
            }
            if (matchesShortcut(event, 'escape', textEntry)) {
                if (commandPaletteOpen) {
                    event.preventDefault()
                    event.stopPropagation()
                    closeCommandPalette()
                } else if (helpOpen) {
                    event.preventDefault()
                    event.stopPropagation()
                    closeHelp()
                } else if (filterPanelOpen) {
                    event.preventDefault()
                    event.stopPropagation()
                    closeFilterPanel()
                } else if (pathFinderOpen) {
                    event.preventDefault()
                    event.stopPropagation()
                    closePathFinder()
                } else if (codeViewerExpanded) {
                    event.preventDefault()
                    event.stopPropagation()
                    collapseCodeViewer()
                } else if (hasCodeViewerSelection) {
                    event.preventDefault()
                    event.stopPropagation()
                    closeCodeViewer()
                } else {
                    clearSelection()
                }
                closeSearch()
            }
            if (matchesShortcut(event, 'help', textEntry)) {
                event.preventDefault()
                event.stopPropagation()
                openHelp()
            }
        }
        document.addEventListener('keydown', onKey, true)
        return () => document.removeEventListener('keydown', onKey, true)
    }, [
        clearSelection,
        closeCodeViewer,
        closeCommandPalette,
        closeFilterPanel,
        closeHelp,
        closePathFinder,
        closeSearch,
        codeViewerExpanded,
        commandPaletteOpen,
        collapseCodeViewer,
        filterPanelOpen,
        hasCodeViewerSelection,
        helpOpen,
        openCommandPalette,
        openHelp,
        openSearch,
        pathFinderOpen,
    ])
}

function matchesShortcut(event: KeyboardEvent, shortcutId: keyof typeof cardsShortcutById, textEntry: boolean): boolean {
    const shortcut = cardsShortcutById[shortcutId]
    if (textEntry && !shortcut.allowInTextEntry) return false
    return cardsShortcutMatches(event, shortcut)
}
