import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CardsOnboardingOverlay } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsOnboardingOverlay'
import {
    CARDS_ONBOARDING_DISMISSED_STORAGE_KEY,
    CARDS_ONBOARDING_LEGACY_DISMISSED_STORAGE_KEY,
    CARDS_ONBOARDING_STEP_STORAGE_KEY,
    useCardsOnboarding,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsOnboarding'
import { getCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'

describe('useCardsOnboarding UA dismiss parity', () => {
    beforeEach(() => {
        window.localStorage.clear()
        window.history.replaceState(null, '', '/')
    })

    it('persists a remembered dismiss so Cards is not covered again on remount', async () => {
        const { unmount } = render(<OnboardingProbe />)

        await waitFor(() => {
            expect(screen.getByTestId('onboarding-state').textContent).toBe('true:0')
        })

        fireEvent.click(screen.getByText('dismiss'))

        expect(screen.getByTestId('onboarding-state').textContent).toBe('false:0')
        expect(window.localStorage.getItem(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY)).toBe('1')
        expect(window.localStorage.getItem(CARDS_ONBOARDING_LEGACY_DISMISSED_STORAGE_KEY)).toBeNull()

        unmount()
        render(<OnboardingProbe />)

        await waitFor(() => {
            expect(screen.getByTestId('onboarding-state').textContent).toBe('false:0')
        })
    })

    it('temporarily closes without writing dismissed so first-visit users can see it again', async () => {
        const { unmount } = render(<OnboardingProbe />)

        await waitFor(() => {
            expect(screen.getByTestId('onboarding-state').textContent).toBe('true:0')
        })

        fireEvent.click(screen.getByText('close'))

        expect(screen.getByTestId('onboarding-state').textContent).toBe('false:0')
        expect(window.localStorage.getItem(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY)).toBeNull()
        expect(window.localStorage.getItem(CARDS_ONBOARDING_LEGACY_DISMISSED_STORAGE_KEY)).toBeNull()

        unmount()
        render(<OnboardingProbe />)

        await waitFor(() => {
            expect(screen.getByTestId('onboarding-state').textContent).toBe('true:0')
        })
    })

    it('uses the UA canonical dismissed key while allowing manual replay', async () => {
        window.localStorage.setItem(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY, '1')
        render(<OnboardingProbe />)

        await waitFor(() => {
            expect(screen.getByTestId('onboarding-state').textContent).toBe('false:0')
        })

        fireEvent.click(screen.getByText('open'))

        expect(screen.getByTestId('onboarding-state').textContent).toBe('true:0')
        expect(window.localStorage.getItem(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY)).toBe('1')
    })

    it('keeps legacy dismissed users quiet and migrates them to the UA key', async () => {
        window.localStorage.setItem(CARDS_ONBOARDING_LEGACY_DISMISSED_STORAGE_KEY, '1')
        render(<OnboardingProbe />)

        await waitFor(() => {
            expect(screen.getByTestId('onboarding-state').textContent).toBe('false:0')
        })

        expect(window.localStorage.getItem(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY)).toBe('1')
        expect(window.localStorage.getItem(CARDS_ONBOARDING_LEGACY_DISMISSED_STORAGE_KEY)).toBe('1')

        fireEvent.click(screen.getByText('open'))

        expect(screen.getByTestId('onboarding-state').textContent).toBe('true:0')
    })

    it('forces onboarding from the UA query even after a remembered dismiss', async () => {
        window.history.replaceState(null, '', '/codesets/demo/graph/cards?onboard=force')
        window.localStorage.setItem(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY, '1')
        render(<OnboardingProbe />)

        await waitFor(() => {
            expect(screen.getByTestId('onboarding-state').textContent).toBe('true:0')
        })

        expect(window.localStorage.getItem(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY)).toBe('1')
    })

    it('persists the guided step across closes and manual reopens', async () => {
        render(<OnboardingProbe />)

        await waitFor(() => {
            expect(screen.getByTestId('onboarding-state').textContent).toBe('true:0')
        })

        fireEvent.click(screen.getByText('step-1'))
        fireEvent.click(screen.getByText('dismiss'))
        fireEvent.click(screen.getByText('open'))

        expect(screen.getByTestId('onboarding-state').textContent).toBe('true:1')
        expect(window.localStorage.getItem(CARDS_ONBOARDING_STEP_STORAGE_KEY)).toBe('1')
    })

    it('does not throw when localStorage writes are blocked', async () => {
        const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('blocked')
        })

        render(<OnboardingProbe />)

        await waitFor(() => {
            expect(screen.getByTestId('onboarding-state').textContent).toBe('true:0')
        })

        expect(() => fireEvent.click(screen.getByText('dismiss'))).not.toThrow()
        expect(screen.getByTestId('onboarding-state').textContent).toBe('false:0')

        setItem.mockRestore()
    })
})

describe('CardsOnboardingOverlay UA close parity', () => {
    const locale = getCardsLocale('zh')

    it('routes Escape, backdrop, close, skip, and finish with UA remember intent', () => {
        const onDismiss = vi.fn()
        render(
            <CardsOnboardingOverlay
                locale={locale}
                stepIndex={locale.onboarding.length - 1}
                onStepChange={vi.fn()}
                onDismiss={onDismiss}
            />,
        )

        fireEvent.keyDown(document, { key: 'Escape' })
        fireEvent.click(screen.getByLabelText(locale.common.onboardingClose))
        fireEvent.click(screen.getByText(locale.common.onboardingSkip))
        fireEvent.click(screen.getByText(locale.common.onboardingFinish))
        fireEvent.click(document.querySelector('[data-testid="ua-cards-onboarding-overlay"]')!)

        expect(onDismiss).toHaveBeenCalledTimes(5)
        expect(onDismiss).toHaveBeenNthCalledWith(1, false)
        expect(onDismiss).toHaveBeenNthCalledWith(2, false)
        expect(onDismiss).toHaveBeenNthCalledWith(3, true)
        expect(onDismiss).toHaveBeenNthCalledWith(4, true)
        expect(onDismiss).toHaveBeenNthCalledWith(5, false)
    })

    it('emits controlled step changes for guided progress', () => {
        const onStepChange = vi.fn()
        const { rerender } = render(
            <CardsOnboardingOverlay
                locale={locale}
                stepIndex={0}
                onStepChange={onStepChange}
                onDismiss={vi.fn()}
            />,
        )

        fireEvent.click(screen.getByText(locale.common.onboardingNext))

        expect(onStepChange).toHaveBeenCalledWith(1)

        rerender(
            <CardsOnboardingOverlay
                locale={locale}
                stepIndex={1}
                onStepChange={onStepChange}
                onDismiss={vi.fn()}
            />,
        )
        fireEvent.click(screen.getByText(locale.common.onboardingPrev))

        expect(onStepChange).toHaveBeenCalledWith(0)
    })
})

function OnboardingProbe() {
    const onboarding = useCardsOnboarding()
    return (
        <div>
            <span data-testid="onboarding-state">
                {String(onboarding.showOnboarding)}:{onboarding.stepIndex}
            </span>
            <button type="button" onClick={onboarding.openOnboarding}>open</button>
            <button type="button" onClick={onboarding.closeOnboarding}>close</button>
            <button type="button" onClick={onboarding.dismissOnboarding}>dismiss</button>
            <button type="button" onClick={() => onboarding.setOnboardingStep(1)}>step-1</button>
        </div>
    )
}
