import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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

// T8-G 纠正 99：DocPreviewRail 新增 open/onOpenChange/mobileOpen/onMobileClose props，
// 桩件只消费 doc，额外 props 自然忽略，无需跟进。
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

// T8-G 纠正 99：本文件原为 hover/focus 自动预览 + 非法参数不清 URL 的旧契约；
// T8-G 改为「显式点击预览、无效 ?doc 清参」，以下六项全部按新契约重写。
describe('/doc-collections URL preview selection（T8-G 新契约）', () => {
    beforeEach(() => {
        mocks.search = ''
        mocks.replace.mockClear()
        mocks.push.mockClear()
    })

    afterEach(() => cleanup())

    it('合法 ?doc=doc-2 恢复预览选中，且不改写 URL', async () => {
        mocks.search = 'doc=doc-2'
        renderPage()

        const rail = await screen.findByTestId('doc-preview-rail')
        expect(rail.textContent).toBe('doc-2:Second doc')
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('非法 ?doc=missing 视觉回落首条，且用 replace 清除无效参数', async () => {
        mocks.search = 'doc=missing'
        renderPage()

        // 视觉仍回落 feed[0]（useDocLibrary 派生不变）……
        const rail = await screen.findByTestId('doc-preview-rail')
        expect(rail.textContent).toBe('doc-1:First doc')
        // ……但页面在加载完成后清掉无效 doc 参数（replace + scroll:false，无 history 噪音）
        await waitFor(() =>
            expect(mocks.replace).toHaveBeenCalledWith('/doc-collections', { scroll: false }),
        )
    })

    it('hover 不再自动预览：不调用 router.replace', async () => {
        mocks.search = 'foo=bar'
        renderPage()

        const [title] = await screen.findAllByText('First doc')
        fireEvent.mouseEnter(title.closest('article')!)
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('focus 不再自动预览：不调用 router.replace', async () => {
        renderPage()

        const [title] = await screen.findAllByText('Second doc')
        fireEvent.focus(title.closest('article')!)
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('已选中条目的显式行点击不重复 replace（query 未变时跳过）', async () => {
        mocks.search = 'doc=doc-1'
        renderPage()

        // 点击行正文（非标题/非交互子元素）→ article onClick → selectDoc('doc-1')，
        // 与当前 query 完全一致，useDocLibrary 跳过 replace。
        const [summary] = await screen.findAllByText('first body')
        fireEvent.click(summary)
        expect(mocks.replace).not.toHaveBeenCalled()
        expect(mocks.push).not.toHaveBeenCalled()
    })

    it('标题点击仍 router.push 打开详情，且不写预览 URL', async () => {
        renderPage()

        const titles = await screen.findAllByText('First doc')
        fireEvent.click(titles.find((el) => el.tagName === 'H3')!)
        expect(mocks.push).toHaveBeenCalledWith('/doc-collections/doc-1')
        expect(mocks.replace).not.toHaveBeenCalled()
    })
})
