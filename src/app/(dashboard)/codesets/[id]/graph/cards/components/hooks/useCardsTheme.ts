import { useCallback, useEffect, useMemo, useState } from 'react'

import {
    CARDS_THEME_PRESETS,
    CARDS_THEME_STORAGE_KEY,
    defaultThemeConfig,
    getCardsAccent,
    getCardsThemePreset,
    getDefaultPresetForTheme,
    readStoredThemeConfig,
    type CardsHeadingFont,
    type CardsTheme,
    type CardsThemeConfig,
    type CardsThemePresetId,
} from '../../lib/cardsThemeRegistry'

export type {
    CardsAccentSwatch,
    CardsHeadingFont,
    CardsTheme,
    CardsThemeConfig,
    CardsThemePreset,
    CardsThemePresetId,
} from '../../lib/cardsThemeRegistry'
export { CARDS_THEME_PRESETS, getCardsAccent, getCardsThemePreset }

export function useCardsTheme() {
    const [themeConfig, setThemeConfig] = useState<CardsThemeConfig>(defaultThemeConfig)

    useEffect(() => {
        if (typeof window === 'undefined') return
        setThemeConfig(readStoredThemeConfig(window.localStorage.getItem(CARDS_THEME_STORAGE_KEY)))
    }, [])

    const activePreset = useMemo(() => getCardsThemePreset(themeConfig.presetId), [themeConfig.presetId])
    const activeAccent = useMemo(() => getCardsAccent(activePreset, themeConfig.accentId), [activePreset, themeConfig.accentId])
    const theme = activePreset.mode

    const updateThemeConfig = useCallback((nextConfig: CardsThemeConfig) => {
        setThemeConfig(nextConfig)
        if (typeof window !== 'undefined') {
            window.localStorage.setItem(CARDS_THEME_STORAGE_KEY, JSON.stringify(nextConfig))
        }
    }, [])

    const setPreset = useCallback((presetId: CardsThemePresetId) => {
        const preset = getCardsThemePreset(presetId)
        updateThemeConfig({
            presetId,
            accentId: preset.defaultAccentId,
            headingFont: themeConfig.headingFont,
        })
    }, [themeConfig.headingFont, updateThemeConfig])

    const setAccent = useCallback((accentId: string) => {
        updateThemeConfig({ ...themeConfig, accentId })
    }, [themeConfig, updateThemeConfig])

    const setHeadingFont = useCallback((headingFont: CardsHeadingFont) => {
        updateThemeConfig({ ...themeConfig, headingFont })
    }, [themeConfig, updateThemeConfig])

    const setTheme = useCallback((nextTheme: CardsTheme) => {
        const preset = getDefaultPresetForTheme(nextTheme)
        updateThemeConfig({
            presetId: preset.id,
            accentId: preset.defaultAccentId,
            headingFont: themeConfig.headingFont,
        })
    }, [themeConfig.headingFont, updateThemeConfig])

    return {
        theme,
        themeConfig,
        activePreset,
        activeAccent,
        presets: CARDS_THEME_PRESETS,
        setTheme,
        setPreset,
        setAccent,
        setHeadingFont,
    }
}

