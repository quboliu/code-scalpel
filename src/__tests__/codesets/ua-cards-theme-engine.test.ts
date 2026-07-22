import { describe, expect, it } from 'vitest'

import {
    buildCardsThemeVariables,
    hexToRgb,
    resolveCardsStatusShellPresetId,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsThemeEngine'
import {
    getCardsAccent,
    getCardsThemePreset,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsTheme'
import {
    defaultThemeConfig,
    readStoredThemeConfig,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsThemeRegistry'

describe('Cards theme engine UA parity', () => {
    it('exports UA color variables, derived accent variables, and Cards aliases', () => {
        const preset = getCardsThemePreset('dark-gold')
        const accent = getCardsAccent(preset, 'gold')
        const variables = buildCardsThemeVariables(preset, accent, 'serif')

        expect(variables['--color-root']).toBe('#0a0a0a')
        expect(variables['--color-accent']).toBe('#d4a574')
        expect(variables['--color-node-file']).toBe('#4a7c9b')
        expect(variables['--glass-bg']).toBe('rgba(20, 20, 20, 0.8)')
        expect(variables['--glow-accent-strong']).toBe('rgba(212, 165, 116, 0.4)')
        expect(variables['--color-edge']).toBe('rgba(212, 165, 116, 0.3)')
        expect(variables['--kbd-bg']).toBe('rgba(212, 165, 116, 0.1)')
        expect(variables['--font-heading']).toBe('var(--font-serif)')
        expect(variables['--ua-root']).toBe(variables['--color-root'])
        expect(variables['--ua-accent']).toBe(variables['--color-accent'])
        expect(variables['--ua-heading-font']).toBe('var(--font-serif)')
    })

    it('derives light theme variables with UA light glass opacity', () => {
        const preset = getCardsThemePreset('light-minimal')
        const accent = getCardsAccent(preset, 'indigo')
        const variables = buildCardsThemeVariables(preset, accent, 'sans')

        expect(variables['--color-root']).toBe('#f4f6f4')
        expect(variables['--color-border-subtle']).toBe('rgba(74, 111, 165, 0.1)')
        expect(variables['--glass-bg']).toBe('rgba(255, 255, 255, 0.8)')
        expect(variables['--font-heading']).toBe('var(--font-sans)')
        expect(variables['--color-node-file']).toBe('#3a6a87')
    })

    it('normalizes shorthand hex colors for derived variables', () => {
        expect(hexToRgb('#abc')).toBe('170, 187, 204')
    })

    it('maps the site theme preference to status shell presets', () => {
        expect(resolveCardsStatusShellPresetId('light')).toBe('light-minimal')
        expect(resolveCardsStatusShellPresetId('dark')).toBe('dark-gold')

        const lightPreset = getCardsThemePreset(resolveCardsStatusShellPresetId('light'))
        const lightAccent = getCardsAccent(lightPreset, lightPreset.defaultAccentId)
        const lightVariables = buildCardsThemeVariables(lightPreset, lightAccent, 'serif')
        expect(lightVariables['--ua-root']).toBe('#f4f6f4')
        expect(lightVariables['--glass-bg']).toBe('rgba(255, 255, 255, 0.8)')

        const darkPreset = getCardsThemePreset(resolveCardsStatusShellPresetId('dark'))
        const darkAccent = getCardsAccent(darkPreset, darkPreset.defaultAccentId)
        const darkVariables = buildCardsThemeVariables(darkPreset, darkAccent, 'serif')
        expect(darkVariables['--ua-root']).toBe('#0a0a0a')
        expect(darkVariables['--glass-bg']).toBe('rgba(20, 20, 20, 0.8)')
    })

    it('normalizes stored theme config from legacy and structured values', () => {
        expect(readStoredThemeConfig('light')).toEqual({
            presetId: 'light-minimal',
            accentId: 'indigo',
            headingFont: 'serif',
        })
        expect(readStoredThemeConfig(JSON.stringify({
            presetId: 'dark-ocean',
            accentId: 'teal',
            headingFont: 'mono',
        }))).toEqual({
            presetId: 'dark-ocean',
            accentId: 'teal',
            headingFont: 'mono',
        })
        expect(readStoredThemeConfig(JSON.stringify({
            presetId: 'dark-ocean',
            accentId: 'missing',
            headingFont: 'bad',
        }))).toEqual({
            presetId: 'dark-ocean',
            accentId: 'ocean',
            headingFont: 'serif',
        })
        expect(readStoredThemeConfig('{bad')).toEqual(defaultThemeConfig())
    })
})
