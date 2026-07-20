import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ToolsPage from '@/app/(dashboard)/tack/tools/page'

const mocks = vi.hoisted(() => ({
    listTools: vi.fn(),
    getAgent: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
    api: {
        agent: { listTools: mocks.listTools },
        observability: { getAgent: mocks.getAgent },
    },
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'tack.tools.title': 'Tools',
            'tack.tools.search': 'Search tools',
            'tack.tools.loadErrorTitle': 'Failed to load tools',
            'tack.tools.loadErrorDescription': 'The tool list could not be retrieved.',
            'common.retry': 'Retry',
        } as Record<string, string>)[key] ?? key,
    }),
}))

function renderPage() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return {
        queryClient,
        ...render(
            <QueryClientProvider client={queryClient}>
                <ToolsPage />
            </QueryClientProvider>,
        ),
    }
}

describe('ToolsPage query states', () => {
    beforeEach(() => {
        mocks.listTools.mockReset().mockResolvedValue({ tools: [] })
        mocks.getAgent.mockReset().mockResolvedValue({ tool_stats: [] })
    })

    afterEach(() => cleanup())

    it('shows a retryable error instead of a false empty state', async () => {
        mocks.listTools.mockRejectedValueOnce(new Error('tools exploded')).mockResolvedValueOnce({ tools: [] })
        const { queryClient } = renderPage()

        expect(await screen.findByRole('alert')).not.toBeNull()
        expect(screen.getByText('Failed to load tools')).not.toBeNull()
        expect(screen.queryByText('No matching tools')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.listTools).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        queryClient.clear()
    })
})
