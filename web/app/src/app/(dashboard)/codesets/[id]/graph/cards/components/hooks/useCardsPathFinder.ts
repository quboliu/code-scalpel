import { useCallback, useMemo, useState } from 'react'

import type { PathFinderResult } from '../../lib/cardsViewTypes'

export function useCardsPathFinder() {
    const [pathFinderOpen, setPathFinderOpen] = useState(false)
    const [pathFinderResult, setPathFinderResult] = useState<PathFinderResult | null>(null)
    const pathFinderNodeIds = useMemo(() => new Set(pathFinderResult?.nodeIds ?? []), [pathFinderResult])
    const pathFinderEdgeIds = useMemo(() => new Set(pathFinderResult?.edgeIds ?? []), [pathFinderResult])

    const openPathFinder = useCallback(() => setPathFinderOpen(true), [])
    const closePathFinder = useCallback(() => {
        setPathFinderOpen(false)
        setPathFinderResult(null)
    }, [])
    const resetPathFinder = useCallback(() => {
        setPathFinderResult(null)
    }, [])
    const resetPathFinderView = useCallback(() => {
        setPathFinderResult(null)
        setPathFinderOpen(false)
    }, [])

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
