import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TackSkillsPage from '@/app/(dashboard)/tack/skills/page'

const mocks = vi.hoisted(() => ({ listSkills: vi.fn() }))

vi.mock('@/lib/api', () => ({ api: { agent: mocks } }))
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string) => ({
            'tack.skills.title': 'Skills',
            'tack.skills.loadErrorTitle': 'Failed to load skills',
            'tack.skills.loadErrorDescription': 'The skill list could not be retrieved.',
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
                <TackSkillsPage />
            </QueryClientProvider>,
        ),
    }
}

describe('TackSkillsPage query states', () => {
    beforeEach(() => mocks.listSkills.mockReset().mockResolvedValue({ skills: [] }))
    afterEach(() => cleanup())

    it('shows a retryable error instead of a false empty state', async () => {
        mocks.listSkills.mockRejectedValueOnce(new Error('skills exploded')).mockResolvedValueOnce({ skills: [] })
        const { queryClient } = renderPage()

        expect(await screen.findByRole('alert')).not.toBeNull()
        expect(screen.getByText('Failed to load skills')).not.toBeNull()
        expect(screen.queryByText('No freeform skills yet')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(mocks.listSkills).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        queryClient.clear()
    })
})
