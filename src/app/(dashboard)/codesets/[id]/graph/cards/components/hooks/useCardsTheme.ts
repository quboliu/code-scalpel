import { useCallback, useEffect, useMemo, useState } from 'react'

export type CardsTheme = 'dark' | 'light' | 'contrast'
export type CardsThemePresetId = 'dark-gold' | 'dark-ocean' | 'dark-forest' | 'dark-rose' | 'light-minimal' | 'high-contrast'
export type CardsHeadingFont = 'serif' | 'sans' | 'mono'

export type CardsAccentSwatch = {
    id: string
    name: string
    accent: string
    accentDim: string
    accentBright: string
}

export type CardsThemePreset = {
    id: CardsThemePresetId
    mode: CardsTheme
    name: {
        zh: string
        en: string
    }
    defaultAccentId: string
    accentSwatches: CardsAccentSwatch[]
    colors: {
        root: string
        surface: string
        elevated: string
        panel: string
        textPrimary: string
        textSecondary: string
        textMuted: string
        borderSubtle: string
        borderMedium: string
    }
}

export type CardsThemeConfig = {
    presetId: CardsThemePresetId
    accentId: string
    headingFont: CardsHeadingFont
}

const CARDS_THEME_STORAGE_KEY = 'code-scalpel-cards-theme'
const THEMES = new Set<CardsTheme>(['dark', 'light', 'contrast'])
const PRESET_IDS = new Set<CardsThemePresetId>(['dark-gold', 'dark-ocean', 'dark-forest', 'dark-rose', 'light-minimal', 'high-contrast'])

const DARK_ACCENT_SWATCHES: CardsAccentSwatch[] = [
    { id: 'gold', name: 'Gold', accent: '#d4a574', accentDim: '#c9a96e', accentBright: '#e8c49a' },
    { id: 'ocean', name: 'Ocean', accent: '#5ba4cf', accentDim: '#4e93ba', accentBright: '#7abce0' },
    { id: 'emerald', name: 'Emerald', accent: '#5ea67a', accentDim: '#4e9468', accentBright: '#78c492' },
    { id: 'rose', name: 'Rose', accent: '#cf7a8a', accentDim: '#b96e7e', accentBright: '#e094a4' },
    { id: 'purple', name: 'Purple', accent: '#9b7abf', accentDim: '#876bb0', accentBright: '#b494d4' },
    { id: 'amber', name: 'Amber', accent: '#c9963a', accentDim: '#b5862e', accentBright: '#ddb05c' },
    { id: 'teal', name: 'Teal', accent: '#4aab9a', accentDim: '#3d9686', accentBright: '#68c4b4' },
    { id: 'silver', name: 'Silver', accent: '#a0a8b0', accentDim: '#8e959c', accentBright: '#b8bfc6' },
]

const LIGHT_ACCENT_SWATCHES: CardsAccentSwatch[] = [
    { id: 'indigo', name: 'Indigo', accent: '#4a6fa5', accentDim: '#3d5f8f', accentBright: '#6088bf' },
    { id: 'ocean', name: 'Ocean', accent: '#3a8ab5', accentDim: '#2e7aa0', accentBright: '#55a0cc' },
    { id: 'emerald', name: 'Emerald', accent: '#3a8a5c', accentDim: '#2e7a4e', accentBright: '#55a878' },
    { id: 'rose', name: 'Rose', accent: '#a5566a', accentDim: '#8f4a5c', accentBright: '#bf6e82' },
    { id: 'purple', name: 'Purple', accent: '#6b5a9e', accentDim: '#5c4d8a', accentBright: '#8474b5' },
    { id: 'amber', name: 'Amber', accent: '#9e7a30', accentDim: '#8a6a28', accentBright: '#b5923e' },
    { id: 'teal', name: 'Teal', accent: '#2e8a7a', accentDim: '#267a6c', accentBright: '#45a595' },
    { id: 'slate', name: 'Slate', accent: '#5a6570', accentDim: '#4e5860', accentBright: '#6e7a85' },
]

const CONTRAST_ACCENT_SWATCHES: CardsAccentSwatch[] = [
    { id: 'mint', name: 'Mint', accent: '#75f0b2', accentDim: '#58c58f', accentBright: '#a9ffd0' },
    { id: 'sky', name: 'Sky', accent: '#9bd9ff', accentDim: '#70b7e2', accentBright: '#c8ecff' },
    { id: 'amber', name: 'Amber', accent: '#ffd36b', accentDim: '#d8aa3e', accentBright: '#ffe8a6' },
    { id: 'violet', name: 'Violet', accent: '#c4a6ff', accentDim: '#9a7adb', accentBright: '#deceff' },
]

export const CARDS_THEME_PRESETS: CardsThemePreset[] = [
    {
        id: 'dark-gold',
        mode: 'dark',
        name: { zh: '深色金色', en: 'Dark Gold' },
        defaultAccentId: 'gold',
        accentSwatches: DARK_ACCENT_SWATCHES,
        colors: {
            root: '#0a0a0a',
            surface: '#111111',
            elevated: '#1a1a1a',
            panel: '#141414',
            textPrimary: '#f5f0eb',
            textSecondary: '#a39787',
            textMuted: '#6b5f53',
            borderSubtle: 'rgba(212, 165, 116, 0.12)',
            borderMedium: 'rgba(212, 165, 116, 0.25)',
        },
    },
    {
        id: 'dark-ocean',
        mode: 'dark',
        name: { zh: '深海', en: 'Dark Ocean' },
        defaultAccentId: 'ocean',
        accentSwatches: DARK_ACCENT_SWATCHES,
        colors: {
            root: '#0a0e14',
            surface: '#111820',
            elevated: '#1a222c',
            panel: '#141c24',
            textPrimary: '#e8edf2',
            textSecondary: '#87939f',
            textMuted: '#536b7a',
            borderSubtle: 'rgba(91, 164, 207, 0.14)',
            borderMedium: 'rgba(91, 164, 207, 0.28)',
        },
    },
    {
        id: 'dark-forest',
        mode: 'dark',
        name: { zh: '暗林', en: 'Dark Forest' },
        defaultAccentId: 'emerald',
        accentSwatches: DARK_ACCENT_SWATCHES,
        colors: {
            root: '#0a100a',
            surface: '#111811',
            elevated: '#1a241a',
            panel: '#141c14',
            textPrimary: '#ebf0eb',
            textSecondary: '#87a38f',
            textMuted: '#536b5a',
            borderSubtle: 'rgba(94, 166, 122, 0.14)',
            borderMedium: 'rgba(94, 166, 122, 0.28)',
        },
    },
    {
        id: 'dark-rose',
        mode: 'dark',
        name: { zh: '暗玫瑰', en: 'Dark Rose' },
        defaultAccentId: 'rose',
        accentSwatches: DARK_ACCENT_SWATCHES,
        colors: {
            root: '#100a0a',
            surface: '#181111',
            elevated: '#221a1a',
            panel: '#1c1414',
            textPrimary: '#f2e8ea',
            textSecondary: '#9f8790',
            textMuted: '#6b535a',
            borderSubtle: 'rgba(207, 122, 138, 0.14)',
            borderMedium: 'rgba(207, 122, 138, 0.28)',
        },
    },
    {
        id: 'light-minimal',
        mode: 'light',
        name: { zh: '浅色极简', en: 'Light Minimal' },
        defaultAccentId: 'indigo',
        accentSwatches: LIGHT_ACCENT_SWATCHES,
        colors: {
            root: '#f4f6f4',
            surface: '#eef1ee',
            elevated: '#ffffff',
            panel: '#f7f8f6',
            textPrimary: '#18201e',
            textSecondary: '#52625d',
            textMuted: '#7b8984',
            borderSubtle: 'rgba(47, 125, 122, 0.18)',
            borderMedium: 'rgba(47, 125, 122, 0.32)',
        },
    },
    {
        id: 'high-contrast',
        mode: 'contrast',
        name: { zh: '高对比', en: 'High Contrast' },
        defaultAccentId: 'mint',
        accentSwatches: CONTRAST_ACCENT_SWATCHES,
        colors: {
            root: '#040806',
            surface: '#0b120f',
            elevated: '#111c17',
            panel: '#0e1713',
            textPrimary: '#f9fff9',
            textSecondary: '#cfe7d7',
            textMuted: '#8ba996',
            borderSubtle: 'rgba(117, 240, 178, 0.2)',
            borderMedium: 'rgba(117, 240, 178, 0.42)',
        },
    },
]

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

function defaultThemeConfig(): CardsThemeConfig {
    return {
        presetId: 'dark-gold',
        accentId: 'gold',
        headingFont: 'serif',
    }
}

function readStoredThemeConfig(raw: string | null): CardsThemeConfig {
    if (!raw) return defaultThemeConfig()
    if (isCardsTheme(raw)) {
        return configForTheme(raw, defaultThemeConfig().headingFont)
    }
    try {
        const parsed = JSON.parse(raw) as Partial<CardsThemeConfig>
        if (!isPresetId(parsed.presetId)) return defaultThemeConfig()
        const preset = getCardsThemePreset(parsed.presetId)
        const accentId = preset.accentSwatches.some((swatch) => swatch.id === parsed.accentId)
            ? parsed.accentId as string
            : preset.defaultAccentId
        const headingFont = isHeadingFont(parsed.headingFont) ? parsed.headingFont : defaultThemeConfig().headingFont
        return { presetId: parsed.presetId, accentId, headingFont }
    } catch {
        return defaultThemeConfig()
    }
}

function configForTheme(theme: CardsTheme, headingFont: CardsHeadingFont): CardsThemeConfig {
    const preset = getDefaultPresetForTheme(theme)
    return {
        presetId: preset.id,
        accentId: preset.defaultAccentId,
        headingFont,
    }
}

export function getCardsThemePreset(id: CardsThemePresetId): CardsThemePreset {
    return CARDS_THEME_PRESETS.find((preset) => preset.id === id) ?? CARDS_THEME_PRESETS[0]
}

export function getCardsAccent(preset: CardsThemePreset, accentId: string): CardsAccentSwatch {
    return (
        preset.accentSwatches.find((swatch) => swatch.id === accentId) ??
        preset.accentSwatches.find((swatch) => swatch.id === preset.defaultAccentId) ??
        preset.accentSwatches[0]
    )
}

function getDefaultPresetForTheme(theme: CardsTheme): CardsThemePreset {
    return CARDS_THEME_PRESETS.find((preset) => preset.mode === theme) ?? CARDS_THEME_PRESETS[0]
}

function isCardsTheme(value: string | null): value is CardsTheme {
    return !!value && THEMES.has(value as CardsTheme)
}

function isPresetId(value: unknown): value is CardsThemePresetId {
    return typeof value === 'string' && PRESET_IDS.has(value as CardsThemePresetId)
}

function isHeadingFont(value: unknown): value is CardsHeadingFont {
    return value === 'serif' || value === 'sans' || value === 'mono'
}
