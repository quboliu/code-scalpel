import { describe, expect, it } from 'vitest'

import type { CardsFlowEdge } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import {
    allEdgeCategories,
    createInitialFilterState,
    edgeCategoriesForRelType,
    isEdgeAllowedByFilters,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph'
import type { CardsEdgeCategory, CardsFilterState } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes'

describe('ua cards edge category filters', () => {
    it('exposes the UA edge category set', () => {
        expect(allEdgeCategories()).toEqual([
            'structural',
            'behavioral',
            'data-flow',
            'dependencies',
            'semantic',
            'infrastructure',
            'domain',
            'knowledge',
        ])
    })

    it('maps relType values to UA categories case-insensitively', () => {
        expect(edgeCategoriesForRelType('CALLS')).toEqual(['behavioral'])
        expect(edgeCategoriesForRelType('contains')).toEqual(['structural'])
        expect(edgeCategoriesForRelType('reads_from')).toEqual(['data-flow'])
        expect(edgeCategoriesForRelType('mentions')).toEqual(['knowledge'])
        expect(edgeCategoriesForRelType('links_to')).toEqual(['knowledge'])
        expect(edgeCategoriesForRelType('unknown_relation')).toEqual([])
    })

    it('filters known relation types by category', () => {
        const filters = disableCategories('behavioral')

        expect(isEdgeAllowedByFilters(edge('CALLS'), filters)).toBe(false)
        expect(isEdgeAllowedByFilters(edge('contains'), filters)).toBe(true)
    })

    it('keeps unknown relation types visible for compatibility', () => {
        const filters = disableCategories(...allEdgeCategories())

        expect(isEdgeAllowedByFilters(edge('unknown_relation'), filters)).toBe(true)
    })

    it('keeps aggregated edges when any known relType category is enabled', () => {
        expect(isEdgeAllowedByFilters(edge('CALLS, contains'), disableCategories('behavioral'))).toBe(true)
        expect(isEdgeAllowedByFilters(edge('CALLS, contains'), disableCategories('behavioral', 'structural'))).toBe(false)
        expect(isEdgeAllowedByFilters(edge('CALLS, unknown_relation'), disableCategories('behavioral'))).toBe(true)
    })
})

function edge(relType: string): CardsFlowEdge {
    return {
        id: `edge:${relType}`,
        source: 'a',
        target: 'b',
        data: {
            kind: 'relation',
            relType,
            sourceEntity: 'a',
            targetEntity: 'b',
        },
    }
}

function disableCategories(...categories: CardsEdgeCategory[]): CardsFilterState {
    const filters = createInitialFilterState({} as Parameters<typeof createInitialFilterState>[0])
    const disabled = new Set(categories)
    return {
        ...filters,
        edgeCategories: Object.fromEntries(
            allEdgeCategories().map((category) => [category, !disabled.has(category)]),
        ) as CardsFilterState['edgeCategories'],
    }
}
