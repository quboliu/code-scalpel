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
    openPathFinder,
    exportMenuOpen,
    closeExportMenu,
    codeViewerExpanded,
    collapseCodeViewer,
    hasCodeViewerSelection,
    hasSelectedNode,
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
    canGoBack,
    goBack,
    tourActive,
    onTourPrevious,
    onTourNext,
    toggleDiffMode,
    toggleFilterPanel,
    toggleExportMenu,
}: {
    filterPanelOpen: boolean
    closeFilterPanel: () => void
    pathFinderOpen: boolean
    closePathFinder: () => void
    openPathFinder: () => void
    exportMenuOpen: boolean
    closeExportMenu: () => void
    codeViewerExpanded: boolean
    collapseCodeViewer: () => void
    hasCodeViewerSelection: boolean
    hasSelectedNode: boolean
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
    canGoBack: boolean
    goBack: () => void
    tourActive: boolean
    onTourPrevious: () => void
    onTourNext: () => void
    toggleDiffMode: () => void
    toggleFilterPanel: () => void
    toggleExportMenu: () => void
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
                const consume = () => {
                    event.preventDefault()
                    event.stopPropagation()
                }
                if (commandPaletteOpen) {
                    consume()
                    closeCommandPalette()
                } else if (helpOpen) {
                    consume()
                    closeHelp()
                } else if (filterPanelOpen) {
                    consume()
                    closeFilterPanel()
                } else if (pathFinderOpen) {
                    consume()
                    closePathFinder()
                } else if (exportMenuOpen) {
                    consume()
                    closeExportMenu()
                } else if (codeViewerExpanded) {
                    consume()
                    collapseCodeViewer()
                } else if (hasCodeViewerSelection) {
                    consume()
                    closeCodeViewer()
                } else if (hasSelectedNode) {
                    consume()
                    clearSelection()
                } else if (canGoBack) {
                    consume()
                    goBack()
                }
                closeSearch()
                return
            }
            if (matchesShortcut(event, 'help', textEntry)) {
                event.preventDefault()
                event.stopPropagation()
                if (helpOpen) closeHelp()
                else openHelp()
                return
            }
            if (matchesShortcut(event, 'tourNext', textEntry)) {
                event.preventDefault()
                event.stopPropagation()
                if (tourActive) onTourNext()
                return
            }
            if (matchesShortcut(event, 'tourPrevious', textEntry)) {
                event.preventDefault()
                event.stopPropagation()
                if (tourActive) onTourPrevious()
                return
            }
            if (matchesShortcut(event, 'toggleDiff', textEntry)) {
                event.preventDefault()
                event.stopPropagation()
                toggleDiffMode()
                return
            }
            if (matchesShortcut(event, 'toggleFilter', textEntry)) {
                event.preventDefault()
                event.stopPropagation()
                toggleFilterPanel()
                return
            }
            if (matchesShortcut(event, 'toggleExport', textEntry)) {
                event.preventDefault()
                event.stopPropagation()
                toggleExportMenu()
                return
            }
            if (matchesShortcut(event, 'openPathFinder', textEntry)) {
                event.preventDefault()
                event.stopPropagation()
                openPathFinder()
            }
        }
        document.addEventListener('keydown', onKey, true)
        return () => document.removeEventListener('keydown', onKey, true)
    }, [
        clearSelection,
        closeCodeViewer,
        closeCommandPalette,
        closeExportMenu,
        closeFilterPanel,
        closeHelp,
        closePathFinder,
        closeSearch,
        codeViewerExpanded,
        commandPaletteOpen,
        collapseCodeViewer,
        canGoBack,
        exportMenuOpen,
        filterPanelOpen,
        goBack,
        hasCodeViewerSelection,
        hasSelectedNode,
        helpOpen,
        openCommandPalette,
        openHelp,
        openPathFinder,
        openSearch,
        onTourNext,
        onTourPrevious,
        pathFinderOpen,
        toggleDiffMode,
        toggleExportMenu,
        toggleFilterPanel,
        tourActive,
    ])
}

function matchesShortcut(event: KeyboardEvent, shortcutId: keyof typeof cardsShortcutById, textEntry: boolean): boolean {
    const shortcut = cardsShortcutById[shortcutId]
    if (textEntry && !shortcut.allowInTextEntry) return false
    return cardsShortcutMatches(event, shortcut)
}
