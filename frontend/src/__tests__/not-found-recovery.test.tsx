import { fireEvent, render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { AbstractIntlMessages } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NotFoundRecovery } from '@/app/_components/not-found-recovery'

const mocks = vi.hoisted(() => ({
    back: vi.fn(),
    pathname: '/no-such-page',
}))

vi.mock('next/navigation', () => ({
    usePathname: () => mocks.pathname,
    useRouter: () => ({ back: mocks.back }),
}))

const messages = {
    common: {
        errorBoundary: {
            goBack: 'Go back',
            templatesMoved: 'Templates have moved.',
            templatesMovedLink: 'Browse diagram sets',
        },
    },
} as unknown as AbstractIntlMessages

function setReferrer(value: string) {
    Object.defineProperty(document, 'referrer', { value, configurable: true })
}

function setHistoryLength(value: number) {
    Object.defineProperty(window.history, 'length', { value, configurable: true })
}

function renderRecovery() {
    return render(
        <NextIntlClientProvider locale="en" messages={messages}>
            <NotFoundRecovery />
        </NextIntlClientProvider>,
    )
}

describe('NotFoundRecovery', () => {
    beforeEach(() => {
        mocks.pathname = '/no-such-page'
        mocks.back.mockClear()
        setReferrer('')
        setHistoryLength(1)
    })

    afterEach(() => {
        setReferrer('')
        setHistoryLength(1)
    })

    it('shows the current path', () => {
        mocks.pathname = '/no-such-page'

        renderRecovery()

        expect(screen.getByTestId('app-not-found-path').textContent).toBe('/no-such-page')
    })

    it('shows goBack only for same-origin referrer with history depth > 1', () => {
        setReferrer(`${window.location.origin}/codesets`)
        setHistoryLength(2)

        renderRecovery()

        const backButton = screen.getByTestId('app-not-found-back')
        expect(backButton).not.toBeNull()
        expect(backButton.className).toContain('min-h-11')
    })

    it('hides goBack for a cross-origin referrer', () => {
        setReferrer('https://evil.example.com/page')
        setHistoryLength(2)

        renderRecovery()

        expect(screen.queryByTestId('app-not-found-back')).toBeNull()
    })

    it('hides goBack when history is too short', () => {
        setReferrer(`${window.location.origin}/codesets`)
        setHistoryLength(1)

        renderRecovery()

        expect(screen.queryByTestId('app-not-found-back')).toBeNull()
    })

    it('hides goBack when the referrer is empty', () => {
        setReferrer('')
        setHistoryLength(5)

        renderRecovery()

        expect(screen.queryByTestId('app-not-found-back')).toBeNull()
    })

    it('calls router.back() on goBack click', () => {
        setReferrer(`${window.location.origin}/codesets`)
        setHistoryLength(3)

        renderRecovery()
        fireEvent.click(screen.getByTestId('app-not-found-back'))

        expect(mocks.back).toHaveBeenCalledTimes(1)
    })

    it.each(['/templates', '/templates/foo', '/doc-templates', '/doc-templates/bar'])(
        'shows templatesMoved with the diagram-sets link for legacy path %s',
        (path) => {
            mocks.pathname = path

            renderRecovery()

            expect(screen.queryByTestId('app-not-found-moved')).not.toBeNull()
            const movedLink = screen.getByTestId('app-not-found-moved-link')
            expect(movedLink.getAttribute('href')).toBe('/diagram-sets')
            expect(movedLink.className).toContain('min-h-11')
        },
    )

    it.each(['/templatesx', '/doc-templatesx', '/codesets'])(
        'does not show templatesMoved for non-legacy path %s',
        (path) => {
            mocks.pathname = path

            renderRecovery()

            expect(screen.queryByTestId('app-not-found-moved')).toBeNull()
            expect(screen.queryByTestId('app-not-found-moved-link')).toBeNull()
        },
    )
})
