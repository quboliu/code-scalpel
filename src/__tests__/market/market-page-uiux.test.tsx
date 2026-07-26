import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import MarketPage from '@/app/(dashboard)/market/page'
import type { MarketAsset, MarketAssetKind } from '@/lib/api'

const mocks = vi.hoisted(() => ({
    search: '',
    replace: vi.fn(),
    push: vi.fn(),
    listAssets: vi.fn(),
    fork: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    quickLookProps: { current: null as null | Record<string, any> },
}))

vi.mock('next/navigation', () => ({
    useSearchParams: () => new URLSearchParams(mocks.search),
    useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
    usePathname: () => '/market',
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({ locale: 'en', t: (key: string) => key }),
}))

vi.mock('@/lib/api', () => ({
    api: {
        market: {
            listAssets: mocks.listAssets,
        },
    },
    hasMarketAssetAction: (asset: MarketAsset, action: string) =>
        Array.isArray(asset.actions) && asset.actions.includes(action as MarketAsset['actions'][number]),
    resolveCsApiUrl: (path: string) => path,
}))

vi.mock('@/platform/modules/runtime-registry', () => ({
    getMarketAssetRuntime: () => ({
        fork: mocks.fork,
        fullPageHref: (asset: MarketAsset) => `/assets/${asset.kind}/${asset.id}`,
    }),
}))

vi.mock('sonner', () => ({
    toast: { success: mocks.toastSuccess, error: mocks.toastError },
}))

// QuickLook 桩件：只记录 props，fork 闭环通过 onFork 直接驱动。
vi.mock('@/components/market/MarketQuickLook', () => ({
    MarketQuickLook: (props: Record<string, any>) => {
        mocks.quickLookProps.current = props
        return props.open ? <div data-testid="quicklook" /> : null
    },
}))

let assetSeq = 0
function asset(kind: MarketAssetKind, id: string, actions: MarketAsset['actions'] = ['view']): MarketAsset {
    assetSeq += 1
    return {
        kind,
        id,
        title: `${kind} ${id}`,
        owner_id: `owner-${assetSeq}`,
        actions,
        capabilities: [],
        updated_at: '2026-07-01T00:00:00Z',
        created_at: '2026-06-30T00:00:00Z',
    }
}

function renderPage() {
    return render(<MarketPage />)
}

function cards(): HTMLElement[] {
    return screen.queryAllByTestId('market-asset-card')
}

// T8-H（仅桌面）：URL ?q/page/sort/type 读写清参、桌面分页、browse 部分失败逐项重试、
// 筛选提示与清除、Fork {id}/void 两种成功路径。窄屏累积加载已撤销，不在覆盖范围。
describe('/market T8-H 桌面契约', () => {
    beforeEach(() => {
        mocks.search = ''
        mocks.replace.mockClear()
        mocks.push.mockClear()
        mocks.fork.mockReset()
        mocks.fork.mockResolvedValue({ id: 'forked-1' })
        mocks.toastSuccess.mockClear()
        mocks.toastError.mockClear()
        mocks.quickLookProps.current = null
        mocks.listAssets.mockReset()
        mocks.listAssets.mockResolvedValue({ items: [], total: 0 })
    })

    afterEach(() => cleanup())

    it('合法 ?type/?q/?page/?sort 从 URL 恢复，且不改写 URL', async () => {
        mocks.search = 'type=diagram&q=foo&page=2&sort=name'
        mocks.listAssets.mockResolvedValue({ items: [asset('diagram', 'd1')], total: 48 })
        renderPage()

        await screen.findAllByTestId('market-asset-card')
        expect(mocks.listAssets).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'diagram', q: 'foo', sort: 'name', page: 2, page_size: 24 }),
        )
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('非法 type/page/sort 参数幂等清理（replace + scroll:false）', async () => {
        mocks.search = 'type=bogus&page=0&sort=nope'
        renderPage()

        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/market', { scroll: false }))
    })

    it('冗余 page=1 清掉但保留合法 type', async () => {
        mocks.search = 'type=diagram&page=1'
        renderPage()

        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/market?type=diagram', { scroll: false }))
    })

    it('桌面分页：点击下一页写 ?page=2 并保留既有 query', async () => {
        mocks.search = 'type=diagram'
        mocks.listAssets.mockResolvedValue({ items: [asset('diagram', 'd1')], total: 48 })
        renderPage()

        await screen.findAllByTestId('market-asset-card')
        fireEvent.click(screen.getByRole('button', { name: 'market.assets.nextPage' }))
        expect(mocks.replace).toHaveBeenCalledWith('/market?type=diagram&page=2', { scroll: false })
    })

    it('browse 部分失败：成功分区保留，失败分区胶囊逐项重试并合回', async () => {
        let docFails = true
        mocks.listAssets.mockImplementation(async (params: { type?: string; page_size?: number }) => {
            if (params.page_size === 8) {
                if (params.type === 'doc' && docFails) throw new Error('boom')
                const kind = (params.type ?? 'doc') as MarketAssetKind
                return { items: [asset(kind, `${kind}-1`)], total: 1 }
            }
            return { items: [], total: 0 }
        })
        renderPage()

        // doc 失败：其余 3 个分区照常展示，失败胶囊出现，不走全页错误。
        await waitFor(() => expect(cards()).toHaveLength(3))
        expect(screen.getByText('market.assets.sectionFailed')).toBeTruthy()
        expect(screen.queryByText('market.assets.errorTitle')).toBeNull()

        docFails = false
        fireEvent.click(screen.getByRole('button', { name: 'market.assets.retry' }))

        // 重试成功后分区合回（注册顺序），胶囊消失。
        await waitFor(() => expect(cards()).toHaveLength(4))
        expect(screen.queryByText('market.assets.sectionFailed')).toBeNull()
        expect(mocks.listAssets).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'doc', page: 1, page_size: 8 }),
        )
    })

    it('browse 全部失败：走全页错误，整体重试后恢复分区', async () => {
        let allFail = true
        mocks.listAssets.mockImplementation(async () => {
            if (allFail) throw new Error('boom')
            return { items: [], total: 0 }
        })
        renderPage()

        await screen.findByText('market.assets.errorTitle')
        expect(cards()).toHaveLength(0)

        allFail = false
        mocks.listAssets.mockImplementation(async (params: { type?: string }) => {
            const kind = (params.type ?? 'doc') as MarketAssetKind
            return { items: [asset(kind, `${kind}-1`)], total: 1 }
        })
        fireEvent.click(screen.getByRole('button', { name: 'market.assets.retry' }))

        await waitFor(() => expect(cards()).toHaveLength(4))
        expect(screen.queryByText('market.assets.errorTitle')).toBeNull()
    })

    it('筛选提示：展示活动筛选计数与清除入口，清除后回 /market', async () => {
        mocks.search = 'type=diagram'
        mocks.listAssets.mockResolvedValue({ items: [asset('diagram', 'd1')], total: 1 })
        renderPage()

        await screen.findByText('market.assets.filtersActive')
        fireEvent.click(screen.getByRole('button', { name: 'market.assets.clearFilters' }))
        expect(mocks.replace).toHaveBeenCalledWith('/market', { scroll: false })
    })

    it('Fork 返回 {id}：成功 toast 带「查看」action 并关闭 QuickLook', async () => {
        mocks.search = 'type=diagram'
        mocks.listAssets.mockResolvedValue({ items: [asset('diagram', 'd1', ['view', 'fork'])], total: 1 })
        renderPage()

        fireEvent.click(await screen.findByRole('button', { name: 'market.assets.openAsset' }))
        await screen.findByTestId('quicklook')

        const props = mocks.quickLookProps.current!
        await act(async () => props.onFork(props.asset))

        expect(mocks.toastSuccess).toHaveBeenCalledWith(
            'market.forkSuccess',
            expect.objectContaining({ action: expect.objectContaining({ label: 'market.forkView' }) }),
        )
        expect(screen.queryByTestId('quicklook')).toBeNull()
        expect(mocks.toastError).not.toHaveBeenCalled()
    })

    it('Fork 返回 void（旧契约）：只报成功，不捏造导航目标，弹窗保留', async () => {
        mocks.fork.mockResolvedValue(undefined)
        mocks.search = 'type=diagram'
        mocks.listAssets.mockResolvedValue({ items: [asset('diagram', 'd1', ['view', 'fork'])], total: 1 })
        renderPage()

        fireEvent.click(await screen.findByRole('button', { name: 'market.assets.openAsset' }))
        await screen.findByTestId('quicklook')

        const props = mocks.quickLookProps.current!
        await act(async () => props.onFork(props.asset))

        expect(mocks.toastSuccess).toHaveBeenCalledWith('market.forkSuccess')
        expect(screen.queryByTestId('quicklook')).not.toBeNull()
        expect(mocks.push).not.toHaveBeenCalled()
    })

    it('Fork 失败：错误 toast，弹窗保留可重试', async () => {
        mocks.fork.mockRejectedValue(new Error('fork denied'))
        mocks.search = 'type=diagram'
        mocks.listAssets.mockResolvedValue({ items: [asset('diagram', 'd1', ['view', 'fork'])], total: 1 })
        renderPage()

        fireEvent.click(await screen.findByRole('button', { name: 'market.assets.openAsset' }))
        await screen.findByTestId('quicklook')

        const props = mocks.quickLookProps.current!
        await act(async () => props.onFork(props.asset))

        expect(mocks.toastError).toHaveBeenCalledWith('fork denied')
        expect(mocks.toastSuccess).not.toHaveBeenCalled()
        expect(screen.queryByTestId('quicklook')).not.toBeNull()
    })
})
