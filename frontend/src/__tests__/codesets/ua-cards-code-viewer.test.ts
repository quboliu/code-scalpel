import { describe, expect, it } from 'vitest'

import {
    buildCodeViewerSegments,
    visibleCodeViewerText,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsCodeViewer'

describe('cardsCodeViewer', () => {
    it('returns all source lines in full mode and keeps highlighted range', () => {
        const segments = buildCodeViewerSegments('one\ntwo\nthree', { start: 2, end: 2 }, 'full')

        expect(segments).toEqual([
            { kind: 'line', lineNumber: 1, text: 'one', highlighted: false },
            { kind: 'line', lineNumber: 2, text: 'two', highlighted: true },
            { kind: 'line', lineNumber: 3, text: 'three', highlighted: false },
        ])
    })

    it('folds long files around symbol lines in focused mode', () => {
        const source = Array.from({ length: 20 }, (_, index) => `line-${index + 1}`).join('\n')
        const segments = buildCodeViewerSegments(source, { start: 10, end: 11 }, 'focused', 2)

        expect(segments[0]).toEqual({ kind: 'fold', omittedCount: 7 })
        expect(segments.at(-1)).toEqual({ kind: 'fold', omittedCount: 7 })
        expect(visibleCodeViewerText(segments)).toBe('line-8\nline-9\nline-10\nline-11\nline-12\nline-13')
    })

    it('clamps focused windows to available source lines', () => {
        const segments = buildCodeViewerSegments('one\ntwo\nthree', { start: -4, end: 20 }, 'focused', 2)

        expect(segments).toEqual([
            { kind: 'line', lineNumber: 1, text: 'one', highlighted: true },
            { kind: 'line', lineNumber: 2, text: 'two', highlighted: true },
            { kind: 'line', lineNumber: 3, text: 'three', highlighted: true },
        ])
    })
})
