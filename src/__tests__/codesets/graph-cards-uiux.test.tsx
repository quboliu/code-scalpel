import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import CardsGraphPage, { CardsShellMessage } from '@/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage'
import CardsGraphView from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView'
import { CardsGraphCanvas } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphCanvas'
import { CardsKnowledgeGraphCanvas } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsKnowledgeGraphCanvas'
import { useCardsNavigation } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation'
import { CARDS_ONBOARDING_DISMISSED_STORAGE_KEY } from '@/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsOnboarding'
import { buildCardsLocale } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales'
import type {
    CardsFile,
    CardsGraphModel,
    CardsLayer,
    CardsPackage,
    CardsSelection,
    CardsSymbol,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'
import type {
    CardsKnowledgeEdge,
    CardsKnowledgeEdgeType,
    CardsKnowledgeNode,
} from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeGraph'
import type { CardsKnowledgePositionedNode } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsKnowledgeForceLayout'
import { getCardsLocale } from './helpers/cardsLocale'

import zhMessages from '../../../messages/zh.json'

// —— 可变的导航/国际化状态：驱动 next/navigation 与 next-intl mock ——
const navState = vi.hoisted(() => ({
    search: '',
    router: { replace: vi.fn() as ReturnType<typeof vi.fn> },
}))
const intlState = vi.hoisted(() => ({ messages: null as unknown }))

// —— React Flow 桩：捕获 fitView/setCenter 真实调用参数（reduced-motion 观察点），
// 并捕获传给 ReactFlow 的 edges（animated 观察点）；不载入真实画布 ——
const flowMock = vi.hoisted(() => ({
    fitView: vi.fn(),
    setCenter: vi.fn(),
    getNode: vi.fn(),
    getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 1 })),
    getNodes: vi.fn(() => []),
    getEdges: vi.fn(() => []),
    setViewport: vi.fn(),
    lastReactFlowProps: null as null | Record<string, unknown>,
}))

vi.mock('@xyflow/react', () => ({
    Background: () => null,
    BackgroundVariant: { Dots: 'dots' },
    Controls: () => null,
    getSmoothStepPath: () => ['M 0 0 L 1 1', 0, 0],
    Handle: () => null,
    MarkerType: { ArrowClosed: 'arrowclosed' },
    MiniMap: () => null,
    Position: {
        Top: 'top',
        Bottom: 'bottom',
        Left: 'left',
        Right: 'right',
    },
    ReactFlow: (props: { children?: ReactNode; onPaneClick?: () => void }) => {
        flowMock.lastReactFlowProps = props as unknown as Record<string, unknown>
        return (
            <div data-testid="ua-cards-react-flow" onClick={props.onPaneClick}>
                {props.children}
            </div>
        )
    },
    ReactFlowProvider: ({ children }: { children?: ReactNode }) => <>{children}</>,
    useReactFlow: () => ({
        fitView: flowMock.fitView,
        getEdges: flowMock.getEdges,
        getNode: flowMock.getNode,
        getNodes: flowMock.getNodes,
        getViewport: flowMock.getViewport,
        setCenter: flowMock.setCenter,
        setViewport: flowMock.setViewport,
    }),
}))

vi.mock('next/navigation', () => ({
    useRouter: () => navState.router,
    useSearchParams: () => new URLSearchParams(navState.search),
    usePathname: () => '/codesets/p1/graph',
}))

vi.mock('next-intl', () => ({
    useMessages: () => intlState.messages,
    useTranslations: () => (key: string) => key,
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'zh',
        setLocale: vi.fn(),
        t: (key: string) => key,
        list: () => [],
    }),
}))

// buildCardsLocale 用真实实现包一层 spy：验证 #6 memo 依赖收窄后的重建行为，
// 而不是断言实现细节。
vi.mock('@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/app/(dashboard)/codesets/[id]/graph/cards/lib/locales')>()
    return {
        ...actual,
        buildCardsLocale: vi.fn(actual.buildCardsLocale),
    }
})

// 可动态翻转的 matchMedia 桩：只对 prefers-reduced-motion 查询回应该前偏好，
// 其他查询（如 useCardsIsMobile 的断点）恒不匹配，避免误触发布局分支。
// 每个 query 缓存独立 MQL（多个订阅者各自注册 listener 都收得到），change 时
// 按 query 派发携带正确 matches/media 的 event 对象（useCardsIsMobile 读 event.matches）。
function stubMatchMedia(initialMatches: boolean) {
    let matches = initialMatches
    type ChangeListener = (event: { matches: boolean; media: string }) => void
    const mqlByQuery = new Map<string, { listeners: Set<ChangeListener> }>()
    const isReducedMotionQuery = (query: string) => query.includes('prefers-reduced-motion')
    vi.stubGlobal('matchMedia', (query: string) => {
        let entry = mqlByQuery.get(query)
        if (!entry) {
            entry = { listeners: new Set() }
            mqlByQuery.set(query, entry)
        }
        const listeners = entry.listeners
        return {
            media: query,
            onchange: null,
            addEventListener: (_type: string, listener: ChangeListener) => listeners.add(listener),
            removeEventListener: (_type: string, listener: ChangeListener) => listeners.delete(listener),
            addListener: (listener: ChangeListener) => listeners.add(listener),
            removeListener: (listener: ChangeListener) => listeners.delete(listener),
            dispatchEvent: () => false,
            get matches() {
                return isReducedMotionQuery(query) ? matches : false
            },
        }
    })
    return {
        setMatches(next: boolean) {
            matches = next
            for (const [query, entry] of mqlByQuery) {
                const event = { matches: isReducedMotionQuery(query) ? next : false, media: query }
                entry.listeners.forEach((listener) => listener(event))
            }
        },
    }
}

function clearThemeCookie() {
    document.cookie = 'cs_theme=; path=/; max-age=0'
}

beforeEach(() => {
    navState.search = ''
    navState.router = { replace: vi.fn() }
    intlState.messages = { cards: zhMessages.cards }
    window.localStorage.clear()
    window.localStorage.setItem(CARDS_ONBOARDING_DISMISSED_STORAGE_KEY, '1')
    window.requestAnimationFrame = (callback: FrameRequestCallback) => window.setTimeout(callback, 0) as unknown as number
    window.cancelAnimationFrame = (id: number) => window.clearTimeout(id)
    clearThemeCookie()
    flowMock.lastReactFlowProps = null
    flowMock.getNode.mockReset()
    // 每个用例从零开始统计镜头调用，避免前一用例的 duration 污染后续断言；
    // mockClear 只清调用历史，fitView/setCenter 本身无默认实现需要保留。
    flowMock.fitView.mockClear()
    flowMock.setCenter.mockClear()
})

afterEach(() => {
    vi.unstubAllGlobals()
    clearThemeCookie()
})

// —— #4 状态壳主题跟随全站 cs_theme 偏好 ——
describe('#4 Cards 状态壳主题与全站偏好一致', () => {
    it('cs_theme=light 时 loading/empty/error 壳均为 light-minimal', () => {
        document.cookie = 'cs_theme=light; path=/'
        const locale = getCardsLocale('zh')
        const { rerender } = render(<CardsShellMessage locale={locale} title={locale.common.loading} />)

        expect(screen.getByTestId('ua-cards-status-shell').getAttribute('data-theme-preset')).toBe('light-minimal')
        expect(screen.getByTestId('ua-cards-status-shell').getAttribute('data-theme')).toBe('light')
        expect(screen.getByTestId('ua-cards-status-shell').style.getPropertyValue('--ua-root')).toBe('#f4f6f4')
        expect(screen.getByTestId('ua-cards-status-shell').style.getPropertyValue('--glass-bg')).toBe('rgba(255, 255, 255, 0.8)')
        expect(screen.getByTestId('ua-cards-status-main').getAttribute('data-state')).toBe('loading')

        rerender(<CardsShellMessage locale={locale} title={locale.common.emptyTitle} body={locale.common.emptyBody} />)
        expect(screen.getByTestId('ua-cards-status-shell').getAttribute('data-theme-preset')).toBe('light-minimal')
        expect(screen.getByTestId('ua-cards-status-main').getAttribute('data-state')).toBe('empty')

        rerender(<CardsShellMessage locale={locale} title={locale.common.errorTitle} body="boom" danger />)
        expect(screen.getByTestId('ua-cards-status-shell').getAttribute('data-theme-preset')).toBe('light-minimal')
        expect(screen.getByTestId('ua-cards-status-main').getAttribute('data-state')).toBe('error')
    })

    it('cs_theme=dark 时状态壳为 dark-gold', () => {
        document.cookie = 'cs_theme=dark; path=/'
        const locale = getCardsLocale('zh')
        const { rerender } = render(<CardsShellMessage locale={locale} title={locale.common.loading} />)

        expect(screen.getByTestId('ua-cards-status-shell').getAttribute('data-theme-preset')).toBe('dark-gold')
        expect(screen.getByTestId('ua-cards-status-shell').getAttribute('data-theme')).toBe('dark')
        expect(screen.getByTestId('ua-cards-status-shell').style.getPropertyValue('--ua-root')).toBe('#0a0a0a')
        expect(screen.getByTestId('ua-cards-status-shell').style.getPropertyValue('--glass-bg')).toBe('rgba(20, 20, 20, 0.8)')

        rerender(<CardsShellMessage locale={locale} title={locale.common.errorTitle} body="boom" danger />)
        expect(screen.getByTestId('ua-cards-status-shell').getAttribute('data-theme-preset')).toBe('dark-gold')
        expect(screen.getByTestId('ua-cards-status-main').getAttribute('data-state')).toBe('error')
    })

    it('缺失或非法 cs_theme 一律回落 light-minimal', () => {
        const locale = getCardsLocale('zh')
        const { rerender } = render(<CardsShellMessage locale={locale} title={locale.common.loading} />)
        expect(screen.getByTestId('ua-cards-status-shell').getAttribute('data-theme-preset')).toBe('light-minimal')

        document.cookie = 'cs_theme=neon; path=/'
        rerender(<CardsShellMessage locale={locale} title={locale.common.loading} />)
        expect(screen.getByTestId('ua-cards-status-shell').getAttribute('data-theme-preset')).toBe('light-minimal')
    })
})

// —— #6 locale memo 只依赖 messages.cards ——
describe('#6 Cards locale memo 精准依赖', () => {
    it('messages 容器无关变动不重建 locale，messages.cards 变动才重建', async () => {
        vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
        const buildSpy = buildCardsLocale as unknown as ReturnType<typeof vi.fn>
        buildSpy.mockClear()

        const { rerender } = render(<CardsGraphPage projectId="p1" />)
        await waitFor(() => screen.getByTestId('ua-cards-status-shell'))
        const initialCalls = buildSpy.mock.calls.length
        expect(initialCalls).toBeGreaterThan(0)

        // 新容器、相同 messages.cards 引用：不得重建。
        intlState.messages = { cards: zhMessages.cards, unrelated: { rev: 2 } }
        rerender(<CardsGraphPage projectId="p1" />)
        expect(buildSpy.mock.calls.length).toBe(initialCalls)

        // messages.cards 引用变化：必须重建。
        intlState.messages = { cards: { ...zhMessages.cards }, unrelated: { rev: 3 } }
        rerender(<CardsGraphPage projectId="p1" />)
        expect(buildSpy.mock.calls.length).toBeGreaterThan(initialCalls)
    })
})

// —— #9 reduced motion 是运行期完整行为 ——
describe('#9 Cards reduced motion 运行期行为', () => {
    it('初始开启时结构画布所有程序化镜头移动时长为 0', async () => {
        stubMatchMedia(true)
        flowMock.getNode.mockImplementation((id: string) => ({
            id,
            position: { x: 100, y: 200 },
            width: 200,
            height: 100,
            hidden: false,
        }))
        // 选中居中 + container 聚焦（tour 激活时选中居中被抑制，故分开渲染）。
        renderStructuralCanvas({
            sliceKey: 'overview',
            selectedNodeId: 'file:pkg/api/server.ts',
            containerFocusNodeId: 'container:c1',
        })
        await waitFor(() => expect(flowMock.setCenter.mock.calls.length).toBeGreaterThanOrEqual(2))
        await waitFor(() => expect(flowMock.fitView).toHaveBeenCalled())
        for (const call of flowMock.setCenter.mock.calls) {
            expect((call[2] as { duration?: number }).duration).toBe(0)
        }
        for (const call of flowMock.fitView.mock.calls) {
            expect((call[0] as { duration?: number }).duration).toBe(0)
        }

        flowMock.fitView.mockClear()
        renderStructuralCanvas({ sliceKey: 'overview', tourHighlightedNodeIds: ['t1'] })
        await waitFor(() => expect(flowMock.fitView).toHaveBeenCalled())
        for (const call of flowMock.fitView.mock.calls) {
            expect((call[0] as { duration?: number }).duration).toBe(0)
        }
    })

    it('偏好关闭时保持既有时长（400/450/360）', async () => {
        stubMatchMedia(false)
        flowMock.getNode.mockImplementation((id: string) => ({
            id,
            position: { x: 100, y: 200 },
            width: 200,
            height: 100,
            hidden: false,
        }))
        renderStructuralCanvas({
            sliceKey: 'overview',
            selectedNodeId: 'file:pkg/api/server.ts',
            containerFocusNodeId: 'container:c1',
        })

        await waitFor(() => expect(flowMock.setCenter.mock.calls.length).toBeGreaterThanOrEqual(2))
        await waitFor(() => expect(flowMock.fitView).toHaveBeenCalledWith({ duration: 400, padding: 0.18 }))
        const centerDurations = flowMock.setCenter.mock.calls.map((call) => (call[2] as { duration?: number }).duration)
        expect(centerDurations).toContain(450)
        expect(centerDurations).toContain(360)

        renderStructuralCanvas({ sliceKey: 'overview', tourHighlightedNodeIds: ['t1'] })
        await waitFor(() => expect(flowMock.fitView).toHaveBeenCalledWith(
            expect.objectContaining({ duration: 450 }),
        ))
    })

    it('container 聚焦收尾延迟随偏好即时化（380ms ↔ 0ms）', () => {
        vi.useFakeTimers()
        try {
            // vi.useFakeTimers() 自带的 fake rAF 按 16ms 步进，会覆盖 beforeEach 的
            // 委派赋值，advance(1) 到不了 16ms 导致 tick 不触发。这里显式把全局
            // rAF 桩回 fake setTimeout（0ms），afterEach 的 unstubAllGlobals 恢复。
            vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(callback, 0))
            vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id))
            const media = stubMatchMedia(true)
            flowMock.getNode.mockImplementation((id: string) => ({
                id,
                position: { x: 100, y: 200 },
                width: 200,
                height: 100,
                hidden: false,
            }))
            const onDone = vi.fn()
            const first = renderStructuralCanvas({
                sliceKey: 'layer:layer-runtime',
                containerFocusNodeId: 'container:c1',
                onContainerFocusDone: onDone,
            })

            // rAF 桩（setTimeout 0）在 t=0 触发 tick；0ms 的 onDone 在同一 advance
            // 窗口内随 tick 一并触发——这是 0ms schedule 的实际时序。
            act(() => { vi.advanceTimersByTime(1) })
            expect(flowMock.setCenter).toHaveBeenCalledWith(200, 250, { zoom: 1, duration: 0 })
            expect(onDone).toHaveBeenCalledTimes(1)
            first.unmount()

            media.setMatches(false)
            flowMock.setCenter.mockClear()
            const onDoneSlow = vi.fn()
            renderStructuralCanvas({
                sliceKey: 'layer:layer-runtime:2',
                containerFocusNodeId: 'container:c2',
                onContainerFocusDone: onDoneSlow,
            })
            // tick 同样在 t=0 触发，onDone 排到 t=0+380；第一次 advance 后时钟在 t=1。
            act(() => { vi.advanceTimersByTime(1) })
            expect(flowMock.setCenter).toHaveBeenCalledWith(200, 250, { zoom: 1, duration: 360 })
            expect(onDoneSlow).not.toHaveBeenCalled()
            act(() => { vi.advanceTimersByTime(378) })
            expect(onDoneSlow).not.toHaveBeenCalled()
            act(() => { vi.advanceTimersByTime(1) })
            expect(onDoneSlow).toHaveBeenCalledTimes(1)
        } finally {
            vi.useRealTimers()
        }
    })

    it('运行时 false→true→false 后，切片切换的 fitView 时长立即跟随', async () => {
        const media = stubMatchMedia(false)
        const { rerender } = renderStructuralCanvas({ sliceKey: 'overview' })
        await waitFor(() => expect(flowMock.fitView).toHaveBeenCalledWith({ duration: 400, padding: 0.18 }))

        flowMock.fitView.mockClear()
        act(() => media.setMatches(true))
        rerender(<CanvasProbe sliceKey="layer:layer-runtime" />)
        await waitFor(() => expect(flowMock.fitView).toHaveBeenCalledWith({ duration: 0, padding: 0.18 }))

        flowMock.fitView.mockClear()
        act(() => media.setMatches(false))
        rerender(<CanvasProbe sliceKey="pkg:pkg/api" />)
        await waitFor(() => expect(flowMock.fitView).toHaveBeenCalledWith({ duration: 400, padding: 0.18 }))
    })

    it('CardsGraphView 自己的 fitView（fit 按钮与 deep-dive）随偏好即时化', async () => {
        const media = stubMatchMedia(false)
        const locale = getCardsLocale('zh')
        render(
            <CardsGraphView
                projectId="p1"
                model={modelFixture()}
                locale={locale}
                localeCode="zh"
                onLocaleChange={vi.fn()}
            />,
        )

        const fitButton = (await screen.findAllByText(locale.common.fitView))[0]
        flowMock.fitView.mockClear()
        fireEvent.click(fitButton)
        expect(flowMock.fitView).toHaveBeenCalledWith({ duration: 450, padding: 0.18 })

        act(() => media.setMatches(true))
        flowMock.fitView.mockClear()
        fireEvent.click(fitButton)
        expect(flowMock.fitView).toHaveBeenCalledWith({ duration: 0, padding: 0.18 })

        act(() => media.setMatches(false))
        flowMock.fitView.mockClear()
        fireEvent.click(screen.getAllByTestId('ua-cards-persona-deep')[0])
        expect(flowMock.fitView).toHaveBeenCalledWith({ duration: 450, padding: 0.18 })

        act(() => media.setMatches(true))
        flowMock.fitView.mockClear()
        fireEvent.click(screen.getAllByTestId('ua-cards-persona-deep')[0])
        expect(flowMock.fitView).toHaveBeenCalledWith({ duration: 0, padding: 0.18 })
    })

    it('Knowledge 选中居中时长与 animated edge 随偏好与运行时切换即时反映', async () => {
        const media = stubMatchMedia(false)
        flowMock.getNode.mockImplementation((id: string) => ({
            id,
            position: { x: 0, y: 0 },
            width: 188,
            height: 76,
            hidden: false,
        }))
        render(
            <CardsKnowledgeGraphCanvas
                nodes={knowledgeNodes()}
                edges={[knowledgeEdge('e1', 'k1', 'k2', 'references')]}
                selection="k1"
                ariaLabel="knowledge"
            />,
        )

        await waitFor(() => expect(flowMock.lastReactFlowProps).toBeTruthy())
        const flowEdges = () => (flowMock.lastReactFlowProps as { edges: Array<{ animated?: boolean }> }).edges
        expect(flowEdges()[0].animated).toBe(true)
        await waitFor(() => expect(flowMock.setCenter).toHaveBeenCalled())
        expect((flowMock.setCenter.mock.calls[0][2] as { duration?: number }).duration).toBe(450)

        act(() => media.setMatches(true))
        expect(flowEdges()[0].animated).toBe(false)

        act(() => media.setMatches(false))
        expect(flowEdges()[0].animated).toBe(true)
    })

    it('初始开启时 Knowledge animated edge 直接关闭', async () => {
        stubMatchMedia(true)
        render(
            <CardsKnowledgeGraphCanvas
                nodes={knowledgeNodes()}
                edges={[knowledgeEdge('e1', 'k1', 'k2', 'references')]}
                selection={null}
                ariaLabel="knowledge"
            />,
        )

        await waitFor(() => expect(flowMock.lastReactFlowProps).toBeTruthy())
        const flowEdges = (flowMock.lastReactFlowProps as { edges: Array<{ animated?: boolean }> }).edges
        expect(flowEdges[0].animated).toBe(false)
    })
})

// —— #10 Cards node 深链 v1 ——
describe('#10 Cards node 深链 v1', () => {
    it('模型就绪后按 node 恢复正确层级与选中，且不回写 URL', () => {
        navState.search = 'view=cards&node=file:pkg/api/server.ts'
        const router = { replace: vi.fn() }
        navState.router = router
        const { result } = renderHook(() => useCardsNavigation(modelFixture(), 'structural'))

        expect(result.current.selectedNodeId).toBe('file:pkg/api/server.ts')
        expect(result.current.activeLayerId).toBe('layer-runtime')
        expect(result.current.activePackageId).toBe('pkg/api')
        expect(router.replace).not.toHaveBeenCalled()
    })

    it('layer/package 级 node 深链恢复到对应层级', () => {
        navState.search = 'view=cards&node=layer:layer-runtime'
        const layerRouter = { replace: vi.fn() }
        navState.router = layerRouter
        const layerHook = renderHook(() => useCardsNavigation(modelFixture(), 'structural'))
        expect(layerHook.result.current.selectedNodeId).toBe('layer:layer-runtime')
        expect(layerHook.result.current.activeLayerId).toBeNull()
        expect(layerHook.result.current.activePackageId).toBeNull()
        layerHook.unmount()

        navState.search = 'view=cards&node=pkg:pkg/api'
        const pkgRouter = { replace: vi.fn() }
        navState.router = pkgRouter
        const pkgHook = renderHook(() => useCardsNavigation(modelFixture(), 'structural'))
        expect(pkgHook.result.current.selectedNodeId).toBe('pkg:pkg/api')
        expect(pkgHook.result.current.activeLayerId).toBe('layer-runtime')
        expect(pkgHook.result.current.activePackageId).toBeNull()
    })

    it('无效或未知 node 安全忽略：不抛错、不伪造选中、不动 URL', () => {
        for (const bad of ['node=kg:not-structural', 'node=ghost:missing']) {
            navState.search = `view=cards&${bad}&diffFiles=a.ts`
            const router = { replace: vi.fn() }
            navState.router = router
            const { result, unmount } = renderHook(() => useCardsNavigation(modelFixture(), 'structural'))
            expect(result.current.selectedNodeId).toBeNull()
            expect(router.replace).not.toHaveBeenCalled()
            unmount()
        }
    })

    it('用户选中以 scroll:false 同步 node，保留 view=cards 与无关参数；清除时删除 node', () => {
        navState.search = 'view=cards&diffFiles=a.ts,b.ts&foo=bar'
        const router = { replace: vi.fn() }
        navState.router = router
        const { result, rerender } = renderHook(() => useCardsNavigation(modelFixture(), 'structural'))

        act(() => result.current.revealNode('file:pkg/api/server.ts'))

        expect(router.replace).toHaveBeenCalledTimes(1)
        const [url1, options1] = router.replace.mock.calls[0] as [string, { scroll: boolean }]
        expect(options1).toEqual({ scroll: false })
        const applied1 = new URL(url1, 'http://localhost')
        expect(applied1.pathname).toBe('/codesets/p1/graph')
        expect(applied1.searchParams.get('view')).toBe('cards')
        expect(applied1.searchParams.get('diffFiles')).toBe('a.ts,b.ts')
        expect(applied1.searchParams.get('foo')).toBe('bar')
        expect(applied1.searchParams.get('node')).toBe('file:pkg/api/server.ts')

        // 模拟 Next 将 replace 后的 URL 应用回来：不得引发二次回写（无死循环）。
        navState.search = applied1.search
        rerender()
        expect(router.replace).toHaveBeenCalledTimes(1)

        act(() => result.current.clearSelection())

        expect(router.replace).toHaveBeenCalledTimes(2)
        const [url2, options2] = router.replace.mock.calls[1] as [string, { scroll: boolean }]
        expect(options2).toEqual({ scroll: false })
        const applied2 = new URL(url2, 'http://localhost')
        expect(applied2.searchParams.get('node')).toBeNull()
        expect(applied2.searchParams.get('view')).toBe('cards')
        expect(applied2.searchParams.get('diffFiles')).toBe('a.ts,b.ts')
        expect(applied2.searchParams.get('foo')).toBe('bar')

        navState.search = applied2.search
        rerender()
        expect(router.replace).toHaveBeenCalledTimes(2)
    })

    it('router 异步传播窗口内 stale URL 不清除 selection、不二次 replace', () => {
        navState.search = 'view=cards'
        const router = { replace: vi.fn() }
        navState.router = router
        const { result, rerender } = renderHook(() => useCardsNavigation(modelFixture(), 'structural'))

        act(() => result.current.revealNode('file:pkg/api/server.ts'))
        expect(router.replace).toHaveBeenCalledTimes(1)
        expect(result.current.selectedNodeId).toBe('file:pkg/api/server.ts')

        // Next 尚未把 replace 后的 URL 反映到 useSearchParams：带着旧的无 node
        // query 强制重渲染，不得误判为浏览器回退而清除 selection，也不得二次 replace。
        rerender()
        expect(result.current.selectedNodeId).toBe('file:pkg/api/server.ts')
        expect(router.replace).toHaveBeenCalledTimes(1)

        // replace 后的 URL 传播回来：消费等待状态，稳定且无循环。
        const [url] = router.replace.mock.calls[0] as [string, { scroll: boolean }]
        navState.search = new URL(url, 'http://localhost').search
        rerender()
        expect(result.current.selectedNodeId).toBe('file:pkg/api/server.ts')
        expect(router.replace).toHaveBeenCalledTimes(1)
    })

    it('浏览器 search 变化以当前 URL 为准恢复：出现则恢复、消失则清除', () => {
        navState.search = 'view=cards'
        const router = { replace: vi.fn() }
        navState.router = router
        const { result, rerender } = renderHook(() => useCardsNavigation(modelFixture(), 'structural'))
        expect(result.current.selectedNodeId).toBeNull()

        navState.search = 'view=cards&node=pkg:pkg/api'
        rerender()
        expect(result.current.selectedNodeId).toBe('pkg:pkg/api')
        expect(result.current.activeLayerId).toBe('layer-runtime')
        expect(result.current.activePackageId).toBeNull()
        expect(router.replace).not.toHaveBeenCalled()

        navState.search = 'view=cards'
        rerender()
        expect(result.current.selectedNodeId).toBeNull()
        expect(router.replace).not.toHaveBeenCalled()
    })

    it('knowledge 模式的非 nodeToSelection 临时选中不编码为 node 深链', () => {
        navState.search = 'view=cards'
        const router = { replace: vi.fn() }
        navState.router = router
        const { result } = renderHook(() => useCardsNavigation(modelFixture(), 'knowledge'))

        act(() => result.current.focusProjectNode('kg:topic'))

        expect(result.current.selectedNodeId).toBe('kg:topic')
        expect(router.replace).not.toHaveBeenCalled()
    })
})

function CanvasProbe(props: Partial<Parameters<typeof CardsGraphCanvas>[0]>) {
    return <CardsGraphCanvas {...canvasProps(props)} />
}

function renderStructuralCanvas(overrides: Partial<Parameters<typeof CardsGraphCanvas>[0]> = {}) {
    return render(<CanvasProbe {...overrides} />)
}

function canvasProps(overrides: Partial<Parameters<typeof CardsGraphCanvas>[0]>): Parameters<typeof CardsGraphCanvas>[0] {
    return {
        nodes: [],
        edges: [],
        locale: getCardsLocale('zh'),
        layers: [],
        activeLayer: null,
        activePackage: null,
        sliceKey: 'overview',
        selectedNodeId: null,
        focusedNodeId: null,
        containerFocusNodeId: null,
        tourHighlightedNodeIds: [],
        viewLabel: 'Overview',
        selectedEdgeCount: 0,
        displayEdgeCount: 0,
        tourActive: false,
        onNodeClick: vi.fn(),
        onPaneClick: vi.fn(),
        onProjectOverview: vi.fn(),
        onLayerOverview: vi.fn(),
        onTourPrevious: vi.fn(),
        onTourNext: vi.fn(),
        onTourEnd: vi.fn(),
        onClearFocus: vi.fn(),
        onContainerFocusDone: vi.fn(),
        ...overrides,
    }
}

function knowledgeNodes(): CardsKnowledgePositionedNode[] {
    return [knowledgeNode('k1', 0, 0), knowledgeNode('k2', 240, 160)]
}

function knowledgeNode(id: string, x: number, y: number): CardsKnowledgePositionedNode {
    const node: CardsKnowledgeNode = {
        id,
        sourceNodeId: id,
        kind: 'topic',
        label: id,
        subtitle: '',
        detail: '',
        communityId: 'c1',
        color: '#c9b06c',
        degree: 1,
        inDegree: 1,
        outDegree: 1,
        radius: 12,
    }
    return { ...node, x, y }
}

function knowledgeEdge(id: string, source: string, target: string, type: CardsKnowledgeEdgeType): CardsKnowledgeEdge {
    return {
        id,
        source,
        target,
        type,
        relType: 'REFERENCES',
        label: 'references',
        weight: 1,
        directed: true,
        visual: { stroke: '#c9b06c', strokeWidth: 1, opacity: 0.6 },
    }
}

function modelFixture(): CardsGraphModel {
    const symbol: CardsSymbol = {
        id: 'Analyze',
        nodeId: 'sym:Analyze',
        fileId: 'pkg/api/server.ts',
        name: 'Analyze',
        kind: 'Method',
        loc: 12,
        degree: 3,
        rendered: true,
        incoming: [],
        outgoing: [],
    }
    const file: CardsFile = {
        id: 'pkg/api/server.ts',
        nodeId: 'file:pkg/api/server.ts',
        name: 'server.ts',
        packageId: 'pkg/api',
        color: '#d4a574',
        loc: 120,
        symbolCount: 1,
        renderedSymbolCount: 1,
        hiddenSymbolCount: 0,
        symbols: [symbol],
    }
    const pkg: CardsPackage = {
        id: 'pkg/api',
        nodeId: 'pkg:pkg/api',
        title: 'pkg/api',
        color: '#d4a574',
        islandCount: 1,
        fileCount: 1,
        spread: 0,
        files: [file],
    }
    const layer: CardsLayer = {
        id: 'layer-runtime',
        nodeId: 'layer:layer-runtime',
        title: 'Runtime',
        color: '#d4a574',
        packageCount: 1,
        fileCount: 1,
        symbolCount: 1,
        packages: [pkg],
    }
    const nodeToSelection = new Map<string, CardsSelection>([
        [layer.nodeId, { kind: 'layer', id: layer.id, nodeId: layer.nodeId, layer }],
        [pkg.nodeId, { kind: 'package', id: pkg.id, nodeId: pkg.nodeId, pkg }],
        [file.nodeId, { kind: 'file', id: file.id, nodeId: file.nodeId, file, pkg }],
        [symbol.nodeId, { kind: 'symbol', id: symbol.id, nodeId: symbol.nodeId, symbol, file, pkg }],
    ])
    return {
        nodes: [],
        edges: [],
        overviewNodes: [],
        overviewEdges: [],
        packageOverviewByLayer: new Map(),
        layerByPackage: new Map([[pkg.id, layer]]),
        detailByPackage: new Map(),
        layers: [layer],
        packages: [pkg],
        files: [file],
        symbols: [symbol],
        relations: [],
        nodeToSelection,
        neighborsByNode: new Map(),
        edgeIdsByNode: new Map(),
        stats: {
            packages: 1,
            files: 1,
            symbols: 1,
            renderedSymbols: 1,
            hiddenSymbols: 0,
            relations: 0,
            renderedRelations: 0,
        },
        issues: [],
        project: { name: 'Cards UIUX', description: 'fixture', languages: [], frameworks: [] },
    }
}
