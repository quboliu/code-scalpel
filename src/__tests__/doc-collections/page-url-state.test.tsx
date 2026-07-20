import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import DocCollectionsPage from '@/app/(dashboard)/doc-collections/page'

const mocks = vi.hoisted(() => ({
    search: '',
    replace: vi.fn(),
    push: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useSearchParams: () => new URLSearchParams(mocks.search),
    useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
    usePathname: () => '/doc-collections',
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({ locale: 'en', t: (key: string) => key }),
}))

vi.mock('@/lib/api', () => ({
    api: {
        docCollections: {
            list: vi.fn(async () => ({ collections: [{ id: 'col-1', slug: 'default' }] })),
            listDocuments: vi.fn(async () => ({
                documents: [
                    {
                        id: 'doc-1',
                        title: 'First doc',
                        markdown: 'first body',
                        tags: [],
                        visibility: 'public',
                        word_count: 10,
                        updated_at: '2026-07-02T00:00:00Z',
                        created_at: '2026-07-01T00:00:00Z',
                    },
                    {
                        id: 'doc-2',
                        title: 'Second doc',
                        markdown: 'second body',
                        tags: [],
                        visibility: 'public',
                        word_count: 20,
                        updated_at: '2026-07-01T00:00:00Z',
                        created_at: '2026-06-30T00:00:00Z',
                    },
                ],
            })),
            listTags: vi.fn(async () => ({ tags: [] })),
        },
        documents: {
            preview: vi.fn(async () => ({ summary: '', images: [] })),
        },
    },
}))

vi.mock('@/app/(dashboard)/doc-collections/_components/doc-preview-rail', () => ({
    DocPreviewRail: ({ doc }: { doc: { id: string; title: string } | null }) => (
        <aside data-testid="doc-preview-rail">{doc ? `${doc.id}:${doc.title}` : 'none'}</aside>
    ),
}))
vi.mock('@/app/(dashboard)/doc-collections/_components/doc-toolbar', () => ({
    DocToolbar: () => <div data-testid="doc-toolbar" />,
}))
vi.mock('@/app/(dashboard)/doc-collections/_components/doc-filter-rail', () => ({
    DocFilterRail: () => <div data-testid="doc-filter-rail" />,
}))
vi.mock('@/app/(dashboard)/doc-collections/_components/doc-filter-chips', () => ({
    DocFilterChips: () => null,
}))

function renderPage() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(
        <QueryClientProvider client={queryClient}>
            <DocCollectionsPage />
        </QueryClientProvider>,
    )
}

describe('/doc-collections URL preview selection', () => {
    beforeEach(() => {
        mocks.search = ''
        mocks.replace.mockClear()
        mocks.push.mockClear()
    })

    afterEach(() => cleanup())

    it('selects the document named by ?doc=doc-2 for the preview rail', async () => {
        mocks.search = 'doc=doc-2'
        renderPage()

        const rail = await screen.findByTestId('doc-preview-rail')
        expect(rail.textContent).toBe('doc-2:Second doc')
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('falls back to the first feed entry for an illegal ?doc=missing without cleaning the URL', async () => {
        mocks.search = 'doc=missing'
        renderPage()

        const rail = await screen.findByTestId('doc-preview-rail')
        expect(rail.textContent).toBe('doc-1:First doc')
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('writes ?doc= via router.replace on hover, preserving unrelated params', async () => {
        mocks.search = 'foo=bar'
        renderPage()

        const [title] = await screen.findAllByText('First doc')
        fireEvent.mouseEnter(title.closest('article')!)
        expect(mocks.replace).toHaveBeenCalledWith('/doc-collections?foo=bar&doc=doc-1', { scroll: false })
    })

    it('writes ?doc= via router.replace on focus', async () => {
        renderPage()

        const [title] = await screen.findAllByText('Second doc')
        fireEvent.focus(title.closest('article')!)
        expect(mocks.replace).toHaveBeenCalledWith('/doc-collections?doc=doc-2', { scroll: false })
    })

    it('skips router.replace when hovering the already-selected document', async () => {
        mocks.search = 'doc=doc-1'
        renderPage()

        const [title] = await screen.findAllByText('First doc')
        fireEvent.mouseEnter(title.closest('article')!)
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('still opens the full document with router.push', async () => {
        renderPage()

        const titles = await screen.findAllByText('First doc')
        fireEvent.click(titles.find((el) => el.tagName === 'H3')!)
        expect(mocks.push).toHaveBeenCalledWith('/doc-collections/doc-1')
    })
})
