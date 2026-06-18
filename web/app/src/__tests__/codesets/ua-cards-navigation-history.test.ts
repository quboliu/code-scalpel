import { describe, expect, it } from 'vitest'

import {
    popCardsNavigationHistory,
    pushCardsNavigationContext,
    type CardsNavigationContext,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsNavigationHistory'

describe('cardsNavigationHistory', () => {
    it('does not push unchanged or adjacent duplicate contexts', () => {
        const overview = ctx()
        const layer = ctx('layer-a')

        expect(pushCardsNavigationContext([], overview, overview)).toEqual([])
        expect(pushCardsNavigationContext([overview], overview, layer)).toEqual([overview])
    })

    it('pushes current context and pops it back later', () => {
        const overview = ctx()
        const layer = ctx('layer-a')
        const pkg = ctx('layer-a', 'pkg-a')

        const first = pushCardsNavigationContext([], overview, layer)
        const second = pushCardsNavigationContext(first, layer, pkg)

        expect(second).toEqual([overview, layer])
        expect(popCardsNavigationHistory(second)).toEqual({ context: layer, history: [overview] })
        expect(popCardsNavigationHistory([overview])).toEqual({ context: overview, history: [] })
        expect(popCardsNavigationHistory([])).toEqual({ context: null, history: [] })
    })

    it('keeps only the newest entries when the limit is exceeded', () => {
        const history = Array.from({ length: 4 }, (_, index) => ctx(`layer-${index}`))
        const next = pushCardsNavigationContext(history, ctx('layer-4'), ctx('layer-5'), 3)

        expect(next).toEqual([ctx('layer-2'), ctx('layer-3'), ctx('layer-4')])
    })
})

function ctx(activeLayerId: string | null = null, activePackageId: string | null = null, selectedNodeId: string | null = null): CardsNavigationContext {
    return { activeLayerId, activePackageId, selectedNodeId }
}
