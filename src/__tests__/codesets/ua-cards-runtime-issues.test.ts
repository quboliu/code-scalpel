import { describe, expect, it } from 'vitest'

import type { CardsGraphIssue } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import { appendCardsRuntimeIssues } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsRuntimeIssues'

describe('Cards runtime issues', () => {
    it('deduplicates layout issues before they reach the warning banner', () => {
        const issue: CardsGraphIssue = {
            level: 'fatal',
            category: 'cards-domain-elk-layout-failed',
            message: 'Cards domain detail layout failed; fallback positions were used.',
        }
        const other: CardsGraphIssue = {
            level: 'auto-corrected',
            category: 'elk-missing-dimensions',
            message: 'Fallback dimensions were used.',
        }

        const first = appendCardsRuntimeIssues([], [issue])
        const second = appendCardsRuntimeIssues(first, [issue, other])

        expect(first).toEqual([issue])
        expect(second).toEqual([issue, other])
    })
})
