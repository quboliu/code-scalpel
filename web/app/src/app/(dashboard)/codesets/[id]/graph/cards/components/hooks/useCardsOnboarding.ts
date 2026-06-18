import { useCallback, useEffect, useState } from 'react'

export function useCardsOnboarding() {
    const [showOnboarding, setShowOnboarding] = useState(false)

    useEffect(() => {
        if (typeof window === 'undefined') return
        if (window.localStorage.getItem('ua-cards-onboarding-dismissed') !== '1') {
            setShowOnboarding(true)
        }
    }, [])

    const openOnboarding = useCallback(() => setShowOnboarding(true), [])
    const dismissOnboarding = useCallback((remember: boolean) => {
        if (remember && typeof window !== 'undefined') window.localStorage.setItem('ua-cards-onboarding-dismissed', '1')
        setShowOnboarding(false)
    }, [])

    return {
        showOnboarding,
        openOnboarding,
        dismissOnboarding,
    }
}
