import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { AbstractIntlMessages } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ExplorerView } from '@/app/(dashboard)/codesets/[id]/graph/explorer/ExplorerView'
import { entityNodeFromApi, useExplorerStore } from '@/app/(dashboard)/codesets/[id]/graph/explorer/lib/explorerStore'
import { writeExplorerURL } from '@/app/(dashboard)/codesets/[id]/graph/explorer/lib/urlState'
import { api } from '@/lib/api'

import enMessages from '../../../messages/en.json'
import zhMessages from '../../../messages/zh.json'
import jaMessages from '../../../messages/ja.json'
import koMessages from '../../../messages/ko.json'
import ruMessages from '../../../messages/ru.json'
import zhTWMessages from '../../../messages/zh-TW.json'

// G6 mock：捕获构造参数（断言 reduced-motion 的 animation flag）与 setOptions 调用
//（断言运行时偏好切换同步到既有实例），事件/渲染均为空操作。
const g6Mock = vi.hoisted(() => ({ options: [] as Array<Record<string, unknown>>, setOptionsCalls: [] as Array<Record<string, unknown>> }))
vi.mock('@antv/g6', () => ({
    Graph: class {
        destroyed = false
        constructor(options: Record<string, unknown>) {
            g6Mock.options.push(options)
        }
        on() {}
        setData() {}
        setLayout() {}
        setOptions(options: Record<string, unknown>) {
            g6Mock.setOptionsCalls.push(options)
        }
        render() {
            return Promise.resolve()
        }
        fitView() {
            return Promise.resolve()
        }
        toDataURL() {
            return Promise.resolve('data:image/png;base64,')
        }
        destroy() {
            this.destroyed = true
        }
    },
}))

// CodeMirror 在 jsdom 过重；ConsoleDrawer 的编辑器用 textarea 桩替代。
vi.mock('@uiw/react-codemirror', () => ({
    default: ({ value, onChange }: { value: string; onChange?: (value: string) => void }) => (
        <textarea data-testid="console-editor-stub" value={value} onChange={(event) => onChange?.(event.target.value)} />
    ),
}))

vi.mock('@/lib/api', () => ({
    ApiError: class ApiError extends Error {
        status: number
        constructor(status: number, message: string) {
            super(message)
            this.status = status
        }
    },
    api: {
        graph: {
            communities: vi.fn(),
            statistics: vi.fn(),
            schema: vi.fn(),
            catalogSummary: vi.fn(),
            catalogEntities: vi.fn(),
            searchEntities: vi.fn(),
            entityRelations: vi.fn(),
            communityMembers: vi.fn(),
            neighbors: vi.fn(),
            subgraph: vi.fn(),
            allPaths: vi.fn(),
            query: vi.fn(),
            qa: vi.fn(),
            analysis: {
                complexity: vi.fn(),
                callHotspots: vi.fn(),
                deadCode: vi.fn(),
                circularDeps: vi.fn(),
            },
        },
    },
}))

// jsdom 无 ResizeObserver（Radix Popper/floating-ui 需要）：补空实现。
if (typeof window.ResizeObserver !== 'function') {
    window.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver
}

// 可动态翻转的 matchMedia 桩：返回 setMatches 驱动 useReducedMotion 的订阅变更。
function stubMatchMedia(initialMatches: boolean) {
    let matches = initialMatches
    const listeners = new Set<() => void>()
    const mql = {
        media: '(prefers-reduced-motion: reduce)',
        onchange: null,
        addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
        addListener: (listener: () => void) => listeners.add(listener),
        removeListener: (listener: () => void) => listeners.delete(listener),
        dispatchEvent: () => false,
        get matches() {
            return matches
        },
    }
    vi.stubGlobal('matchMedia', () => mql)
    return {
        setMatches(next: boolean) {
            matches = next
            listeners.forEach((listener) => listener())
        },
    }
}

const mockedGraph = vi.mocked(api.graph)

function mockRailApis() {
    mockedGraph.statistics.mockResolvedValue({ total_nodes: 0, total_edges: 0, nodes_by_type: [] } as never)
    mockedGraph.schema.mockResolvedValue({ labels: [], relationship_types: [] } as never)
    mockedGraph.catalogSummary.mockResolvedValue({ counts: [] } as never)
    mockedGraph.searchEntities.mockResolvedValue({ items: [] } as never)
}

function resetStore() {
    useExplorerStore.setState({
        mode: 'explore',
        nodes: {},
        edges: {},
        selectedId: null,
        past: [],
        future: [],
        typeOff: {},
        filterMode: 'dim',
        overlayKind: 'none',
        overlayData: {},
        layoutMode: 'preset',
        propFilters: [],
        fitSignal: 0,
    })
}

function renderExplorer(locale: 'en' | 'zh' = 'en') {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(
        <NextIntlClientProvider locale={locale} messages={(locale === 'en' ? enMessages : zhMessages) as unknown as AbstractIntlMessages}>
            <QueryClientProvider client={queryClient}>
                <ExplorerView projectId="p1" />
            </QueryClientProvider>
        </NextIntlClientProvider>,
    )
}

function seedTwoNodes() {
    useExplorerStore.setState({
        nodes: {
            a: entityNodeFromApi({ id: 'a', type: 'Function', name: 'fnA' }),
            b: entityNodeFromApi({ id: 'b', type: 'Function', name: 'fnB' }),
        },
    })
}

beforeEach(() => {
    stubMatchMedia(false)
    mockRailApis()
    mockedGraph.communities.mockResolvedValue([] as never)
    resetStore()
    window.history.replaceState(null, '', '/codesets/p1/graph?view=graph')
})

afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    vi.unstubAllGlobals()
})

describe('Explorer 工具条重组', () => {
    it('语义工具栏：role/方向/aria-label 齐全，高频功能直接可见', () => {
        renderExplorer()
        const toolbar = screen.getByRole('toolbar')
        expect(toolbar.getAttribute('aria-orientation')).toBe('horizontal')
        expect(toolbar.getAttribute('aria-label')).toBe(enMessages.graph.toolbarAriaLabel)

        // 高频：overview / fit / undo / redo / completeEdges / filter 直接可见且带翻译 aria-label
        const highFreq: Array<[string, string]> = [
            ['explorer-overview-btn', enMessages.graph.toolbarOverview],
            ['explorer-fit-btn', enMessages.graph.toolbarFit],
            ['explorer-undo-btn', enMessages.graph.toolbarUndo],
            ['explorer-redo-btn', enMessages.graph.toolbarRedo],
            ['explorer-complete-edges-btn', enMessages.graph.toolbarCompleteEdges],
            ['explorer-filter-btn', enMessages.graph.toolbarFilter],
        ]
        for (const [testId, label] of highFreq) {
            const button = screen.getByTestId(testId)
            expect(button.getAttribute('aria-label')).toBe(label)
        }
        // 溢出触发器
        expect(screen.getByTestId('explorer-more-btn').getAttribute('aria-label')).toBe(enMessages.graph.toolbarMore)
        // 低频不再占位为常驻按钮（只在菜单内出现）
        expect(screen.queryByTestId('explorer-layout-btn')).toBeNull()
    })

    it('溢出菜单列出全部低频功能且可打开对应面板', async () => {
        renderExplorer()
        fireEvent.pointerDown(screen.getByTestId('explorer-more-btn'), { button: 0, ctrlKey: false })

        const entries: Array<[string, string]> = [
            ['explorer-layout-btn', enMessages.graph.toolbarLayout],
            ['explorer-overlay-btn', enMessages.graph.toolbarOverlay],
            ['explorer-path-btn', enMessages.graph.toolbarPath],
            ['explorer-anomaly-btn', enMessages.graph.toolbarAnomaly],
            ['explorer-snapshot-btn', enMessages.graph.toolbarSnapshot],
            ['explorer-export-btn', enMessages.graph.toolbarExport],
            ['explorer-console-btn', enMessages.graph.toolbarConsole],
            ['explorer-clear-btn', enMessages.graph.toolbarClear],
        ]
        for (const [testId, label] of entries) {
            const item = await screen.findByTestId(testId)
            expect(item.textContent).toContain(label)
        }

        // 布局面板：六个翻译后的布局选项
        fireEvent.click(screen.getByTestId('explorer-layout-btn'))
        const panel = await screen.findByTestId('explorer-layout-panel')
        expect(panel.textContent).toContain(enMessages.graph.layoutPreset)
        expect(panel.textContent).toContain(enMessages.graph.layoutGrid)
    })

    it('自定义面板 Escape 关闭且焦点回到触发按钮', async () => {
        renderExplorer()
        // 可见触发器：filter
        const filterButton = screen.getByTestId('explorer-filter-btn')
        fireEvent.click(filterButton)
        expect(screen.getByTestId('explorer-filter-panel')).toBeTruthy()
        fireEvent.keyDown(document, { key: 'Escape' })
        expect(screen.queryByTestId('explorer-filter-panel')).toBeNull()
        expect(document.activeElement).toBe(filterButton)

        // 溢出触发器：layout（焦点回到 ⋯ 按钮）
        fireEvent.pointerDown(screen.getByTestId('explorer-more-btn'), { button: 0, ctrlKey: false })
        fireEvent.click(await screen.findByTestId('explorer-layout-btn'))
        expect(screen.getByTestId('explorer-layout-panel')).toBeTruthy()
        fireEvent.keyDown(document, { key: 'Escape' })
        expect(screen.queryByTestId('explorer-layout-panel')).toBeNull()
        expect(document.activeElement).toBe(screen.getByTestId('explorer-more-btn'))
    })
})

describe('Explorer 冷启动空态与错误态', () => {
    it('社区为空时给出左轨引导卡，可一键聚焦搜索框', async () => {
        renderExplorer()
        const empty = await screen.findByTestId('explorer-empty-state')
        expect(empty.textContent).toContain(enMessages.graph.emptyCanvasTitle)
        expect(empty.textContent).toContain(enMessages.graph.emptyCanvasBody)
        // 引导卡取代空画布
        expect(screen.queryByTestId('explorer-canvas')).toBeNull()

        fireEvent.click(screen.getByTestId('explorer-empty-action'))
        expect(document.activeElement).toBe(screen.getByTestId('explorer-search-input'))
    })

    it('社区请求失败时给出错误卡与重试，重试触发 refetch', async () => {
        mockedGraph.communities.mockRejectedValue(new Error('boom') as never)
        renderExplorer()
        const error = await screen.findByTestId('explorer-overview-error')
        expect(error.textContent).toContain(enMessages.graph.overviewErrorTitle)

        const callsBefore = mockedGraph.communities.mock.calls.length
        fireEvent.click(screen.getByTestId('explorer-overview-retry'))
        expect(mockedGraph.communities.mock.calls.length).toBeGreaterThan(callsBefore)
    })

    it('加载态保留 role=status 语义', () => {
        mockedGraph.communities.mockReturnValue(new Promise(() => {}) as never)
        renderExplorer()
        const status = screen.getAllByRole('status')[0]
        expect(status.getAttribute('aria-label')).toBe(enMessages.graph.loadingOverview)
    })
})

describe('Explorer notice 语义', () => {
    it('警告：节点不足两个时补边提示为 warning + role=status', async () => {
        renderExplorer()
        fireEvent.click(screen.getByTestId('explorer-complete-edges-btn'))
        const notice = await screen.findByTestId('explorer-notice')
        expect(notice.getAttribute('data-notice-kind')).toBe('warning')
        expect(notice.getAttribute('role')).toBe('status')
        expect(notice.textContent).toBe(enMessages.graph.noticeNeedTwoNodes)
    })

    it('成功：补边命中为 success 视觉而非警告色', async () => {
        seedTwoNodes()
        mockedGraph.subgraph.mockResolvedValue({ nodes: [], edges: [{ source: 'a', target: 'b', type: 'CALLS' }] } as never)
        renderExplorer()
        fireEvent.click(screen.getByTestId('explorer-complete-edges-btn'))
        const notice = await screen.findByTestId('explorer-notice')
        expect(notice.getAttribute('data-notice-kind')).toBe('success')
        expect(notice.textContent).toBe(enMessages.graph.noticeCompletedEdges.replace('{count}', '1'))
        expect(notice.className).toContain('emerald')
    })

    it('错误：补边失败为 error + role=alert', async () => {
        seedTwoNodes()
        mockedGraph.subgraph.mockRejectedValue(new Error('net down') as never)
        renderExplorer()
        fireEvent.click(screen.getByTestId('explorer-complete-edges-btn'))
        const notice = await screen.findByTestId('explorer-notice')
        expect(notice.getAttribute('data-notice-kind')).toBe('error')
        expect(notice.getAttribute('role')).toBe('alert')
    })
})

describe('Explorer i18n', () => {
    it('en 渲染下画布区无中文硬编码', async () => {
        renderExplorer('en')
        await screen.findByTestId('explorer-empty-state')
        expect(document.body.textContent || '').not.toMatch(/[一-龥]/)
    })

    it('zh 渲染下工具栏与空态走 messages', async () => {
        renderExplorer('zh')
        await screen.findByTestId('explorer-empty-state')
        expect(screen.getByRole('toolbar').getAttribute('aria-label')).toBe(zhMessages.graph.toolbarAriaLabel)
        expect(screen.getByTestId('explorer-empty-state').textContent).toContain(zhMessages.graph.emptyCanvasTitle)
        expect(screen.getByTestId('explorer-more-btn').getAttribute('aria-label')).toBe(zhMessages.graph.toolbarMore)
    })

    it('六语 graph key-set 完全一致且非空', () => {
        const locales = { en: enMessages, zh: zhMessages, ja: jaMessages, ko: koMessages, ru: ruMessages, 'zh-TW': zhTWMessages }
        const base = Object.keys(enMessages.graph).sort()
        for (const [locale, messages] of Object.entries(locales)) {
            expect(Object.keys(messages.graph).sort(), locale).toEqual(base)
            for (const value of Object.values(messages.graph)) {
                expect(String(value).trim().length, locale).toBeGreaterThan(0)
            }
        }
    })

    it('Console 与 Path finder 文案走 messages', async () => {
        renderExplorer()
        fireEvent.pointerDown(screen.getByTestId('explorer-more-btn'), { button: 0, ctrlKey: false })
        fireEvent.click(await screen.findByTestId('explorer-console-btn'))
        const drawer = await screen.findByTestId('console-drawer')
        expect(drawer.textContent).toContain(enMessages.graph.consoleRun)
        expect(drawer.textContent).toContain(enMessages.graph.consoleBadge)
        expect(drawer.textContent).toContain(enMessages.graph.consoleTemplateOption)

        fireEvent.pointerDown(screen.getByTestId('explorer-more-btn'), { button: 0, ctrlKey: false })
        fireEvent.click(await screen.findByTestId('explorer-path-btn'))
        const dialog = await screen.findByTestId('pathfinder-dialog')
        expect(dialog.textContent).toContain(enMessages.graph.pathTitle)
        expect(dialog.textContent).toContain(enMessages.graph.pathSlotEmpty)
    })
})

describe('Explorer reduced-motion', () => {
    it('prefers-reduced-motion 时 G6 animation 关闭且画布声明状态', async () => {
        stubMatchMedia(true)
        seedTwoNodes()
        renderExplorer()
        const canvas = await screen.findByTestId('explorer-canvas')
        expect(canvas.getAttribute('data-reduced-motion')).toBe('true')
        const lastOptions = g6Mock.options[g6Mock.options.length - 1]
        expect(lastOptions.animation).toBe(false)
    })

    it('默认偏好下 G6 animation 保持开启', async () => {
        seedTwoNodes()
        renderExplorer()
        const canvas = await screen.findByTestId('explorer-canvas')
        expect(canvas.getAttribute('data-reduced-motion')).toBe('false')
        const lastOptions = g6Mock.options[g6Mock.options.length - 1]
        expect(lastOptions.animation).toBe(true)
    })

    it('运行时切换偏好：不重建 Graph，setOptions 把最新 animation 同步到既有实例', async () => {
        const media = stubMatchMedia(false)
        seedTwoNodes()
        renderExplorer()
        const canvas = await screen.findByTestId('explorer-canvas')
        const constructedCount = g6Mock.options.length
        expect(canvas.getAttribute('data-reduced-motion')).toBe('false')

        // 切换到 reduce：同一实例收到 setOptions({ animation: false })，未重建
        act(() => media.setMatches(true))
        await waitFor(() => expect(g6Mock.setOptionsCalls).toContainEqual({ animation: false }))
        expect(g6Mock.options.length).toBe(constructedCount)
        expect(screen.getByTestId('explorer-canvas').getAttribute('data-reduced-motion')).toBe('true')

        // 切回默认：同一实例再收到 setOptions({ animation: true })
        act(() => media.setMatches(false))
        await waitFor(() => expect(g6Mock.setOptionsCalls).toContainEqual({ animation: true }))
        expect(g6Mock.options.length).toBe(constructedCount)
        expect(screen.getByTestId('explorer-canvas').getAttribute('data-reduced-motion')).toBe('false')
    })
})

describe('Explorer 键盘等价与深链', () => {
    it('画布旁声明键盘等价路径（左轨实体列表），不宣称画布可逐点导航', () => {
        renderExplorer()
        const hint = screen.getByTestId('explorer-keyboard-hint')
        expect(hint.textContent).toBe(enMessages.graph.canvasKeyboardHint)
        expect(screen.getByLabelText(enMessages.graph.canvasAriaLabel)).toBeTruthy()
        // 左轨条目为原生 button（Enter/Space 上图）、搜索为原生 input
        expect(screen.getByTestId('explorer-search-input').tagName).toBe('INPUT')
    })

    it('writeExplorerURL 协议不变：seed/depth/overlay 写入、replaceState、保留其它参数', () => {
        window.history.replaceState(null, '', '/codesets/p1/graph?view=graph&foo=1')
        writeExplorerURL({ seed: '4:x:1', depth: 2, overlay: 'complexity' })
        let params = new URLSearchParams(window.location.search)
        expect(params.get('seed')).toBe('4:x:1')
        expect(params.get('depth')).toBe('2')
        expect(params.get('overlay')).toBe('complexity')
        expect(params.get('view')).toBe('graph')
        expect(params.get('foo')).toBe('1')

        writeExplorerURL({})
        params = new URLSearchParams(window.location.search)
        expect(params.get('seed')).toBeNull()
        expect(params.get('depth')).toBeNull()
        expect(params.get('overlay')).toBeNull()
        expect(params.get('foo')).toBe('1')
    })
})
