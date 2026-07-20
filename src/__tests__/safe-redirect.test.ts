import { describe, expect, it } from 'vitest'

import { DEFAULT_REDIRECT, safeRedirect } from '@/lib/safeRedirect'

describe('safeRedirect default behavior (unchanged)', () => {
    it('falls back to /codesets when no fallback is given', () => {
        expect(DEFAULT_REDIRECT).toBe('/codesets')
        expect(safeRedirect(null)).toBe('/codesets')
        expect(safeRedirect(undefined)).toBe('/codesets')
        expect(safeRedirect('')).toBe('/codesets')
        expect(safeRedirect('   ')).toBe('/codesets')
    })

    it('accepts safe in-site paths', () => {
        expect(safeRedirect('/codesets')).toBe('/codesets')
        expect(safeRedirect('/paradigms/draft?assets=%5B%5D')).toBe('/paradigms/draft?assets=%5B%5D')
    })
})

describe('safeRedirect custom fallback', () => {
    it('uses the provided fallback for missing or invalid input', () => {
        expect(safeRedirect(null, '/paradigms')).toBe('/paradigms')
        expect(safeRedirect('', '/paradigms')).toBe('/paradigms')
        expect(safeRedirect('not-a-path', '/paradigms')).toBe('/paradigms')
    })

    it('still accepts safe in-site paths with a custom fallback', () => {
        expect(safeRedirect('/diagram-sets', '/paradigms')).toBe('/diagram-sets')
        expect(safeRedirect('/doc-collections', '/paradigms')).toBe('/doc-collections')
    })
})

describe('safeRedirect rejection rules hold with any fallback', () => {
    const attacks = [
        'https://attacker.example/pwned',
        'http://attacker.example',
        '//evil.com',
        '/\\evil.com',
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'vbscript:msgbox(1)',
        '\tjavascript:alert(1)',
    ]

    it.each(attacks)('rejects %s to the default /codesets', (raw) => {
        expect(safeRedirect(raw)).toBe('/codesets')
    })

    it.each(attacks)('rejects %s to the custom fallback', (raw) => {
        expect(safeRedirect(raw, '/paradigms')).toBe('/paradigms')
    })
})

describe('safeRedirect sanitizes the fallback itself', () => {
    it.each([
        'https://attacker.example',
        'http://attacker.example',
        '//evil.com',
        '/\\evil.com',
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'not-a-path',
        '',
        '   ',
    ])('falls back to /codesets when fallback is %s', (fallback) => {
        expect(safeRedirect(null, fallback)).toBe('/codesets')
        expect(safeRedirect('javascript:alert(1)', fallback)).toBe('/codesets')
    })

    it('keeps a valid raw even when the fallback is hostile', () => {
        expect(safeRedirect('/doc-collections', 'https://attacker.example')).toBe('/doc-collections')
        expect(safeRedirect('/diagram-sets', '//evil.com')).toBe('/diagram-sets')
    })

    it('still honors a valid custom fallback', () => {
        expect(safeRedirect(null, '/paradigms')).toBe('/paradigms')
        expect(safeRedirect('https://attacker.example', '/paradigms')).toBe('/paradigms')
    })
})
