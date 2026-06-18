import { useEffect } from 'react'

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
    openHelp: () => void
}) {
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                if (filterPanelOpen) {
                    closeFilterPanel()
                } else if (pathFinderOpen) {
                    closePathFinder()
                } else if (codeViewerExpanded) {
                    collapseCodeViewer()
                } else if (hasCodeViewerSelection) {
                    closeCodeViewer()
                } else {
                    clearSelection()
                }
                closeSearch()
            }
            if (event.key === '?' && !isTextEntryTarget(event.target)) openHelp()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [
        clearSelection,
        closeCodeViewer,
        closeFilterPanel,
        closePathFinder,
        closeSearch,
        codeViewerExpanded,
        collapseCodeViewer,
        filterPanelOpen,
        hasCodeViewerSelection,
        openHelp,
        pathFinderOpen,
    ])
}

function isTextEntryTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false
    const tag = target.tagName.toLowerCase()
    return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable
}
