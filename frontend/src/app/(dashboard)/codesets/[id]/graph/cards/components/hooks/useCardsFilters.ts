import { useCallback, useMemo, useState } from 'react'

import type { CardsGraphModel, CardsNodeKind } from '../../lib/cardsModel'
import type { CardsDetailLevel } from '../../lib/cardsDetailLevel'
import { nodeKindsForCardsDetailLevel, resolveCardsDetailLevel } from '../../lib/cardsDetailLevel'
import { allEdgeCategories, areFiltersActive, createInitialFilterState } from '../../lib/cardsVisibleGraph'
import type { CardsFilterState } from '../../lib/cardsViewTypes'

export function useCardsFilters(model: CardsGraphModel, onFiltersChanged?: () => void) {
    const [filters, setFilters] = useState<CardsFilterState>(() => createInitialFilterState(model))
    const [filterPanelOpen, setFilterPanelOpen] = useState(false)
    const availableEdgeCategories = useMemo(() => allEdgeCategories(), [])
    const hasActiveFilters = useMemo(() => areFiltersActive(filters, model), [filters, model])
    const detailLevel = useMemo(() => resolveCardsDetailLevel(filters.nodeKinds), [filters.nodeKinds])

    const resetFilters = useCallback(() => {
        setFilters(createInitialFilterState(model))
        onFiltersChanged?.()
    }, [model, onFiltersChanged])

    const updateFilters = useCallback((next: (current: CardsFilterState) => CardsFilterState) => {
        setFilters((current) => next(current))
        onFiltersChanged?.()
    }, [onFiltersChanged])

    const toggleNodeKindFilter = useCallback((kind: CardsNodeKind) => {
        updateFilters((current) => ({
            ...current,
            nodeKinds: { ...current.nodeKinds, [kind]: !current.nodeKinds[kind] },
        }))
    }, [updateFilters])

    const applyDetailLevel = useCallback((level: CardsDetailLevel) => {
        updateFilters((current) => ({
            ...current,
            nodeKinds: nodeKindsForCardsDetailLevel(level),
        }))
    }, [updateFilters])

    const closeFilterPanel = useCallback(() => setFilterPanelOpen(false), [])

    return {
        filters,
        detailLevel,
        filterPanelOpen,
        setFilterPanelOpen,
        availableEdgeCategories,
        hasActiveFilters,
        resetFilters,
        updateFilters,
        toggleNodeKindFilter,
        applyDetailLevel,
        closeFilterPanel,
    }
}
