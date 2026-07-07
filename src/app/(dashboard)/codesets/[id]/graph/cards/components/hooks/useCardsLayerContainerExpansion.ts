import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Viewport } from '@xyflow/react'

import type { CardsFlowNode, CardsGraphModel, CardsSelection } from '../../lib/cardsModel'
import { findCardsContainerForChildNode } from '../../lib/cardsContainerSearch'
import { cardsContainerIdsInViewport, type CardsViewportBounds } from '../../lib/cardsContainerViewport'
import { buildCardsLayerContainerSlice } from '../../lib/cardsLayerContainers'

export type CardsLayerContainerExpansionState = Record<string, string[]>

type UseCardsLayerContainerExpansionOptions = {
    activeLayerId: string | null
    activePackageId: string | null
    model: CardsGraphModel
}

export function useCardsLayerContainerExpansion({
    activeLayerId,
    activePackageId,
    model,
}: UseCardsLayerContainerExpansionOptions) {
    const [expandedLayerContainerIdsByLayer, setExpandedLayerContainerIdsByLayer] = useState<CardsLayerContainerExpansionState>({})
    const [pendingContainerFocusId, setPendingContainerFocusId] = useState<string | null>(null)
    const previousContainerZoomRef = useRef<number | null>(null)
    const containerZoomExpandTimeoutRef = useRef<number | null>(null)
    const autoExpandedLayerContainerIdsByLayerRef = useRef<Record<string, Set<string>>>({})
    const manualCollapsedLayerContainerIdsByLayerRef = useRef<Record<string, Set<string>>>({})

    const clearPendingContainerFocus = useCallback(() => {
        setPendingContainerFocusId(null)
    }, [])

    useEffect(() => {
        previousContainerZoomRef.current = null
        clearPendingContainerFocus()
        if (containerZoomExpandTimeoutRef.current !== null) {
            window.clearTimeout(containerZoomExpandTimeoutRef.current)
            containerZoomExpandTimeoutRef.current = null
        }
    }, [activeLayerId, activePackageId, clearPendingContainerFocus])

    useEffect(() => {
        return () => {
            if (containerZoomExpandTimeoutRef.current !== null) {
                window.clearTimeout(containerZoomExpandTimeoutRef.current)
            }
        }
    }, [])

    const activeExpandedLayerContainerIds = useMemo(() => (
        new Set(activeLayerId ? expandedLayerContainerIdsByLayer[activeLayerId] ?? [] : [])
    ), [activeLayerId, expandedLayerContainerIdsByLayer])

    const toggleLayerContainer = useCallback((containerId: string) => {
        if (!activeLayerId) return
        setExpandedLayerContainerIdsByLayer((current) => {
            const nextIds = new Set(current[activeLayerId] ?? [])
            if (nextIds.has(containerId)) {
                nextIds.delete(containerId)
                autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId]?.delete(containerId)
                const manualCollapsed = manualCollapsedLayerContainerIdsByLayerRef.current[activeLayerId] ?? new Set<string>()
                manualCollapsed.add(containerId)
                manualCollapsedLayerContainerIdsByLayerRef.current[activeLayerId] = manualCollapsed
            } else {
                nextIds.add(containerId)
                autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId]?.delete(containerId)
                manualCollapsedLayerContainerIdsByLayerRef.current[activeLayerId]?.delete(containerId)
                setPendingContainerFocusId(containerId)
            }
            return {
                ...current,
                [activeLayerId]: sortedContainerIds(nextIds),
            }
        })
    }, [activeLayerId])

    const expandLayerContainerForSelection = useCallback((selection: CardsSelection) => {
        if (selection.kind !== 'package') return
        const layer = model.layerByPackage.get(selection.id)
        if (!layer) return
        const layerSlice = model.packageOverviewByLayer.get(layer.id)
        if (!layerSlice) return
        const expandedContainerIds = new Set(expandedLayerContainerIdsByLayer[layer.id] ?? [])
        const containerSlice = buildCardsLayerContainerSlice(layerSlice.nodes, layerSlice.edges, {
            enabled: true,
            activeLayerId: layer.id,
            expandedContainerIds,
        })
        const container = findCardsContainerForChildNode(containerSlice.nodes, selection.nodeId)
        const containerId = typeof container?.data.containerId === 'string' ? container.data.containerId : null
        if (!containerId || expandedContainerIds.has(containerId)) return
        setExpandedLayerContainerIdsByLayer((current) => {
            const nextIds = new Set(current[layer.id] ?? [])
            if (nextIds.has(containerId)) return current
            nextIds.add(containerId)
            return {
                ...current,
                [layer.id]: sortedContainerIds(nextIds),
            }
        })
    }, [expandedLayerContainerIdsByLayer, model.layerByPackage, model.packageOverviewByLayer])

    const expandLayerContainersInViewport = useCallback((
        viewport: Viewport,
        bounds: CardsViewportBounds | undefined,
        visibleNodes: CardsFlowNode[],
    ) => {
        if (!activeLayerId || activePackageId || !bounds) return
        const previousZoom = previousContainerZoomRef.current
        previousContainerZoomRef.current = viewport.zoom
        if (previousZoom === null) return
        if (containerZoomExpandTimeoutRef.current !== null) window.clearTimeout(containerZoomExpandTimeoutRef.current)
        containerZoomExpandTimeoutRef.current = window.setTimeout(() => {
            if (viewport.zoom > 1) {
                const visibleContainerIds = cardsContainerIdsInViewport(visibleNodes, viewport, bounds)
                if (visibleContainerIds.length === 0) return
                setExpandedLayerContainerIdsByLayer((current) => {
                    const currentIds = new Set(current[activeLayerId] ?? [])
                    const autoExpanded = autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId] ?? new Set<string>()
                    const manualCollapsed = manualCollapsedLayerContainerIdsByLayerRef.current[activeLayerId] ?? new Set<string>()
                    let changed = false
                    for (const containerId of visibleContainerIds) {
                        if (manualCollapsed.has(containerId) || currentIds.has(containerId)) continue
                        currentIds.add(containerId)
                        autoExpanded.add(containerId)
                        changed = true
                    }
                    if (!changed) return current
                    autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId] = autoExpanded
                    return {
                        ...current,
                        [activeLayerId]: sortedContainerIds(currentIds),
                    }
                })
                return
            }

            if (viewport.zoom >= 0.6) return
            const autoExpanded = autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId]
            manualCollapsedLayerContainerIdsByLayerRef.current[activeLayerId] = new Set<string>()
            if (!autoExpanded || autoExpanded.size === 0) return
            setExpandedLayerContainerIdsByLayer((current) => {
                const currentIds = new Set(current[activeLayerId] ?? [])
                let changed = false
                for (const containerId of Array.from(autoExpanded)) {
                    if (!currentIds.delete(containerId)) continue
                    changed = true
                }
                autoExpandedLayerContainerIdsByLayerRef.current[activeLayerId] = new Set<string>()
                if (!changed) return current
                return {
                    ...current,
                    [activeLayerId]: sortedContainerIds(currentIds),
                }
            })
        }, 180)
    }, [activeLayerId, activePackageId])

    return {
        activeExpandedLayerContainerIds,
        pendingContainerFocusId,
        clearPendingContainerFocus,
        toggleLayerContainer,
        expandLayerContainerForSelection,
        expandLayerContainersInViewport,
    }
}

function sortedContainerIds(ids: Set<string>): string[] {
    return Array.from(ids).sort((a, b) => a.localeCompare(b))
}
