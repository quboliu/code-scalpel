import { describe, expect, it } from 'vitest'
import { langColor, LANG_FALLBACK_COLOR, LANG_COLORS } from '@/lib/lang-color'

describe('langColor', () => {
    it('maps known languages to their GitHub linguist hex', () => {
        expect(langColor('TypeScript')).toBe('#3178c6')
        expect(langColor('go')).toBe('#00ADD8')
        expect(langColor('Python')).toBe('#3572A5')
        expect(langColor('polyglot')).toBe('#64748b')
    })

    it('is case-insensitive', () => {
        expect(langColor('RUST')).toBe(langColor('rust'))
        expect(langColor('Java')).toBe('#b07219')
    })

    it('treats cpp / c++ as the same color', () => {
        expect(langColor('cpp')).toBe(langColor('c++'))
    })

    it('falls back to neutral grey for unknown / empty', () => {
        expect(langColor('cobol')).toBe(LANG_FALLBACK_COLOR)
        expect(langColor(undefined)).toBe(LANG_FALLBACK_COLOR)
        expect(langColor('')).toBe(LANG_FALLBACK_COLOR)
    })

    it('all palette values are valid hex colors', () => {
        for (const v of Object.values(LANG_COLORS)) {
            expect(v).toMatch(/^#[0-9a-fA-F]{6}$/)
        }
    })
})
