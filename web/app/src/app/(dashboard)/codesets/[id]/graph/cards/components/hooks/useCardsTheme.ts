import { useCallback, useEffect, useState } from 'react'

export type CardsTheme = 'dark' | 'light' | 'contrast'

const CARDS_THEME_STORAGE_KEY = 'code-scalpel-cards-theme'
const THEMES = new Set<CardsTheme>(['dark', 'light', 'contrast'])

export function useCardsTheme() {
    const [theme, setThemeState] = useState<CardsTheme>('dark')

    useEffect(() => {
        if (typeof window === 'undefined') return
        const stored = window.localStorage.getItem(CARDS_THEME_STORAGE_KEY)
        if (isCardsTheme(stored)) setThemeState(stored)
    }, [])

    const setTheme = useCallback((nextTheme: CardsTheme) => {
        setThemeState(nextTheme)
        if (typeof window !== 'undefined') window.localStorage.setItem(CARDS_THEME_STORAGE_KEY, nextTheme)
    }, [])

    return { theme, setTheme }
}

function isCardsTheme(value: string | null): value is CardsTheme {
    return !!value && THEMES.has(value as CardsTheme)
}
