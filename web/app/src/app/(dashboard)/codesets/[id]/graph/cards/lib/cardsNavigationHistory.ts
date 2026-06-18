export const CARDS_NAVIGATION_HISTORY_LIMIT = 50

export type CardsNavigationContext = {
    activeLayerId: string | null
    activePackageId: string | null
    selectedNodeId: string | null
}

export type CardsNavigationHistoryPop = {
    context: CardsNavigationContext | null
    history: CardsNavigationContext[]
}

export function sameCardsNavigationContext(left: CardsNavigationContext, right: CardsNavigationContext): boolean {
    return left.activeLayerId === right.activeLayerId
        && left.activePackageId === right.activePackageId
        && left.selectedNodeId === right.selectedNodeId
}

export function pushCardsNavigationContext(
    history: CardsNavigationContext[],
    current: CardsNavigationContext,
    next: CardsNavigationContext,
    limit = CARDS_NAVIGATION_HISTORY_LIMIT,
): CardsNavigationContext[] {
    if (sameCardsNavigationContext(current, next)) return history
    if (history.length > 0 && sameCardsNavigationContext(history[history.length - 1], current)) return history
    const nextHistory = [...history, current]
    return nextHistory.length > limit ? nextHistory.slice(nextHistory.length - limit) : nextHistory
}

export function popCardsNavigationHistory(history: CardsNavigationContext[]): CardsNavigationHistoryPop {
    if (history.length === 0) return { context: null, history }
    return {
        context: history[history.length - 1],
        history: history.slice(0, -1),
    }
}
