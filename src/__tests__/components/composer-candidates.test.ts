import { describe, expect, it } from 'vitest'
import { mergeCandidatesByKind, type GroupedCandidate } from '@/components/composer/useCandidates'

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
})
