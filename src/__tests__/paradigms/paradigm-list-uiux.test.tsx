import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ParadigmShelfPage from '@/modules/paradigms/pages/list-page'
import {
    baseShelfListItem,
    filterShelfItemsByQuery,
    parseShelfSortParam,
    sortShelfItems,
} from '@/modules/paradigms/model'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { Paradigm } from '@/lib/api'

/* T8-I / P19（仅桌面）货架列表契约测试：
   #1 基础卡先渲染 + 有界并发渐进水合 + 单卡失败隔离与局部重试；
   #3 SelectionActionBar 计数/aria/清除/剪枝/融合导航；
   #4 300ms 防抖搜索与联合过滤；#5 ?sort= 深链/清参/保留无关 query/稳定性；
   #6 loading/error/empty/partial 统计区稳定。 */

const mocks = vi.hoisted(() => ({
    search: '',
    cachedSearch: null as string | null,
    cachedParams: null as URLSearchParams | null,
    replace: vi.fn(),
    push: vi.fn(),
    list: vi.fn(),
    listVersions: vi.fn(),
    listLinks: vi.fn(),
    toastError: vi.fn(),
    openParadigm: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    // 与 Next 语义一致：URL 未变时返回同一引用（否则清参 effect 无法幂等收敛）。
    useSearchParams: () => {
        if (mocks.cachedParams === null || mocks.cachedSearch !== mocks.search) {
            mocks.cachedSearch = mocks.search
            mocks.cachedParams = new URLSearchParams(mocks.search)
        }
        return mocks.cachedParams
    },
    useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
    usePathname: () => '/paradigms',
}))

const translations: Record<string, string> = {
    'paradigms.moduleLabel': 'Paradigms',
    'paradigms.shelf.myAssets': 'My Assets',
    'paradigms.shelf.assetCategories': 'Asset categories',
    'paradigms.shelf.categoryDocuments': 'Documents',
    'paradigms.shelf.categoryDiagrams': 'Diagram sets',
    'paradigms.shelf.categorySkills': 'Skills',
    'paradigms.shelf.subtitle': 'Shelf subtitle',
    'paradigms.shelf.typeFilterLabel': 'Filter paradigms by type',
    'paradigms.shelf.originFilterLabel': 'Filter paradigms by origin',
    'paradigms.shelf.linkCount': '⇄ {count} linked',
    'paradigms.shelf.version': 'v{version}',
    'paradigms.shelf.open': 'Open paradigm {title}',
    'paradigms.shelf.errorTitle': 'Paradigm shelf failed to load',
    'paradigms.shelf.errorDescription': 'Your paradigms are temporarily unavailable. Please try again.',
    'paradigms.shelf.emptyTitle': 'You do not have any paradigms yet',
    'paradigms.shelf.emptyDescription': 'Browse your assets first',
    'paradigms.shelf.emptyAction': 'Select assets to extract',
    'paradigms.shelf.s5Tooltip': 'Select at least two paradigms to fuse',
    'paradigms.shelf.selectForFusion': 'Select {title} to fuse',
    'paradigms.shelf.deselectForFusion': 'Deselect {title}',
    'paradigms.shelf.fuseSelected': '⇌ Fuse {count} paradigms',
    'paradigms.shelf.searchLabel': 'Search paradigms by title or summary',
    'paradigms.shelf.searchPlaceholder': 'Search title or summary…',
    'paradigms.shelf.clearSearch': 'Clear search',
    'paradigms.shelf.sortLabel': 'Sort paradigms',
    'paradigms.shelf.sortUpdated': 'Recently updated',
    'paradigms.shelf.sortTitle': 'Title',
    'paradigms.shelf.sortLinks': 'Most linked',
    'paradigms.shelf.statsLoading': 'Loading…',
    'paradigms.shelf.filteredOfLoaded': '{count} of {loaded} shown',
    'paradigms.shelf.metaPending': 'Loading card details…',
    'paradigms.shelf.metaFailed': '{count} card details failed to load',
    'paradigms.shelf.metaRetry': 'Retry',
    'paradigms.shelf.emptySearchTitle': 'No paradigms match your search',
    'paradigms.shelf.selectionBarLabel': 'Fusion selection actions',
    'paradigms.shelf.selectedCount': '{count} selected',
    'paradigms.shelf.clearSelection': 'Clear',
    'paradigms.space.statParadigms': '{count} paradigms',
    'paradigms.targetKind.all': 'All types',
    'paradigms.targetKind.codeset': 'Codeset',
    'paradigms.targetKind.document': 'Document',
    'paradigms.targetKind.diagram': 'Diagram set',
    'paradigms.targetKind.table': 'Table',
    'paradigms.origin.all': 'All origins',
    'paradigms.origin.system': 'System',
    'paradigms.origin.user': 'Handmade',
    'paradigms.origin.fusion': 'Fusion',
    'paradigms.actions.cancel': 'Cancel',
    'paradigms.actions.fuse': 'Fuse',
    'paradigms.actions.retry': 'Retry',
    'paradigms.fusion.selectionHandoffError': 'Selection too large to hand off',
}

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => {
            const template = translations[key] ?? key
            if (!vars) return template
            return template.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`))
        },
    }),
}))

vi.mock('@/lib/api', async () => {
    const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api')
    return {
        ...actual,
        api: {
            ...actual.api,
            paradigms: {
                ...actual.api.paradigms,
                list: mocks.list,
                listVersions: mocks.listVersions,
                listLinks: mocks.listLinks,
            },
        },
    }
})

vi.mock('sonner', () => ({
    toast: { success: vi.fn(), error: mocks.toastError },
}))

// 速览抽屉是全局浮层（本页只经 useParadigmPeek 触发 openParadigm）；抽屉本体行为由其专属测试覆盖。
vi.mock('@/components/paradigms/ParadigmPeekDrawer', () => ({
    useParadigmPeek: () => ({ openParadigm: mocks.openParadigm }),
    ParadigmPeekProvider: ({ children }: { children: ReactNode }) => children,
    ParadigmPeekDrawer: () => null,
}))

let seq = 0
function makeParadigm(overrides: Partial<Paradigm> = {}): Paradigm {
    seq += 1
    return {
        id: `p-${seq}`,
        owner_id: 'owner-1',
        visibility: 'private',
        target_kind: 'document',
        origin: 'user',
        title: `Paradigm ${seq}`,
        summary: '',
        body_markdown: 'body',
        engine: null,
        applicability: '',
        user_edited: false,
        forked_from: null,
        published_version_id: null,
        source_meta: {},
        created_at: '2026-07-01T00:00:00Z',
        updated_at: '2026-07-01T00:00:00Z',
        ...overrides,
    }
}

function renderPage() {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
    })
    return render(
        <QueryClientProvider client={queryClient}>
            <TooltipProvider>
                <ParadigmShelfPage />
            </TooltipProvider>
        </QueryClientProvider>,
    )
}

describe('paradigms 货架列表 T8-I/P19', () => {
    beforeEach(() => {
        mocks.search = ''
        mocks.cachedSearch = null
        mocks.cachedParams = null
        mocks.replace.mockClear()
        mocks.push.mockClear()
        mocks.toastError.mockClear()
        mocks.openParadigm.mockClear()
        mocks.list.mockReset().mockResolvedValue({ paradigms: [], total: 0 })
        mocks.listVersions.mockReset().mockResolvedValue({ versions: [], total: 0 })
        mocks.listLinks.mockReset().mockResolvedValue({ links: [], total: 0 })
    })

    afterEach(() => cleanup())

    it('#1 列表到达即渲染基础卡，元数据有界并发（≤4）逐步补齐', async () => {
        const paradigms = Array.from({ length: 6 }, (_, i) =>
            makeParadigm({ id: `p${i}`, title: `P${i}` }))
        mocks.list.mockResolvedValue({ paradigms, total: 6 })

        let inFlight = 0
        let maxInFlight = 0
        const pending: Array<() => void> = []
        mocks.listVersions.mockImplementation(
            () =>
                new Promise((resolve) => {
                    inFlight += 1
                    maxInFlight = Math.max(maxInFlight, inFlight)
                    pending.push(() => {
                        inFlight -= 1
                        resolve({
                            versions: [{
                                id: 'v1',
                                paradigm_id: 'p',
                                version_no: 2,
                                body_markdown: 'body',
                                label: '',
                                created_by: 'owner-1',
                                created_at: '2026-07-01T00:00:00Z',
                            }],
                            total: 1,
                        })
                    })
                }),
        )
        mocks.listLinks.mockResolvedValue({ links: [], total: 3 })

        renderPage()

        // 基础卡在元数据未到时已渲染（N+1 不再阻塞首屏），统计区进入部分水合占位
        expect(await screen.findByText('P0')).toBeTruthy()
        expect(screen.getByText('P5')).toBeTruthy()
        expect(screen.queryByText('v2')).toBeNull()
        expect(screen.getByText('Loading card details…')).toBeTruthy()

        // 并发上限：6 张卡最多 4 路同时进行
        await waitFor(() => expect(mocks.listVersions).toHaveBeenCalledTimes(4))
        expect(maxInFlight).toBeLessThanOrEqual(4)

        // 渐进补齐：放行一路 → 下一张卡才开始，先完成的卡先出元数据
        await act(async () => {
            pending.shift()?.()
        })
        await waitFor(() => expect(mocks.listVersions).toHaveBeenCalledTimes(5))
        expect(await screen.findAllByText('v2')).toHaveLength(1)

        // 逐路放行剩余（每完成一路才有下一路入队），直至 6 张卡全部水合
        while (pending.length > 0) {
            const release = pending.shift()
            await act(async () => {
                release?.()
            })
        }
        await waitFor(() => expect(screen.getAllByText('v2')).toHaveLength(6))
        expect(screen.getAllByText('⇄ 3 linked')).toHaveLength(6)
        expect(maxInFlight).toBeLessThanOrEqual(4)
        expect(screen.queryByText('Loading card details…')).toBeNull()
    })

    it('#1 单卡元数据失败不扩散、不伪造 0/v0，局部重试只重拉失败卡', async () => {
        const paradigms = [
            makeParadigm({ id: 'pa', title: 'Alpha' }),
            makeParadigm({ id: 'pb', title: 'Beta' }),
            makeParadigm({ id: 'pc', title: 'Cappa' }),
        ]
        mocks.list.mockResolvedValue({ paradigms, total: 3 })

        let failBeta = true
        mocks.listVersions.mockImplementation((id: string) =>
            id === 'pb' && failBeta
                ? Promise.reject(new Error('versions boom'))
                : Promise.resolve({ versions: [], total: 0 }))
        mocks.listLinks.mockImplementation((id: string) =>
            id === 'pb' && failBeta
                ? Promise.reject(new Error('links boom'))
                : Promise.resolve({ links: [], total: 1 }))

        renderPage()

        // 其它卡正常补齐（无冻结版本 → v1），失败卡的基础卡不丢
        await waitFor(() => expect(screen.getAllByText('⇄ 1 linked')).toHaveLength(2))
        expect(screen.getAllByText('v1')).toHaveLength(2)
        expect(screen.getByText('Beta')).toBeTruthy()

        // 未知不伪造：全页没有 v0 或 ⇄ 0 linked
        expect(screen.queryByText('v0')).toBeNull()
        expect(screen.queryByText('⇄ 0 linked')).toBeNull()

        // 统计区诚实上报局部失败
        expect(screen.getByText('1 card details failed to load')).toBeTruthy()

        // 局部重试：只重拉 pb 的元数据，成功后合回
        failBeta = false
        mocks.listVersions.mockClear()
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        await waitFor(() => expect(screen.getAllByText('⇄ 1 linked')).toHaveLength(3))
        expect(mocks.listVersions).toHaveBeenCalledTimes(1)
        expect(mocks.listVersions).toHaveBeenCalledWith('pb')
        expect(screen.queryByText(/card details failed/)).toBeNull()
    })

    it('#4 300ms 防抖搜索标题/摘要、可访问清除，并与出身过滤叠加', async () => {
        const paradigms = [
            makeParadigm({ id: 'pa', title: 'Alpha patterns', summary: 'x' }),
            makeParadigm({ id: 'pb', title: 'Beta habits', summary: 'mentions ALPHA inside' }),
            makeParadigm({ id: 'pc', title: 'Gamma craft', summary: 'y' }),
        ]
        mocks.list.mockImplementation(async (filters?: { origin?: string }) =>
            filters?.origin === 'system'
                ? { paradigms: [paradigms[0]], total: 1 }
                : { paradigms, total: 3 })
        renderPage()

        await screen.findByText('Gamma craft')
        const searchbox = screen.getByRole('searchbox', { name: 'Search paradigms by title or summary' })
        fireEvent.change(searchbox, { target: { value: 'alpha' } })

        // 防抖窗口内仍显示全量：只有稳定值参与筛选
        expect(screen.getByText('Gamma craft')).toBeTruthy()

        // 稳定后：标题命中 Alpha、摘要大小写不敏感命中 Beta，Gamma 被过滤；统计区分筛选结果
        await waitFor(() => expect(screen.queryByText('Gamma craft')).toBeNull(), { timeout: 1500 })
        expect(screen.getByText('Alpha patterns')).toBeTruthy()
        expect(screen.getByText('Beta habits')).toBeTruthy()
        expect(screen.getByText('2 of 3 shown')).toBeTruthy()

        // 与出身过滤叠加：服务端过滤后客户端搜索仍生效
        fireEvent.click(screen.getByRole('button', { name: 'System' }))
        await waitFor(() => expect(screen.queryByText('Beta habits')).toBeNull())
        // Beta 消失只证明旧卡清空（新 key 正在 loading）；Alpha 必须等新筛选响应实际落地
        expect(await screen.findByText('Alpha patterns')).toBeTruthy()
        expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ origin: 'system' }))

        // 清除按钮带独立可访问名，清空输入
        fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
        expect((searchbox as HTMLInputElement).value).toBe('')
    })

    it('#5 ?sort=title 深链恢复排序且不改写 URL', async () => {
        mocks.search = 'sort=title&view=grid'
        mocks.list.mockResolvedValue({
            paradigms: [
                makeParadigm({ id: 'pb', title: 'Beta', updated_at: '2026-07-02T00:00:00Z' }),
                makeParadigm({ id: 'pa', title: 'Alpha', updated_at: '2026-07-01T00:00:00Z' }),
            ],
            total: 2,
        })
        renderPage()

        await screen.findByText('Alpha')
        const headings = screen.getAllByRole('heading', { level: 2 })
        expect(headings[0].textContent).toContain('Alpha')
        expect(headings[1].textContent).toContain('Beta')
        // 合法非默认 sort：内存恢复即可，URL 保持不变
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('#5 无效与显式默认 sort 幂等清理，保留无关 query', async () => {
        mocks.search = 'sort=bogus&view=grid'
        const { unmount } = renderPage()
        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/paradigms?view=grid', { scroll: false }))
        unmount()

        // 模拟清理后的 URL：不再重复写（幂等收敛）
        mocks.search = 'view=grid'
        mocks.replace.mockClear()
        const second = renderPage()
        await screen.findByText('You do not have any paradigms yet')
        expect(mocks.replace).not.toHaveBeenCalled()
        second.unmount()

        // 显式默认 sort=updated 同样被清掉
        mocks.search = 'sort=updated&view=grid'
        mocks.replace.mockClear()
        renderPage()
        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/paradigms?view=grid', { scroll: false }))
    })

    it('#5 排序切换写 ?sort= 并保留无关参数，默认 updated 不落 URL，导航后可恢复', async () => {
        mocks.search = 'view=grid'
        mocks.list.mockResolvedValue({
            paradigms: [
                makeParadigm({ id: 'pb', title: 'Beta', updated_at: '2026-07-02T00:00:00Z' }),
                makeParadigm({ id: 'pa', title: 'Alpha', updated_at: '2026-07-01T00:00:00Z' }),
            ],
            total: 2,
        })
        const first = renderPage()
        await screen.findByText('Alpha')

        fireEvent.change(screen.getByRole('combobox', { name: 'Sort paradigms' }), { target: { value: 'links' } })
        expect(mocks.replace).toHaveBeenCalledWith('/paradigms?view=grid&sort=links', { scroll: false })
        first.unmount()

        // 模拟前进/后退导航到 ?sort=links：从 URL 恢复且不再重写
        mocks.search = 'view=grid&sort=links'
        mocks.replace.mockClear()
        const second = renderPage()
        await screen.findByText('Alpha')
        expect(mocks.replace).not.toHaveBeenCalled()

        // 切回默认 updated：清参而非写 sort=updated
        fireEvent.change(screen.getByRole('combobox', { name: 'Sort paradigms' }), { target: { value: 'updated' } })
        expect(mocks.replace).toHaveBeenCalledWith('/paradigms?view=grid', { scroll: false })
        second.unmount()
    })

    it('#3 选择模式：peek 契约保持、真实计数与 aria、清除、筛选剪枝、融合导航', async () => {
        const pa = makeParadigm({ id: 'pa', title: 'Alpha', target_kind: 'document' })
        const pb = makeParadigm({ id: 'pb', title: 'Beta', target_kind: 'codeset' })
        mocks.list.mockImplementation(async (filters?: { target_kind?: string }) =>
            filters?.target_kind === 'codeset'
                ? { paradigms: [pb], total: 1 }
                : { paradigms: [pa, pb], total: 2 })
        renderPage()
        await screen.findByText('Alpha')

        // 非选择模式：卡片仍打开既有 peek
        fireEvent.click(screen.getByRole('button', { name: 'Open paradigm Alpha' }))
        expect(mocks.openParadigm).toHaveBeenCalledWith('pa')

        // 进入选择模式：模式开关带准确 aria-pressed
        const toggle = screen.getByRole('button', { name: 'Fuse' })
        expect(toggle.getAttribute('aria-pressed')).toBe('false')
        fireEvent.click(toggle)
        expect(screen.getByRole('button', { name: 'Cancel' }).getAttribute('aria-pressed')).toBe('true')

        // 选择一张：操作条出现、真实计数、融合主操作不足两项 disabled
        fireEvent.click(screen.getByRole('button', { name: 'Select Alpha to fuse' }))
        expect(screen.getByRole('region', { name: 'Fusion selection actions' }).textContent).toContain('1 selected')
        expect(screen.getByRole('button', { name: '⇌ Fuse 1 paradigms' })).toHaveProperty('disabled', true)
        expect(screen.getByRole('button', { name: 'Deselect Alpha' })).toBeTruthy()

        // 第二张：计数更新、主操作可用，融合导航语义不变
        fireEvent.click(screen.getByRole('button', { name: 'Select Beta to fuse' }))
        expect(screen.getByRole('region', { name: 'Fusion selection actions' }).textContent).toContain('2 selected')
        fireEvent.click(screen.getByRole('button', { name: '⇌ Fuse 2 paradigms' }))
        expect(mocks.push).toHaveBeenCalledWith('/paradigms/fuse?ids=pa%2Cpb&from=%2Fparadigms')
        expect(mocks.toastError).not.toHaveBeenCalled()

        // 清除：操作条隐藏
        fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
        expect(screen.queryByRole('region', { name: 'Fusion selection actions' })).toBeNull()

        // 筛选后不可见选择被剪除：操作条隐藏，不留下隐藏选择
        fireEvent.click(screen.getByRole('button', { name: 'Select Alpha to fuse' }))
        expect(screen.getByRole('region', { name: 'Fusion selection actions' })).toBeTruthy()
        fireEvent.change(screen.getByRole('combobox', { name: 'Filter paradigms by type' }), { target: { value: 'codeset' } })
        await waitFor(() => expect(screen.queryByText('Alpha')).toBeNull())
        await waitFor(() => expect(screen.queryByRole('region', { name: 'Fusion selection actions' })).toBeNull())
    })

    it('#6 loading/partial hydrate 统计区占位稳定，水合完成无控制台错误', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

        let releaseList: (value: { paradigms: Paradigm[]; total: number }) => void = () => {}
        mocks.list.mockImplementation(
            () =>
                new Promise((resolve) => {
                    releaseList = resolve
                }),
        )
        const deferredVersions: Array<() => void> = []
        mocks.listVersions.mockImplementation(
            () =>
                new Promise((resolve) => {
                    deferredVersions.push(() => resolve({ versions: [], total: 0 }))
                }),
        )
        renderPage()

        // loading：统计区加载占位
        expect(await screen.findByText('Loading…')).toBeTruthy()

        // 列表到位、元数据未到：total 已显示，水合占位出现
        await act(async () => {
            releaseList({ paradigms: [makeParadigm({ id: 'pa', title: 'Alpha' })], total: 1 })
        })
        expect(await screen.findByText('1 paradigms')).toBeTruthy()
        expect(screen.getByText('Loading card details…')).toBeTruthy()

        // 水合完成：占位消失，统计数字保留
        await act(async () => {
            deferredVersions.forEach((release) => release())
        })
        await waitFor(() => expect(screen.queryByText('Loading card details…')).toBeNull())
        expect(screen.getByText('1 paradigms')).toBeTruthy()

        // 无真实控制台错误（过滤 RTL act 环境噪音）
        const realErrors = consoleError.mock.calls.filter(([first]) => !String(first).includes('not wrapped in act'))
        expect(realErrors).toEqual([])
        consoleError.mockRestore()
    })

    it('#6 error 可重试恢复，empty 诚实显示 total=0', async () => {
        mocks.list.mockRejectedValue(new Error('network down'))
        renderPage()

        expect(await screen.findByText('Paradigm shelf failed to load')).toBeTruthy()
        expect(screen.getByText('network down')).toBeTruthy()
        expect(mocks.list).toHaveBeenCalledTimes(1)

        mocks.list.mockResolvedValue({ paradigms: [], total: 0 })
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

        expect(await screen.findByText('You do not have any paradigms yet')).toBeTruthy()
        expect(screen.getByText('0 paradigms')).toBeTruthy()
        expect(mocks.list).toHaveBeenCalledTimes(2)
    })
})

describe('#5 排序/搜索/解析纯函数', () => {
    const item = (id: string, title: string, updatedAt: string, linkCount?: number) => ({
        ...baseShelfListItem(makeParadigm({ id, title, updated_at: updatedAt })),
        linkCount,
    })
    const ids = (items: ReadonlyArray<{ paradigm: Paradigm }>) => items.map((entry) => entry.paradigm.id)

    it('updated：updated_at 降序，同值保持输入序', () => {
        const items = [
            item('x', 'X', '2026-07-03T00:00:00Z'),
            item('y', 'Y', '2026-07-02T00:00:00Z'),
            item('z', 'Z', '2026-07-02T00:00:00Z'),
        ]
        expect(ids(sortShelfItems(items, 'updated', 'en'))).toEqual(['x', 'y', 'z'])
    })

    it('title：locale-aware 比较，同值回退稳定输入序', () => {
        const items = [
            item('b', 'banana', '2026-07-01T00:00:00Z'),
            item('s1', 'same', '2026-07-01T00:00:00Z'),
            item('a', 'Apple', '2026-07-01T00:00:00Z'),
            item('s2', 'same', '2026-07-01T00:00:00Z'),
        ]
        // base 字母序决定 Apple < banana；完全相同标题返回 0 → 保持输入序
        expect(ids(sortShelfItems(items, 'title', 'en'))).toEqual(['a', 'b', 's1', 's2'])
    })

    it('links：已知 linkCount 降序优先（含真实 0），未知保持原顺序垫底', () => {
        const items = [
            item('a', 'A', '2026-07-01T00:00:00Z'),
            item('b', 'B', '2026-07-01T00:00:00Z', 5),
            item('c', 'C', '2026-07-01T00:00:00Z'),
            item('d', 'D', '2026-07-01T00:00:00Z', 5),
            item('e', 'E', '2026-07-01T00:00:00Z', 0),
        ]
        // b/d 同值保持输入序；e 是真实 0（已知）排在未知之前；a/c 未知保持原相对顺序
        expect(ids(sortShelfItems(items, 'links', 'en'))).toEqual(['b', 'd', 'e', 'a', 'c'])
    })

    it('parseShelfSortParam：缺省/合法/显式默认/非法的判定', () => {
        expect(parseShelfSortParam(null)).toEqual({ sort: 'updated', dirty: false })
        expect(parseShelfSortParam('title')).toEqual({ sort: 'title', dirty: false })
        expect(parseShelfSortParam('links')).toEqual({ sort: 'links', dirty: false })
        expect(parseShelfSortParam('updated')).toEqual({ sort: 'updated', dirty: true })
        expect(parseShelfSortParam('bogus')).toEqual({ sort: 'updated', dirty: true })
    })

    it('filterShelfItemsByQuery：标题/摘要大小写不敏感包含，空串原样返回', () => {
        const items = [
            baseShelfListItem(makeParadigm({ id: 'a', title: 'Alpha patterns', summary: 'x' })),
            baseShelfListItem(makeParadigm({ id: 'b', title: 'Beta habits', summary: 'mentions ALPHA inside' })),
            baseShelfListItem(makeParadigm({ id: 'c', title: 'Gamma craft', summary: 'y' })),
        ]
        expect(ids(filterShelfItemsByQuery(items, 'alpha'))).toEqual(['a', 'b'])
        expect(ids(filterShelfItemsByQuery(items, 'ALPHA'))).toEqual(['a', 'b'])
        expect(ids(filterShelfItemsByQuery(items, '  '))).toEqual(['a', 'b', 'c'])
    })
})
