import { describe, expect, it } from 'vitest'
import {
    mergeCandidatesByKind,
    mergeCandidatesWithSections,
    type GroupedCandidate,
} from '@/components/composer/useCandidates'

const item = (kind: GroupedCandidate['kind'], id: string): GroupedCandidate => ({
    kind,
    item: { id, name: id },
})

describe('mergeCandidatesByKind', () => {
    it('round-robins kinds so later resource types are not starved by earlier kinds', () => {
        const got = mergeCandidatesByKind(
            [
                Array.from({ length: 10 }, (_, i) => item('codeset', `c${i}`)),
                Array.from({ length: 10 }, (_, i) => item('diagram_set', `d${i}`)),
                Array.from({ length: 10 }, (_, i) => item('document', `doc${i}`)),
                [item('writing_paradigm', 'w0'), item('writing_paradigm', 'w1')],
            ],
            12,
        )

        expect(got.map((x) => x.kind)).toEqual([
            'codeset',
            'diagram_set',
            'document',
            'writing_paradigm',
            'codeset',
            'diagram_set',
            'document',
            'writing_paradigm',
            'codeset',
            'diagram_set',
            'document',
            'codeset',
        ])
        expect(got.some((x) => x.item.id === 'w1')).toBe(true)
    })

    it('keeps opt-in sections contiguous and preserves legacy round-robin order', () => {
        const paradigm = { ...item('paradigm', 'p1'), sectionKey: 'p', sectionLabel: 'Paradigms' }
        const asset = { ...item('asset', 'a1'), sectionKey: 'a', sectionLabel: 'Assets' }
        const got = mergeCandidatesWithSections([
            { section: { key: 'p', label: 'Paradigms' }, items: [paradigm] },
            { section: { key: 'a', label: 'Assets' }, items: [asset] },
            { items: [item('codeset', 'c1'), item('codeset', 'c2')] },
            { items: [item('document', 'd1'), item('document', 'd2')] },
        ])

        expect(got.map((candidate) => candidate.item.id)).toEqual([
            'p1',
            'a1',
            'c1',
            'd1',
            'c2',
            'd2',
        ])
    })

    it('keeps the full legacy quota when S4b sections opt in', () => {
        const sectionItems = Array.from({ length: 8 }, (_, index) => ({
            ...item('paradigm', `p${index}`),
            sectionKey: 'p',
            sectionLabel: 'Paradigms',
        }))
        const legacyCodesets = Array.from({ length: 8 }, (_, index) => item('codeset', `c${index}`))
        const legacyDocuments = Array.from({ length: 8 }, (_, index) => item('document', `d${index}`))
        const legacyDiagrams = Array.from({ length: 8 }, (_, index) => item('diagram_set', `g${index}`))

        const got = mergeCandidatesWithSections([
            { section: { key: 'p', label: 'Paradigms' }, items: sectionItems },
            { items: legacyCodesets },
            { items: legacyDocuments },
            { items: legacyDiagrams },
        ], 24)

        expect(got.slice(0, 8).every((candidate) => candidate.kind === 'paradigm')).toBe(true)
        expect(got.slice(8)).toHaveLength(24)
        expect(got.slice(8, 14).map((candidate) => candidate.item.id)).toEqual([
            'c0', 'd0', 'g0', 'c1', 'd1', 'g1',
        ])
    })
})
