import { render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { AbstractIntlMessages } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TopNavbar } from '@/components/layout/top-navbar'
import { I18nProvider } from '@/lib/i18n'
import { useAuthStore } from '@/stores/useAuthStore'
import enMessages from '../../../messages/en.json'

const push = vi.fn()
const refresh = vi.fn()

vi.mock('next/navigation', async () => {
    const actual = await vi.importActual<typeof import('next/navigation')>('next/navigation')
    return {
        ...actual,
        usePathname: () => '/codesets',
        useRouter: () => ({
            push,
            replace: vi.fn(),
            prefetch: vi.fn(),
            refresh,
        }),
    }
})

function renderNavbar() {
    return render(
        <NextIntlClientProvider locale="en" messages={enMessages as unknown as AbstractIntlMessages}>
            <I18nProvider>
                <TopNavbar />
            </I18nProvider>
        </NextIntlClientProvider>
    )
}

function brandLink() {
    return screen.getByRole('link', { name: /Code Scalpel/i })
}

describe('TopNavbar brand link', () => {
    beforeEach(() => {
        useAuthStore.setState({
            user: null,
            token: null,
            isLoading: false,
            isAuthenticated: false,
        })
        window.localStorage.clear()
        vi.clearAllMocks()
    })

    afterEach(() => {
        window.localStorage.clear()
    })

    it('keeps authenticated users in the codesets area', () => {
        useAuthStore.setState({
            user: { id: '1', email: 'user@example.com', display_name: 'User' },
            token: 'test-token',
            isAuthenticated: true,
        })

        renderNavbar()

        expect(brandLink().getAttribute('href')).toBe('/codesets')
    })

    it('keeps the public home link for unauthenticated users', () => {
        renderNavbar()

        expect(brandLink().getAttribute('href')).toBe('/')
    })
})
