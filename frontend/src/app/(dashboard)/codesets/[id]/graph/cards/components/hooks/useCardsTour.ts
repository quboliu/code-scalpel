import { useCallback, useEffect, useMemo, useState } from 'react'

import { cardsTourPrimaryNodeRef, type CardsTourNodeRef, type CardsTourStep } from '../../lib/cardsTour'
import type { CardsGraphViewMode } from '../../lib/cardsViewTypes'

export function useCardsTour(
    tourSource: CardsGraphViewMode,
    tourSteps: CardsTourStep[],
    focusTourNode: (target: CardsTourNodeRef | null) => void,
) {
    const [tourActive, setTourActive] = useState(false)
    const [activeTourSource, setActiveTourSource] = useState<CardsGraphViewMode | null>(null)
    const [tourIndex, setTourIndex] = useState(0)
    const stepCount = tourSteps.length
    const sourceActive = tourActive && activeTourSource === tourSource
    const currentStep = sourceActive && stepCount > 0
        ? tourSteps[Math.max(0, Math.min(tourIndex, stepCount - 1))]
        : null
    const tourHighlightedNodeRefs = useMemo(() => currentStep?.nodeRefs ?? [], [currentStep])
    const tourHighlightedNodeIds = useMemo(() => tourHighlightedNodeRefs.map((ref) => ref.nodeId), [tourHighlightedNodeRefs])

    useEffect(() => {
        if (activeTourSource === null || activeTourSource === tourSource) return
        if (tourActive) focusTourNode(null)
        setTourActive(false)
        setActiveTourSource(null)
        setTourIndex(0)
    }, [activeTourSource, focusTourNode, tourActive, tourSource])

    useEffect(() => {
        if (stepCount === 0) {
            if (sourceActive) focusTourNode(null)
            setTourActive(false)
            setActiveTourSource(null)
            setTourIndex(0)
            return
        }
        if (tourIndex >= stepCount) {
            setTourIndex(stepCount - 1)
        }
    }, [focusTourNode, sourceActive, stepCount, tourIndex])

    useEffect(() => {
        if (!sourceActive) return
        focusTourNode(cardsTourPrimaryNodeRef(currentStep))
    }, [currentStep, focusTourNode, sourceActive])

    const goTourStep = useCallback((index: number) => {
        if (stepCount === 0) return
        const nextIndex = Math.max(0, Math.min(index, stepCount - 1))
        const nextStep = tourSteps[nextIndex]
        if (!nextStep || nextStep.source !== tourSource) return
        setTourActive(true)
        setActiveTourSource(tourSource)
        setTourIndex(nextIndex)
        focusTourNode(cardsTourPrimaryNodeRef(nextStep))
    }, [focusTourNode, stepCount, tourSource, tourSteps])

    const nextTourStep = useCallback(() => {
        if (stepCount === 0) return
        if (!sourceActive) {
            goTourStep(0)
            return
        }
        if (tourIndex >= stepCount - 1) {
            setTourActive(false)
            setActiveTourSource(null)
            setTourIndex(0)
            focusTourNode(null)
            return
        }
        goTourStep(tourIndex + 1)
    }, [focusTourNode, goTourStep, sourceActive, stepCount, tourIndex])

    const previousTourStep = useCallback(() => {
        if (stepCount === 0 || !sourceActive) return
        goTourStep(Math.max(0, tourIndex - 1))
    }, [goTourStep, sourceActive, stepCount, tourIndex])

    const endTour = useCallback(() => {
        setTourActive(false)
        setActiveTourSource(null)
        setTourIndex(0)
        focusTourNode(null)
    }, [focusTourNode])

    return {
        tourActive: sourceActive,
        tourSource: activeTourSource,
        tourIndex,
        tourHighlightedNodeRefs,
        tourHighlightedNodeIds,
        goTourStep,
        nextTourStep,
        previousTourStep,
        endTour,
    }
}
