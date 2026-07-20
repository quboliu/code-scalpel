import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MemoryPage from '@/app/(dashboard)/tack/memory/page'

const mocks = vi.hoisted(() => ({
    listAllMemories: vi.fn(),
    promoteMemory: vi.fn(),
    deleteAnyMemory: vi.fn(),
}))

vi.mock('@/lib/api', () => ({ api: { agent: mocks } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'tack.memory.title': 'Memory',
            'tack.memory.loadErrorTitle': 'Failed to load memories',
            'tack.memory.loadErrorDescription': 'The memory list could not be retrieved.',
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
                <MemoryPage />
            </QueryClientProvider>,
        ),
    }
}

describe('MemoryPage query states', () => {
    beforeEach(() => {
        mocks.listAllMemories.mockReset().mockResolvedValue({ memories: [] })
        mocks.promoteMemory.mockReset()
        mocks.deleteAnyMemory.mockReset()
    })

    afterEach(() => cleanup())

    it('shows a retryable error instead of a false empty state', async () => {
        mocks.listAllMemories.mockRejectedValueOnce(new Error('memory exploded')).mockResolvedValueOnce({ memories: [] })
        const { queryClient } = renderPage()

        expect(await screen.findByRole('alert')).not.toBeNull()
        expect(screen.getByText('Failed to load memories')).not.toBeNull()
        expect(screen.queryByText('No memories yet')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.listAllMemories).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        queryClient.clear()
    })
})
