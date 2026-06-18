import { useCallback, useState } from 'react'

import { useCardsTheme } from './useCardsTheme'

export function useCardsDashboardChrome() {
    const { theme, setTheme } = useCardsTheme()
    const [helpOpen, setHelpOpen] = useState(false)
    const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
    const [exportMenuOpen, setExportMenuOpen] = useState(false)

    const openHelp = useCallback(() => setHelpOpen(true), [])
    const closeHelp = useCallback(() => setHelpOpen(false), [])
    const openCommandPalette = useCallback(() => setCommandPaletteOpen(true), [])
    const closeCommandPalette = useCallback(() => setCommandPaletteOpen(false), [])

    return {
        theme,
        setTheme,
        helpOpen,
        openHelp,
        closeHelp,
        commandPaletteOpen,
        openCommandPalette,
        closeCommandPalette,
        exportMenuOpen,
        setExportMenuOpen,
    }
}
