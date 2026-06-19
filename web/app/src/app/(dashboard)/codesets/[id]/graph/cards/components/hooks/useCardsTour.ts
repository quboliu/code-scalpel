import { useCallback, useEffect, useMemo, useState } from 'react'

import type { CardsTourStep } from '../../lib/cardsTour'

export function useCardsTour(tourSteps: CardsTourStep[], focusTourNode: (nodeId: string | null) => void) {
    const [tourActive, setTourActive] = useState(false)
    const [tourIndex, setTourIndex] = useState(0)
    const stepCount = tourSteps.length
    const currentStep = tourActive && stepCount > 0
        ? tourSteps[Math.max(0, Math.min(tourIndex, stepCount - 1))]
        : null
    const tourHighlightedNodeIds = useMemo(() => currentStep?.nodeIds ?? [], [currentStep])

    useEffect(() => {
        if (stepCount === 0) {
            if (tourActive) focusTourNode(null)
            setTourActive(false)
            setTourIndex(0)
            return
        }
        if (tourIndex >= stepCount) {
            setTourIndex(stepCount - 1)
        }
    }, [focusTourNode, stepCount, tourActive, tourIndex])

    useEffect(() => {
        if (!tourActive) return
        focusTourNode(currentStep?.nodeIds[0] ?? null)
    }, [currentStep, focusTourNode, tourActive])

    const goTourStep = useCallback((index: number) => {
        if (stepCount === 0) return
        const nextIndex = Math.max(0, Math.min(index, stepCount - 1))
        setTourActive(true)
        setTourIndex(nextIndex)
        focusTourNode(tourSteps[nextIndex]?.nodeIds[0] ?? null)
    }, [focusTourNode, stepCount, tourSteps])

    const nextTourStep = useCallback(() => {
        if (stepCount === 0) return
        if (!tourActive) {
            goTourStep(0)
            return
        }
        if (tourIndex >= stepCount - 1) {
            setTourActive(false)
            setTourIndex(0)
            focusTourNode(null)
            return
        }
        goTourStep(tourIndex + 1)
    }, [focusTourNode, goTourStep, stepCount, tourActive, tourIndex])

    const previousTourStep = useCallback(() => {
        if (stepCount === 0 || !tourActive) return
        goTourStep(Math.max(0, tourIndex - 1))
    }, [goTourStep, stepCount, tourActive, tourIndex])

    const endTour = useCallback(() => {
        setTourActive(false)
        setTourIndex(0)
        focusTourNode(null)
    }, [focusTourNode])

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
