import { useCallback, useEffect, useState } from 'react'

export const CARDS_ONBOARDING_DISMISSED_STORAGE_KEY = 'ua-onboarding-dismissed-v1'
export const CARDS_ONBOARDING_LEGACY_DISMISSED_STORAGE_KEY = 'ua-cards-onboarding-dismissed'
export const CARDS_ONBOARDING_STEP_STORAGE_KEY = 'ua-cards-onboarding-step'

function readLocalStorage(key: string): string | null {
    if (typeof window === 'undefined') return null
    try {
        return window.localStorage.getItem(key)
    } catch {
        return null
    }
}

function writeLocalStorage(key: string, value: string): void {
    if (typeof window === 'undefined') return
    try {
        window.localStorage.setItem(key, value)
    } catch {
        // localStorage can be unavailable in private or embedded contexts.
    }
}

function clampOnboardingStep(step: number, stepCount?: number): number {
    if (!Number.isFinite(step)) return 0
    const normalizedStep = Math.max(0, Math.floor(step))
    if (!stepCount || stepCount < 1) return normalizedStep
    return Math.min(normalizedStep, stepCount - 1)
}

function readStoredStep(stepCount?: number): number {
    const stored = readLocalStorage(CARDS_ONBOARDING_STEP_STORAGE_KEY)
    if (stored === null) return 0
    const parsed = Number.parseInt(stored, 10)
    return clampOnboardingStep(parsed, stepCount)
}

function shouldForceShowOnboarding(): boolean {
    if (typeof window === 'undefined') return false
    try {
        const params = new URLSearchParams(window.location.search)
        return params.get('onboard') === 'force'
    } catch {
        return false
    }
}

function hasDismissedOnboarding(): boolean {
    const dismissed = readLocalStorage(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY) === '1'
    const legacyDismissed = readLocalStorage(CARDS_ONBOARDING_LEGACY_DISMISSED_STORAGE_KEY) === '1'
    if (!dismissed && legacyDismissed) {
        writeLocalStorage(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY, '1')
    }
    return dismissed || legacyDismissed
}

export function useCardsOnboarding(stepCount?: number) {
    const [showOnboarding, setShowOnboarding] = useState(false)
    const [stepIndex, setStepIndex] = useState(0)

    useEffect(() => {
        if (typeof window === 'undefined') return
        setStepIndex(readStoredStep(stepCount))
        if (shouldForceShowOnboarding() || !hasDismissedOnboarding()) {
            setShowOnboarding(true)
        }
    }, [stepCount])

    const openOnboarding = useCallback(() => setShowOnboarding(true), [])
    const closeOnboarding = useCallback(() => {
        setShowOnboarding(false)
    }, [])
    const dismissOnboarding = useCallback(() => {
        writeLocalStorage(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY, '1')
        setShowOnboarding(false)
    }, [])
    const setOnboardingStep = useCallback((step: number) => {
        const nextStep = clampOnboardingStep(step, stepCount)
        setStepIndex(nextStep)
        writeLocalStorage(CARDS_ONBOARDING_STEP_STORAGE_KEY, String(nextStep))
    }, [stepCount])

    return {
        showOnboarding,
        stepIndex,
        openOnboarding,
        closeOnboarding,
        dismissOnboarding,
        setOnboardingStep,
    }
}
