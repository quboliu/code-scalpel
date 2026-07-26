import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ParadigmDetailPage from '@/modules/paradigms/pages/detail-page'

const mocks = vi.hoisted(() => ({
    fetchLinkedAssets: vi.fn(),
    getParadigm: vi.fn(),
    listVersions: vi.fn(),
    updateParadigm: vi.fn(),
    freezeVersion: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useParams: () => ({ id: 'paradigm-1' }),
    useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({ locale: 'en', t: (key: string) => key }),
}))

vi.mock('@/stores/useAuthStore', () => ({
    useAuthStore: (selector: (state: { user: null }) => unknown) => selector({ user: null }),
}))

vi.mock('@/lib/api', () => ({
    api: {
        paradigms: {
            get: mocks.getParadigm,
            listVersions: mocks.listVersions,
            update: mocks.updateParadigm,
            freezeVersion: mocks.freezeVersion,
        },
    },
}))

vi.mock('@/components/paradigms', () => {
    const Icon = () => null
    return {
        currentParadigmVersionNo: () => 1,
        fetchLinkedAssets: mocks.fetchLinkedAssets,
        PARADIGM_KIND_ICONS: { codeset: Icon, document: Icon, diagram: Icon },
        ParadigmGlyph: Icon,
        ParadigmKindBadge: Icon,
        ParadigmMarkdown: () => <div>markdown body</div>,
        ParadigmOriginBadge: Icon,
    }
})

function renderPage() {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    })
    render(
        <QueryClientProvider client={queryClient}>
            <ParadigmDetailPage />
        </QueryClientProvider>,
    )
}

describe('/paradigms/[id] backlinks error state', () => {
    beforeEach(() => {
        mocks.fetchLinkedAssets.mockReset().mockRejectedValue(new Error('links unavailable'))
        mocks.getParadigm.mockReset().mockResolvedValue({
            id: 'paradigm-1',
            owner_id: 'owner-1',
            title: 'Test paradigm',
            summary: 'Summary',
            body_markdown: '# Body',
            applicability: '',
            target_kind: 'codeset',
            origin: 'user',
            user_edited: false,
            updated_at: '2026-07-20T00:00:00Z',
        })
        mocks.listVersions.mockReset().mockResolvedValue({ versions: [] })
        mocks.updateParadigm.mockReset()
        mocks.freezeVersion.mockReset()
    })

    it('does not disguise a failed backlinks query as empty and refetches on retry', async () => {
        renderPage()

        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toContain('paradigms.detail.backlinksError')
        expect(screen.queryByText('paradigms.detail.backlinksEmpty')).toBeNull()
        expect(mocks.fetchLinkedAssets).toHaveBeenCalledTimes(1)

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.retry' }))
        await waitFor(() => expect(mocks.fetchLinkedAssets).toHaveBeenCalledTimes(2))
    })
})
