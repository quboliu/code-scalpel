import { useCallback, useState } from 'react'

import type { CardsGraphModel } from '../../lib/cardsModel'

export function useCardsTour(model: CardsGraphModel, focusProjectNode: (nodeId: string | null) => void) {
    const [tourActive, setTourActive] = useState(false)
    const [tourIndex, setTourIndex] = useState(0)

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
        goTourStep,
        endTour,
    }
}
