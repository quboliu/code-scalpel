import { useEffect } from 'react'

import {
    resolveCardsShortcut,
    type CardsShortcutId,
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
            const shortcutId = resolveCardsShortcut(event)
            if (!shortcutId) return

            if (shortcutId === 'commandPalette') {
                event.preventDefault()
                event.stopPropagation()
                openCommandPalette()
                return
            }
            if (shortcutId === 'search') {
                event.preventDefault()
                event.stopPropagation()
                openSearch()
                return
            }
            if (shortcutId === 'escape') {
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
            if (shortcutId === 'help') {
                event.preventDefault()
                event.stopPropagation()
                if (helpOpen) closeHelp()
                else openHelp()
                return
            }
            if (shortcutId === 'tourNext') {
                event.preventDefault()
                event.stopPropagation()
                if (tourActive) onTourNext()
                return
            }
            if (shortcutId === 'tourPrevious') {
                event.preventDefault()
                event.stopPropagation()
                if (tourActive) onTourPrevious()
                return
            }
            const handler = toolShortcutHandlers({
                toggleDiffMode,
                toggleFilterPanel,
                toggleExportMenu,
                openPathFinder,
            })[shortcutId]
            if (handler) {
                event.preventDefault()
                event.stopPropagation()
                handler()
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

function toolShortcutHandlers({
    toggleDiffMode,
    toggleFilterPanel,
    toggleExportMenu,
    openPathFinder,
}: {
    toggleDiffMode: () => void
    toggleFilterPanel: () => void
    toggleExportMenu: () => void
    openPathFinder: () => void
}): Partial<Record<CardsShortcutId, () => void>> {
    return {
        toggleDiff: toggleDiffMode,
        toggleFilter: toggleFilterPanel,
        toggleExport: toggleExportMenu,
        openPathFinder,
    }
}
