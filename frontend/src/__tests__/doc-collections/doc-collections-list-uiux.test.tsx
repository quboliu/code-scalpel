import { useState, type ReactElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import DocCollectionsPage from '@/app/(dashboard)/doc-collections/page'
import { DocPreviewRail } from '@/app/(dashboard)/doc-collections/_components/doc-preview-rail'
import type { DocumentItem } from '@/lib/api'

const mocks = vi.hoisted(() => ({
    search: '',
    push: vi.fn(),
    replace: vi.fn(),
    listCollections: vi.fn(),
    listDocuments: vi.fn(),
    listTags: vi.fn(),
    preview: vi.fn(),
    toastError: vi.fn(),
    buildDraftHref: vi.fn(() => ({ ok: true as const, via: 'url' as const, href: '/paradigms/draft?assets=x' })),
    useQueryCalls: [] as { queryKey?: unknown[]; staleTime?: number }[],
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
    useSearchParams: () => new URLSearchParams(mocks.search),
    usePathname: () => '/doc-collections',
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) =>
            vars ? `${key} ${JSON.stringify(vars)}` : key,
    }),
}))

// 保留真实 QueryClient/useQuery 行为，仅记录每次 useQuery 的 options 以断言 staleTime 配置。
vi.mock('@tanstack/react-query', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@tanstack/react-query')>()
    const useQuerySpy = (options: unknown, ...rest: unknown[]) => {
        mocks.useQueryCalls.push(options as { queryKey?: unknown[]; staleTime?: number })
        return (actual.useQuery as unknown as (...args: unknown[]) => unknown)(options, ...rest)
    }
    return { ...actual, useQuery: useQuerySpy as unknown as typeof actual.useQuery }
})

vi.mock('@/lib/api', () => ({
    api: {
        docCollections: {
            list: mocks.listCollections,
            listDocuments: mocks.listDocuments,
            listTags: mocks.listTags,
        },
        documents: {
            preview: mocks.preview,
        },
    },
}))

vi.mock('sonner', () => ({
    toast: { error: mocks.toastError },
}))

vi.mock('@/modules/paradigms/draft-navigation', () => ({
    buildDraftHref: mocks.buildDraftHref,
}))

// 与本批契约无关的子组件收敛为桩件。
vi.mock('@/components/paradigms', () => ({
    ParadigmViewTitle: ({ instanceLabel, instanceCount }: { instanceLabel: string; instanceCount: unknown }) => (
        <div>
            <span>{instanceLabel}</span>
            <span>{String(instanceCount)}</span>
        </div>
    ),
}))
vi.mock('@/components/paradigms/ParadigmSoulStrip', () => ({
    ParadigmSoulStrip: () => null,
}))

function makeDocs(count: number): DocumentItem[] {
    return Array.from({ length: count }, (_, i) => ({
        id: `d-${i}`,
        title: `doc-${i}`,
        markdown: `markdown ${i}`,
        word_count: 100 + i,
        visibility: 'private',
        tags: i === 0 ? ['tag-a'] : [],
        // 更新的排前面：d-0 最新，feed 顺序确定。
        updated_at: `2026-07-${String(28 - i).padStart(2, '0')}T00:00:00Z`,
        created_at: '2026-06-01T00:00:00Z',
    })) as unknown as DocumentItem[]
}

function mockLibrary(count: number) {
    mocks.listCollections.mockResolvedValue({ collections: [{ id: 'col-1', slug: 'default' }] })
    mocks.listDocuments.mockResolvedValue({ documents: makeDocs(count) })
    mocks.listTags.mockResolvedValue({ tags: [{ name: 'tag-a', count: 1 }] })
    mocks.preview.mockResolvedValue({ summary: '', images: [] })
}

function renderWithClient(ui: ReactElement) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

function renderPage() {
    return renderWithClient(<DocCollectionsPage />)
}

/** 等列表加载完并返回第一条行（feed 按 updated 倒序，首行即 d-0）。 */
async function waitForRows(count = 1) {
    await waitFor(() => expect(screen.getAllByRole('button', { name: /docCollections\.openDocument/ })).toHaveLength(count))
}

describe('/doc-collections 列表 UIUX（T8-G）', () => {
    beforeEach(() => {
        mocks.search = ''
        mocks.push.mockClear()
        mocks.replace.mockClear()
        mocks.listCollections.mockReset()
        mocks.listDocuments.mockReset()
        mocks.listTags.mockReset()
        mocks.preview.mockReset()
        mocks.toastError.mockClear()
        mocks.buildDraftHref.mockClear()
        mocks.useQueryCalls.length = 0
    })

    afterEach(() => cleanup())

    it('默认 collection 查询带 10 分钟 staleTime，documents/tags 依赖不变', async () => {
        mockLibrary(2)
        renderPage()
        await waitForRows(2)

        const defaultQuery = mocks.useQueryCalls.find(
            (options) => Array.isArray(options.queryKey) && options.queryKey[0] === 'doc-collections-resolve-default',
        )
        expect(defaultQuery?.staleTime).toBe(10 * 60 * 1000)
        // 默认 collection → documents/tags 三查询依赖保留
        expect(mocks.listCollections).toHaveBeenCalledTimes(1)
        expect(mocks.listDocuments).toHaveBeenCalledWith('col-1')
        expect(mocks.listTags).toHaveBeenCalledWith('col-1')
    })

    it('shows documents and reads tags across every owned collection', async () => {
        mockLibrary(1)
        mocks.listCollections.mockResolvedValue({ collections: [{ id: 'col-1', slug: 'default' }, { id: 'review', slug: 'review' }] })
        mocks.listDocuments.mockImplementation(async (id: string) => ({
            documents: makeDocs(1).map(doc => ({ ...doc, id: id + '-doc', title: id + ' review' })),
        }))
        renderPage()
        await waitForRows(2)
        expect(mocks.listTags).toHaveBeenCalledWith('review')
    })

    it('预览 URL 闭环：点击缩略区/行写回 ?doc=（replace + scroll:false，保留无关参数）', async () => {
        mocks.search = 'foo=bar'
        mockLibrary(2)
        renderPage()
        await waitForRows(2)

        // 缩略区点击 → 预览
        fireEvent.click(screen.getAllByRole('button', { name: /docCollections\.previewDocument/ })[0])
        expect(mocks.replace).toHaveBeenCalledWith('/doc-collections?foo=bar&doc=d-0', { scroll: false })

        // 行正文点击 → 预览
        mocks.replace.mockClear()
        fireEvent.click(screen.getAllByText('markdown 1')[0])
        expect(mocks.replace).toHaveBeenCalledWith('/doc-collections?foo=bar&doc=d-1', { scroll: false })
    })

    it('hover/focus 不再自动刷新预览', async () => {
        mockLibrary(2)
        const { container } = renderPage()
        await waitForRows(2)

        const article = container.querySelector('article')!
        fireEvent.mouseEnter(article)
        fireEvent.focus(article)
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('刷新/分享经 ?doc= 恢复预览（桌面右轨 + 移动抽屉同显）', async () => {
        mocks.search = 'doc=d-1'
        mockLibrary(2)
        renderPage()
        await waitForRows(2)

        // 移动抽屉恢复打开
        expect(await screen.findByRole('dialog', { name: 'docCollections.previewDialogLabel' })).toBeTruthy()
        // 右轨标题为选中文档
        expect(screen.getAllByRole('heading', { name: 'doc-1' }).length).toBeGreaterThan(0)
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('关闭移动抽屉清除 ?doc= 参数', async () => {
        mocks.search = 'doc=d-1'
        mockLibrary(2)
        renderPage()
        await waitForRows(2)

        fireEvent.click(await screen.findByRole('button', { name: 'docCollections.closePreview' }))
        expect(mocks.replace).toHaveBeenCalledWith('/doc-collections', { scroll: false })
    })

    it('?doc= 失效（不在当前 feed）时清参，不开抽屉', async () => {
        mocks.search = 'doc=missing'
        mockLibrary(2)
        renderPage()
        await waitForRows(2)

        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/doc-collections', { scroll: false }))
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('标题键盘可达：Enter/Space 打开详情且不触发预览写回', async () => {
        mockLibrary(2)
        renderPage()
        await waitForRows(2)

        const titles = screen.getAllByRole('button', { name: /docCollections\.openDocument/ })
        fireEvent.keyDown(titles[0], { key: 'Enter' })
        expect(mocks.push).toHaveBeenCalledWith('/doc-collections/d-0')

        fireEvent.keyDown(titles[1], { key: ' ' })
        expect(mocks.push).toHaveBeenCalledWith('/doc-collections/d-1')

        // 标题点击同样只打开详情
        fireEvent.click(titles[0])
        expect(mocks.push).toHaveBeenCalledWith('/doc-collections/d-0')
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('圈选模式：aria-live 横幅、SelectionActionBar、提取、清除与 ESC 退出', async () => {
        mockLibrary(2)
        renderPage()
        await waitForRows(2)

        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.distill' }))
        const banners = screen.getAllByRole('status')
        expect(banners.some((el) => el.textContent?.includes('docCollections.selectionModeHint'))).toBe(true)

        // 勾选第一条 → SelectionActionBar 出现
        fireEvent.click(screen.getAllByRole('checkbox', { name: 'Select' })[0])
        const region = screen.getByRole('region', { name: 'docCollections.selectionBarLabel' })
        expect(region.textContent).toContain('docCollections.selectedCount {"count":1}')

        // 提取范式：资产格式与 buildDraftHref 契约不变
        fireEvent.click(screen.getByRole('button', { name: 'docCollections.extractParadigm' }))
        expect(mocks.buildDraftHref).toHaveBeenCalledWith(
            [{ asset_kind: 'document', id: 'd-0', name: 'doc-0', description: 'markdown 0' }],
            '/doc-collections',
        )
        expect(mocks.push).toHaveBeenCalledWith('/paradigms/draft?assets=x')

        // 清除选择 → 操作条消失，仍在圈选模式
        fireEvent.click(screen.getByRole('button', { name: 'cards.common.clearSelection' }))
        expect(screen.queryByRole('region')).toBeNull()
        expect(screen.getAllByRole('status').some((el) => el.textContent?.includes('selectionModeHint'))).toBe(true)

        // 重新勾选后 ESC → 清空并退出圈选
        fireEvent.click(screen.getAllByRole('checkbox', { name: 'Select' })[0])
        expect(screen.getByRole('region')).toBeTruthy()
        fireEvent.keyDown(window, { key: 'Escape' })
        expect(screen.queryByRole('region')).toBeNull()
        expect(screen.queryByRole('checkbox')).toBeNull()
    })

    it('行内 tag chip 有 aria-pressed；筛选 chip 带本地化移除 aria-label', async () => {
        mockLibrary(2)
        renderPage()
        await waitForRows(2)

        const tagChip = screen.getByRole('button', { name: 'tag-a' })
        expect(tagChip.getAttribute('aria-pressed')).toBe('false')
        fireEvent.click(tagChip)
        expect(screen.getByRole('button', { name: 'tag-a' }).getAttribute('aria-pressed')).toBe('true')

        // 激活筛选后出现移除 chip：aria-label = 移除筛选：X
        const removeChip = await screen.findByRole('button', { name: /docCollections\.removeFilter/ })
        expect(removeChip.getAttribute('aria-label')).toBe('docCollections.removeFilter {"label":"tag-a"}')
    })

    it('加载更多融合行列表：仍调用原 loadMore，live 区公告新显示数量', async () => {
        mockLibrary(20)
        const { container } = renderPage()
        await waitFor(() => expect(container.querySelectorAll('article')).toHaveLength(15))

        const announcement = () =>
            screen.getAllByRole('status').find((el) => el.textContent?.includes('docCollections.loadMoreAnnouncement'))
        expect(announcement()?.textContent).toContain('"visible":15')
        expect(announcement()?.textContent).toContain('"total":20')

        fireEvent.click(screen.getByRole('button', { name: /docCollections\.loadMore / }))
        await waitFor(() => expect(container.querySelectorAll('article')).toHaveLength(20))
        expect(announcement()?.textContent).toContain('"visible":20')
        expect(screen.queryByRole('button', { name: /docCollections\.loadMore / })).toBeNull()
    })

    it('本页不再直接引用 paper-list/pwc-empty/chip-clear/load-more/doc-collection-index-grid', async () => {
        mockLibrary(1)
        const { container } = renderPage()
        await waitForRows(1)

        expect(
            container.querySelector('.paper-list, .pwc-empty, .chip-clear, .load-more, .doc-collection-index-grid, .doc-collection-index-grid-empty'),
        ).toBeNull()
        // 迁移后的行列表容器为 Tailwind flex 纵排
        const article = container.querySelector('article')!
        expect(article.parentElement?.className).toContain('flex')
        expect(article.parentElement?.className).toContain('flex-col')
    })
})

describe('DocPreviewRail 移动抽屉语义（T8-G）', () => {
    const doc = {
        id: 'd-0',
        title: 'doc-0',
        markdown: 'markdown 0',
        word_count: 100,
        visibility: 'private',
        tags: [],
        updated_at: '2026-07-28T00:00:00Z',
        created_at: '2026-06-01T00:00:00Z',
    } as unknown as DocumentItem

    function DrawerHarness() {
        const [open, setOpen] = useState(false)
        return (
            <div>
                <button type="button" onClick={() => setOpen(true)}>
                    open drawer
                </button>
                <DocPreviewRail
                    doc={doc}
                    locale="en"
                    open={false}
                    onOpenChange={() => {}}
                    mobileOpen={open}
                    onMobileClose={() => setOpen(false)}
                />
            </div>
        )
    }

    beforeEach(() => {
        mocks.preview.mockReset()
        mocks.preview.mockResolvedValue({ summary: '', images: [] })
    })

    afterEach(() => cleanup())

    it('底部抽屉：role=dialog/aria-modal/85vh，打开时焦点入抽屉', async () => {
        renderWithClient(<DrawerHarness />)

        fireEvent.click(screen.getByRole('button', { name: 'open drawer' }))
        const dialog = await screen.findByRole('dialog', { name: 'docCollections.previewDialogLabel' })
        expect(dialog.getAttribute('aria-modal')).toBe('true')
        expect(dialog.className).toContain('h-[85vh]')
        expect(document.activeElement).toBe(dialog)
    })

    it('ESC 关闭抽屉且焦点返还触发元素', async () => {
        renderWithClient(<DrawerHarness />)

        const trigger = screen.getByRole('button', { name: 'open drawer' })
        trigger.focus()
        fireEvent.click(trigger)
        await screen.findByRole('dialog')

        fireEvent.keyDown(document, { key: 'Escape' })
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(document.activeElement).toBe(trigger)
    })

    it('关闭按钮与遮罩同样可关闭抽屉', async () => {
        const { container } = renderWithClient(<DrawerHarness />)

        fireEvent.click(screen.getByRole('button', { name: 'open drawer' }))
        await screen.findByRole('dialog')
        fireEvent.click(screen.getByRole('button', { name: 'docCollections.closePreview' }))
        expect(screen.queryByRole('dialog')).toBeNull()

        fireEvent.click(screen.getByRole('button', { name: 'open drawer' }))
        await screen.findByRole('dialog')
        fireEvent.click(container.querySelector('.bg-black\\/40')!)
        expect(screen.queryByRole('dialog')).toBeNull()
    })
})
