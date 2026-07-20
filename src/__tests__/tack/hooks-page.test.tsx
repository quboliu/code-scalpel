import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HooksPage from '@/app/(dashboard)/tack/hooks/page'

const mocks = vi.hoisted(() => ({
    list: vi.fn(),
    update: vi.fn(),
}))

vi.mock('@/lib/api', () => ({ api: { hooks: mocks } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'tack.hooks.loadErrorTitle': 'Failed to load hooks',
            'tack.hooks.loadErrorDescription': 'The hook list could not be retrieved.',
            'common.retry': 'Retry',
        } as Record<string, string>)[key] ?? key,
    }),
}))

function renderPage() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    return {
        queryClient,
        ...render(
            <QueryClientProvider client={queryClient}>
                <HooksPage />
            </QueryClientProvider>,
        ),
    }
}

const hooks = [
    { id: 'hook-1', event_type: 'artifact.created', target: 'skill', target_id: 'skill-1', filter: '', enabled: true, last_triggered_at: null },
    { id: 'hook-2', event_type: 'run.failed', target: 'skill', target_id: 'skill-2', filter: '', enabled: true, last_triggered_at: null },
]

describe('HooksPage query states', () => {
    beforeEach(() => {
        mocks.list.mockReset().mockResolvedValue({ hooks: [] })
        mocks.update.mockReset().mockResolvedValue({})
    })

    afterEach(() => cleanup())

    it('shows a retryable error instead of a false empty state', async () => {
        mocks.list.mockRejectedValueOnce(new Error('hooks exploded')).mockResolvedValueOnce({ hooks: [] })
        const { queryClient } = renderPage()

        expect(await screen.findByRole('alert')).not.toBeNull()
        expect(screen.getByText('Failed to load hooks')).not.toBeNull()
        expect(screen.queryByText('No hooks yet')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        queryClient.clear()
    })

    it('only marks the clicked row pending', async () => {
        let resolveUpdate: (() => void) | undefined
        mocks.list.mockResolvedValue({ hooks })
        mocks.update.mockImplementation(() => new Promise<void>((resolve) => {
            resolveUpdate = resolve
        }))
        const { queryClient } = renderPage()
        const actions = await screen.findAllByRole('button', { name: 'Disable' }) as HTMLButtonElement[]

        fireEvent.click(actions[0])
        await waitFor(() => expect(mocks.update).toHaveBeenCalledWith('hook-1', { enabled: false }))
        await waitFor(() => expect(actions[0].disabled).toBe(true))
        expect(actions[1].disabled).toBe(false)

        await act(async () => resolveUpdate?.())
        await waitFor(() => expect(actions[0].disabled).toBe(false))
        queryClient.clear()
    })
})
