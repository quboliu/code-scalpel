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
        const nextIndex = Math.max(0, Math.min(index, model.layers.length - 1))
        setTourActive(true)
        setTourIndex(nextIndex)
        focusProjectNode(model.layers[nextIndex].nodeId)
    }, [focusProjectNode, model.layers])

    const nextTourStep = useCallback(() => {
        if (model.layers.length === 0) return
        if (!tourActive) {
            goTourStep(0)
            return
        }
        if (tourIndex >= model.layers.length - 1) {
            setTourActive(false)
            setTourIndex(0)
            focusProjectNode(null)
            return
        }
        goTourStep(tourIndex + 1)
    }, [focusProjectNode, goTourStep, model.layers.length, tourActive, tourIndex])

    const previousTourStep = useCallback(() => {
        if (model.layers.length === 0 || !tourActive) return
        goTourStep(Math.max(0, tourIndex - 1))
    }, [goTourStep, model.layers.length, tourActive, tourIndex])

    const endTour = useCallback(() => {
        setTourActive(false)
        setTourIndex(0)
        focusProjectNode(null)
    }, [focusProjectNode])

    return {
        tourActive,
        tourIndex,
        tourHighlightedNodeIds,
        goTourStep,
        nextTourStep,
        previousTourStep,
        endTour,
    }
}
