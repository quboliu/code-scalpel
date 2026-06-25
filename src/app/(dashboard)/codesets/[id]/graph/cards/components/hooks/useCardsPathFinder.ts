import { useCallback, useEffect, useMemo, useState } from 'react'

import type { CardsGraphViewMode, PathFinderResult } from '../../lib/cardsViewTypes'

export function useCardsPathFinder(activeSource: CardsGraphViewMode = 'structural') {
    const [pathFinderOpen, setPathFinderOpen] = useState(false)
    const [pathFinderResultState, setPathFinderResultState] = useState<PathFinderResult | null>(null)
    const pathFinderResult = pathFinderResultState?.source === activeSource ? pathFinderResultState : null
    const pathFinderNodeIds = useMemo(() => new Set(pathFinderResult?.nodeIds ?? []), [pathFinderResult])
    const pathFinderEdgeIds = useMemo(() => new Set(pathFinderResult?.edgeIds ?? []), [pathFinderResult])

    useEffect(() => {
        setPathFinderResultState((current) => current?.source === activeSource ? current : null)
    }, [activeSource])

    const openPathFinder = useCallback(() => setPathFinderOpen(true), [])
    const closePathFinder = useCallback(() => {
        setPathFinderOpen(false)
        setPathFinderResultState(null)
    }, [])
    const resetPathFinder = useCallback(() => {
        setPathFinderResultState(null)
    }, [])
    const resetPathFinderView = useCallback(() => {
        setPathFinderResultState(null)
        setPathFinderOpen(false)
    }, [])
    const setPathFinderResult = useCallback((result: PathFinderResult | null) => {
        setPathFinderResultState(result?.source === activeSource ? result : null)
    }, [activeSource])

    return {
        pathFinderOpen,
        pathFinderResult,
        pathFinderNodeIds,
        pathFinderEdgeIds,
        openPathFinder,
        closePathFinder,
        resetPathFinder,
        resetPathFinderView,
        setPathFinderResult,
    }
}
