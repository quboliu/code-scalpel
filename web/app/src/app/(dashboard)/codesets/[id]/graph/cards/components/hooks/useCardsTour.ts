import { useCallback, useMemo, useState } from 'react'

import type { CardsGraphModel } from '../../lib/cardsModel'

export function useCardsTour(model: CardsGraphModel, focusProjectNode: (nodeId: string | null) => void) {
    const [tourActive, setTourActive] = useState(false)
    const [tourIndex, setTourIndex] = useState(0)
    const currentLayer = tourActive && model.layers.length > 0
        ? model.layers[(tourIndex + model.layers.length) % model.layers.length]
        : null
    const tourHighlightedNodeIds = useMemo(() => currentLayer ? [currentLayer.nodeId] : [], [currentLayer])

    const goTourStep = useCallback((index: number) => {
        if (model.layers.length === 0) return
        const nextIndex = (index + model.layers.length) % model.layers.length
        setTourActive(true)
        setTourIndex(nextIndex)
        focusProjectNode(model.layers[nextIndex].nodeId)
    }, [focusProjectNode, model.layers])

    const endTour = useCallback(() => setTourActive(false), [])

    return {
        tourActive,
        tourIndex,
        tourHighlightedNodeIds,
        goTourStep,
        endTour,
    }
}
