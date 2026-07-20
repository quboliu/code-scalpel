import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DashboardError from '../app/(dashboard)/error'

const enMessages = {
    common: {
        errorBoundary: {
            routeTitle: 'Dashboard view failed',
            routeDescription: 'The dashboard route failed to render.',
            digest: 'Digest: {digest}',
            digestHint: 'Share this digest with the team to locate the failure in logs.',
            retry: 'Retry',
            backToCodesets: 'Back to codesets',
        },
    },
}

const zhMessages = {
    common: {
        errorBoundary: {
            routeTitle: '仪表盘视图渲染失败',
            routeDescription: '仪表盘路由渲染失败。',
            digest: '错误摘要：{digest}',
            digestHint: '将此摘要提供给团队，可在日志中定位本次失败。',
            retry: '重试',
            backToCodesets: '返回代码集',
        },
    },
}

function makeError(digest?: string): Error & { digest?: string } {
    const error = new Error('boom') as Error & { digest?: string }
    if (digest) error.digest = digest
    return error
}

function dashboardUi(
    error: Error & { digest?: string },
    reset: () => void,
    locale: 'en' | 'zh' = 'en',
) {
    return (
        <NextIntlClientProvider locale={locale} messages={locale === 'zh' ? zhMessages : enMessages}>
            <DashboardError error={error} reset={reset} />
        </NextIntlClientProvider>
    )
}

describe('dashboard error boundary', () => {
    let consoleErrorSpy: ReturnType<typeof vi.spyOn>

    beforeEach(() => {
        consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    })

    afterEach(() => {
        cleanup()
        vi.restoreAllMocks()
    })

    const dashboardLogs = () => consoleErrorSpy.mock.calls.filter((call: unknown[]) => call[0] === '[dashboard-error]')

    it('renders an alert and focuses retry after mount', () => {
        render(dashboardUi(makeError(), vi.fn()))

        const boundary = screen.getByTestId('dashboard-route-error')
        const retry = screen.getByTestId('dashboard-route-error-retry')
        expect(boundary.getAttribute('role')).toBe('alert')
        expect(document.activeElement).toBe(retry)
        expect(retry.className).toContain('min-h-11')
    })

    it('focuses retry only once across rerenders of the same instance', () => {
        const focus = vi.spyOn(HTMLElement.prototype, 'focus')
        const error = makeError()
        const reset = vi.fn()
        const { rerender } = render(dashboardUi(error, reset))

        rerender(dashboardUi(error, reset))

        expect(focus).toHaveBeenCalledTimes(1)
    })

    it('calls reset from the primary action', () => {
        const reset = vi.fn()
        render(dashboardUi(makeError(), reset))

        fireEvent.click(screen.getByTestId('dashboard-route-error-retry'))
        expect(reset).toHaveBeenCalledTimes(1)
    })

    it('provides a deterministic codesets escape link', () => {
        render(dashboardUi(makeError(), vi.fn()))

        const link = screen.getByTestId('dashboard-route-error-codesets')
        expect(link.getAttribute('href')).toBe('/codesets')
        expect(link.className).toContain('min-h-11')
    })

    it('shows digest and its hint together, and hides both without a digest', () => {
        const { rerender } = render(dashboardUi(makeError('digest-123'), vi.fn()))

        expect(screen.queryByText('Digest: digest-123')).not.toBeNull()
        expect(screen.queryByText(enMessages.common.errorBoundary.digestHint)).not.toBeNull()

        rerender(dashboardUi(makeError(), vi.fn()))
        expect(screen.queryByText('Digest: digest-123')).toBeNull()
        expect(screen.queryByText(enMessages.common.errorBoundary.digestHint)).toBeNull()
    })

    it('renders the zh inline message contract', () => {
        render(dashboardUi(makeError('digest-zh'), vi.fn(), 'zh'))

        expect(screen.queryByText(zhMessages.common.errorBoundary.routeTitle)).not.toBeNull()
        expect(screen.queryByText(zhMessages.common.errorBoundary.digestHint)).not.toBeNull()
        expect(screen.queryByText(zhMessages.common.errorBoundary.backToCodesets)).not.toBeNull()
    })

    it('logs the same error only once across rerenders', () => {
        const error = makeError()
        const reset = vi.fn()
        const { rerender } = render(dashboardUi(error, reset))

        rerender(dashboardUi(error, reset))

        expect(dashboardLogs()).toHaveLength(1)
        expect(dashboardLogs()[0]?.[1]).toBe(error)
    })
})
