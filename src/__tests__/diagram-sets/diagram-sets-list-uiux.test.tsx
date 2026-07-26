import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import DiagramSetsPage from '@/modules/diagram-sets/pages/list-page'
import type { DiagramSetRow } from '@/components/draw/hooks/useDiagramSets'

const mocks = vi.hoisted(() => ({
    push: vi.fn(),
    refetch: vi.fn(),
    buildDraftHref: vi.fn(() => ({ ok: true as const, via: 'url' as const, href: '/paradigms/draft?assets=x' })),
    toastError: vi.fn(),
    // useDiagramSets 假数据：pages 按页号给出当前页数据，total/loading/error 直控。
    pages: { 1: [] as unknown[] } as Record<number, unknown[]>,
    total: 0,
    loading: false,
    error: null as string | null,
    lastFilter: null as Record<string, unknown> | null,
    spaceResult: { data: { items: [] as unknown[], total: 0 }, isLoading: false } as {
        data: { items: unknown[]; total: number } | undefined
        isLoading: boolean
    },
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mocks.push }),
}))

vi.mock('@tanstack/react-query', () => ({
    useQuery: () => mocks.spaceResult,
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) =>
            vars ? `${key} ${JSON.stringify(vars)}` : key,
    }),
}))

vi.mock('@/lib/api', () => ({
    api: { space: { listMyFiles: vi.fn() } },
}))

vi.mock('@/components/draw/hooks/useDiagramSets', () => ({
    useDiagramSets: (filter: Record<string, unknown>) => {
        mocks.lastFilter = filter
        const page = typeof filter.page === 'number' ? filter.page : 1
        return {
            items: mocks.pages[page] ?? [],
            total: mocks.total,
            loading: mocks.loading,
            error: mocks.error,
            refetch: mocks.refetch,
        }
    },
    reindexDiagramSet: vi.fn(),
}))

vi.mock('sonner', () => ({
    toast: { error: mocks.toastError },
}))

vi.mock('@/modules/paradigms/draft-navigation', () => ({
    buildDraftHref: mocks.buildDraftHref,
}))

// 重型/与本批契约无关的子组件收敛为桩件；GraphRenderer 为瀑布流卡片依赖，必须桩掉以免引入渲染引擎。
vi.mock('@/components/hf/FilterRail', () => ({ FilterRail: () => null }))
vi.mock('@/components/graph-renderer', () => ({ GraphRenderer: () => null }))
vi.mock('@/modules/diagram-sets/pages/_components/DiagramSetsEmptyState', () => ({ EmptyMine: () => null }))
vi.mock('@/modules/diagram-sets/components/DiagramDetailDrawer', () => ({
    DiagramDetailDrawer: ({ diagram, open }: { diagram: { name: string } | null; open: boolean }) =>
        open && diagram ? <div role="dialog">{diagram.name}</div> : null,
}))
vi.mock('@/components/paradigms', () => ({
    ParadigmViewTitle: ({ instanceLabel, instanceCount }: { instanceLabel: ReactNode; instanceCount: ReactNode }) => (
        <div>
            <span>{instanceLabel}</span>
            <span>{instanceCount}</span>
        </div>
    ),
}))

// 瀑布流依赖 ResizeObserver/缩略图抓取，桩掉。父页压力用例只验证分页状态把完整
// items 交给列表；列表本体的真实语义与键盘交互由本文件的小数据量用例覆盖。
// 这样不在全量并发门禁中为状态测试渲染 250 个复杂行而越过 5 秒上限。
vi.mock('@/modules/diagram-sets/pages/_components/DiagramMasonryGrid', () => ({
    DiagramMasonry: () => null,
    DiagramSkeletonMasonry: () => <div data-testid="diagram-skeleton-masonry" />,
    DiagramListView: ({
        items,
        listLabel,
        onOpen,
        selectedIds,
        onToggleSelect,
    }: {
        items: DiagramSetRow[]
        listLabel: string
        onOpen: (diagram: DiagramSetRow) => void
        selectedIds?: Set<string>
        onToggleSelect?: (diagram: DiagramSetRow) => void
    }) => (
        <div
            role="list"
            aria-label={listLabel}
            data-item-count={items.length}
            data-has-diagram-200={items.some((item) => item.name === 'diagram-200') ? 'true' : 'false'}
        >
            {items.slice(0, 20).map((diagram) => (
                <div role="listitem" key={diagram.id}>
                    {onToggleSelect ? (
                        <input
                            type="checkbox"
                            aria-label={diagram.name}
                            checked={selectedIds?.has(diagram.id) ?? false}
                            onChange={() => onToggleSelect(diagram)}
                        />
                    ) : null}
                    <button
                        type="button"
                        aria-label={diagram.name}
                        onClick={() => onOpen(diagram)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault()
                                onOpen(diagram)
                            }
                        }}
                    >
                        {diagram.name}
                    </button>
                </div>
            ))}
        </div>
    ),
}))

function makeDiagram(index: number): DiagramSetRow {
    return {
        id: `d-${index}`,
        name: `diagram-${index}`,
        engine: 'mermaid',
        source: 'graph TD; A-->B',
        description: `desc ${index}`,
        source_kind: 'user',
        visibility: 'private',
        tags: [],
        created_at: '2026-07-01T00:00:00Z',
        updated_at: '2026-07-01T00:00:00Z',
    }
}

function makeDiagrams(count: number, offset = 0): DiagramSetRow[] {
    return Array.from({ length: count }, (_, i) => makeDiagram(offset + i))
}

function makeSpaceFile(index: number) {
    return {
        id: `f-${index}`,
        project_id: `p-${index}`,
        project_name: `codeset-${index}`,
        path: `docs/diagram-${index}.mmd`,
        name: `space-diagram-${index}`,
        file_kind: 'graphviz' as const,
        updated_at: '2026-07-01T00:00:00Z',
    }
}

function setSpaceFiles(count: number, total: number) {
    mocks.spaceResult = {
        data: { items: Array.from({ length: count }, (_, i) => makeSpaceFile(i)), total },
        isLoading: false,
    }
}

describe('/diagram-sets 列表 UIUX（T8-F）', () => {
    beforeEach(() => {
        mocks.push.mockClear()
        mocks.refetch.mockClear()
        mocks.buildDraftHref.mockClear()
        mocks.toastError.mockClear()
        mocks.pages = { 1: [] }
        mocks.total = 0
        mocks.loading = false
        mocks.error = null
        mocks.lastFilter = null
        setSpaceFiles(0, 0)
    })

    afterEach(() => cleanup())

    it('视图切换：aria-pressed 状态、role=list/listitem 且 DOM 顺序即视觉顺序', () => {
        mocks.pages = { 1: makeDiagrams(3) }
        mocks.total = 3
        render(<DiagramSetsPage />)

        const masonryToggle = screen.getByRole('button', { name: 'diagrams.viewMasonry' })
        const listToggle = screen.getByRole('button', { name: 'diagrams.viewList' })
        expect(masonryToggle.getAttribute('aria-pressed')).toBe('true')
        expect(listToggle.getAttribute('aria-pressed')).toBe('false')
        expect(screen.queryByRole('list')).toBeNull()

        fireEvent.click(listToggle)
        expect(masonryToggle.getAttribute('aria-pressed')).toBe('false')
        expect(listToggle.getAttribute('aria-pressed')).toBe('true')

        const list = screen.getByRole('list', { name: 'diagrams.listLabel' })
        expect(list).toBeTruthy()
        const listItems = screen.getAllByRole('listitem')
        expect(listItems).toHaveLength(3)
        expect(listItems[0].textContent).toContain('diagram-0')
        expect(listItems[1].textContent).toContain('diagram-1')
        expect(listItems[2].textContent).toContain('diagram-2')

        fireEvent.click(masonryToggle)
        expect(screen.queryByRole('list')).toBeNull()
    })

    it('列表视图卡片键盘可聚焦，Enter/Space 打开既有详情抽屉', () => {
        mocks.pages = { 1: makeDiagrams(2) }
        mocks.total = 2
        render(<DiagramSetsPage />)

        fireEvent.click(screen.getByRole('button', { name: 'diagrams.viewList' }))
        const firstCard = screen.getByRole('button', { name: /diagram-0/ })
        firstCard.focus()
        expect(document.activeElement).toBe(firstCard)

        fireEvent.keyDown(firstCard, { key: 'Enter' })
        expect(screen.getByRole('dialog').textContent).toContain('diagram-0')

        fireEvent.click(screen.getByRole('button', { name: /diagram-1/ }))
        fireEvent.keyDown(screen.getByRole('button', { name: /diagram-1/ }), { key: ' ' })
        expect(screen.getByRole('dialog').textContent).toContain('diagram-1')
    })

    it('真实 DiagramListView 保留 list/listitem 与键盘激活语义', async () => {
        const actual = await vi.importActual<typeof import('@/modules/diagram-sets/pages/_components/DiagramMasonryGrid')>(
            '@/modules/diagram-sets/pages/_components/DiagramMasonryGrid',
        )
        const onOpen = vi.fn()
        render(<actual.DiagramListView items={makeDiagrams(3)} listLabel="真实列表" onOpen={onOpen} />)

        expect(screen.getByRole('list', { name: '真实列表' })).toBeTruthy()
        expect(screen.getAllByRole('listitem')).toHaveLength(3)
        const first = screen.getByRole('button', { name: /diagram-0/ })
        first.focus()
        expect(document.activeElement).toBe(first)
        fireEvent.keyDown(first, { key: 'Enter' })
        fireEvent.keyDown(screen.getByRole('button', { name: /diagram-1/ }), { key: ' ' })
        expect(onOpen).toHaveBeenNthCalledWith(1, makeDiagram(0))
        expect(onOpen).toHaveBeenNthCalledWith(2, makeDiagram(1))
    })

    it('圈选模式：aria-live 提示横幅、SelectionActionBar、清除与 ESC 退出、提取范式跳转', () => {
        mocks.pages = { 1: makeDiagrams(2) }
        mocks.total = 2
        render(<DiagramSetsPage />)

        expect(screen.queryByRole('status')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'paradigms.actions.distill' }))

        const banner = screen.getByRole('status')
        expect(banner.getAttribute('aria-live')).toBe('polite')
        expect(banner.textContent).toContain('diagrams.selectionModeHint')

        // 列表视图下勾选一张卡 → SelectionActionBar（region）与本地化计数出现
        fireEvent.click(screen.getByRole('button', { name: 'diagrams.viewList' }))
        fireEvent.click(screen.getByRole('checkbox', { name: 'diagram-0' }))
        const region = screen.getByRole('region', { name: 'diagrams.selectionBarLabel' })
        expect(region.textContent).toContain('diagrams.selectedCount {"count":1}')

        // 清除 → 操作条消失，仍停留在圈选模式
        fireEvent.click(screen.getByRole('button', { name: 'cards.common.clearSelection' }))
        expect(screen.queryByRole('region')).toBeNull()
        expect(screen.getByRole('status')).toBeTruthy()

        // 重新勾选 → 提取范式走 buildDraftHref 并跳转
        fireEvent.click(screen.getByRole('checkbox', { name: 'diagram-0' }))
        fireEvent.click(screen.getByRole('button', { name: /diagrams\.extractParadigm/ }))
        expect(mocks.buildDraftHref).toHaveBeenCalledTimes(1)
        expect(mocks.push).toHaveBeenCalledWith('/paradigms/draft?assets=x')

        // ESC → 清空选择并退出圈选模式
        fireEvent.keyDown(window, { key: 'Escape' })
        expect(screen.queryByRole('status')).toBeNull()
        expect(screen.queryByRole('region')).toBeNull()
    })

    it('分页累积：第 201 条经「加载更多」可达；查询变化重置回第 1 页', () => {
        mocks.pages = { 1: makeDiagrams(200), 2: makeDiagrams(50, 200) }
        mocks.total = 250
        render(<DiagramSetsPage />)

        // 初始第 1 页 200 条，显示已加载/总量并出现「加载更多」
        expect(screen.getAllByText('200 / 250').length).toBeGreaterThan(0)
        expect(mocks.lastFilter?.page).toBe(1)

        fireEvent.click(screen.getByRole('button', { name: 'diagrams.loadMore' }))
        expect(mocks.lastFilter?.page).toBe(2)

        // 累积 250 条：第 201 条（diagram-200）在列表视图中真实可达，且无更多时按钮消失
        fireEvent.click(screen.getByRole('button', { name: 'diagrams.viewList' }))
        const list = screen.getByRole('list', { name: 'diagrams.listLabel' })
        expect(list.getAttribute('data-item-count')).toBe('250')
        expect(list.getAttribute('data-has-diagram-200')).toBe('true')
        expect(screen.queryByRole('button', { name: 'diagrams.loadMore' })).toBeNull()
        expect(screen.getByText('250')).toBeTruthy()

        // 查询（q）变化 → 重置回第 1 页并丢弃累积数据
        fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'x' } })
        expect(mocks.lastFilter?.q).toBe('x')
        expect(mocks.lastFilter?.page).toBe(1)
        expect(list.getAttribute('data-item-count')).toBe('200')
        expect(list.getAttribute('data-has-diagram-200')).toBe('false')
        expect(screen.getAllByText('200 / 250').length).toBeGreaterThan(0)
        expect(screen.getByRole('button', { name: 'diagrams.loadMore' })).toBeTruthy()
    })

    it('加载失败展示 ErrorState（role=alert）结构化信息，重试真实触发 refetch', () => {
        mocks.error = 'network down'
        render(<DiagramSetsPage />)

        const alert = screen.getByRole('alert')
        expect(alert.textContent).toContain('diagrams.backendError')
        expect(alert.textContent).toContain('diagrams.loadErrorDescription')
        expect(alert.textContent).toContain('network down')

        fireEvent.click(screen.getByRole('button', { name: 'diagrams.retry' }))
        expect(mocks.refetch).toHaveBeenCalledTimes(1)
    })

    it('高度消费 --topbar-h token，不残留 3.5rem/7rem 魔数', () => {
        mocks.pages = { 1: makeDiagrams(1) }
        mocks.total = 1
        const { container } = render(<DiagramSetsPage />)

        const outer = container.firstElementChild
        expect(outer?.className).toContain('var(--topbar-h)')
        expect(outer?.className).not.toContain('3.5rem')
        expect(container.querySelector('[class*="7rem"]')).toBeNull()
        expect(container.querySelector('[class*="--topbar-h"]')).not.toBeNull()
    })

    it('Space 聚合：total 可得出时显示本地化「还有 N 项」，文件点击进入对应 codeset Space', () => {
        mocks.pages = { 1: makeDiagrams(1) }
        mocks.total = 1
        setSpaceFiles(2, 5)
        render(<DiagramSetsPage />)

        expect(screen.getByText('diagrams.spaceMore {"count":3}')).toBeTruthy()

        fireEvent.click(screen.getByRole('button', { name: /space-diagram-0/ }))
        expect(mocks.push).toHaveBeenCalledWith('/codesets/p-0/space')
    })

    it('Space 聚合：total 不超过已加载数时不显示剩余说明', () => {
        mocks.pages = { 1: makeDiagrams(1) }
        mocks.total = 1
        setSpaceFiles(2, 2)
        render(<DiagramSetsPage />)

        expect(screen.queryByText(/diagrams\.spaceMore/)).toBeNull()
    })
})
