import { readFileSync } from 'fs'
import { join } from 'path'

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { AbstractIntlMessages } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import MapLibreView, { MAP_Z_INDEX } from '@/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView'
import { MapNotReadyError } from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi'
import { api } from '@/lib/api'

import enMessages from '../../../messages/en.json'
import zhMessages from '../../../messages/zh.json'
import jaMessages from '../../../messages/ja.json'
import koMessages from '../../../messages/ko.json'
import ruMessages from '../../../messages/ru.json'
import zhTWMessages from '../../../messages/zh-TW.json'

// ── MapLibre 最小 mock：记录实例、捕获 easeTo/fitBounds 参数，事件手动 fire ──
const ml = vi.hoisted(() => ({ maps: [] as any[] }))
vi.mock('maplibre-gl', () => {
    const RealMap = globalThis.Map // 类名 Map 会遮蔽内建 Map，处理器表必须用原生构造
    class Map {
        handlers = new RealMap<string, Array<(...args: unknown[]) => void>>()
        easeToCalls: Array<Record<string, unknown>> = []
        fitBoundsCalls: Array<Record<string, unknown>> = []
        removed = false
        constructor(public options: Record<string, unknown>) {
            ml.maps.push(this)
        }
        on(event: string, layerOrFn: unknown, fn?: unknown) {
            const key = fn ? `${event}:${String(layerOrFn)}` : event
            const arr = this.handlers.get(key) ?? []
            arr.push((fn ?? layerOrFn) as (...args: unknown[]) => void)
            this.handlers.set(key, arr)
            return this
        }
        fire(key: string, event: unknown = {}) {
            for (const fn of this.handlers.get(key) ?? []) fn(event)
        }
        addControl() { return this }
        addSource() { return this }
        addLayer() { return this }
        getLayer() { return undefined }
        getSource() { return undefined }
        getFilter() { return null }
        setFilter() { return this }
        getPaintProperty() { return null }
        setPaintProperty() { return this }
        hasImage() { return false }
        addImage() { return this }
        resize() {}
        cameraForBounds() { return { center: [0, 0], zoom: 4 } }
        jumpTo() {}
        getZoom() { return 8 }
        easeTo(options: Record<string, unknown>) { this.easeToCalls.push(options) }
        fitBounds(_bounds: unknown, options: Record<string, unknown>) { this.fitBoundsCalls.push(options) }
        remove() { this.removed = true }
        project() { return { x: 0, y: 0 } }
        getCenter() { return { lng: 0, lat: 0 } }
        queryRenderedFeatures() { return [] }
        getCanvas() {
            return { style: {}, addEventListener() {}, removeEventListener() {} } as unknown as HTMLCanvasElement
        }
    }
    class NavigationControl {}
    return { Map, NavigationControl }
})
vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}))

// geojsonApi：保留真实错误类，仅替换取数函数。
const geo = vi.hoisted(() => ({ fetchMapGeoJSON: vi.fn() }))
vi.mock('@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi', async (importOriginal) => {
    const original = await importOriginal<typeof import('@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi')>()
    return { ...original, fetchMapGeoJSON: geo.fetchMapGeoJSON }
})

vi.mock('@/lib/api', () => ({
    ApiError: class ApiError extends Error {
        status: number
        constructor(status: number, message: string) {
            super(message)
            this.status = status
        }
    },
    fetchCsResponse: vi.fn(),
    api: {
        graph: {
            rebuildLayout: vi.fn(),
            allPaths: vi.fn(),
            mapInsight: vi.fn(),
            fileGraph: vi.fn(),
        },
        files: {
            content: vi.fn(),
        },
    },
}))

// jsdom 无 ResizeObserver：补空实现（observe 不回调；fitWhenSized 在 load 里被直接调用一次）。
if (typeof window.ResizeObserver !== 'function') {
    window.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver
}

// 可动态翻转的 matchMedia 桩：驱动 useReducedMotion 的运行期偏好变更。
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

// '@/lib/api' 被整体 mock，这里按 mock 形态取回可断言的 Mock 句柄。
const mockedApi = api as unknown as {
    graph: { rebuildLayout: Mock; allPaths: Mock; mapInsight: Mock; fileGraph: Mock }
    files: { content: Mock }
}

const SAMPLE_DATA = {
    type: 'FeatureCollection',
    bbox: [0, 0, 10, 10],
    features: [
        { type: 'Feature', geometry: { type: 'Point', coordinates: [1, 1] }, properties: { kind: 'districtLabel', label: 'pkgA', packageId: 'pkgA' } },
        { type: 'Feature', geometry: { type: 'Point', coordinates: [2, 2] }, properties: { kind: 'buildingLabel', name: 'a.ts', fileId: 'src/a.ts', packageId: 'pkgA' } },
        { type: 'Feature', geometry: { type: 'Point', coordinates: [3, 3] }, properties: { kind: 'symbol', id: 'symA', symbolId: 'symA', name: 'fnA', symbolKind: 'Function', fileId: 'src/a.ts', file: 'src/a.ts' } },
        { type: 'Feature', geometry: { type: 'Point', coordinates: [4, 4] }, properties: { kind: 'symbol', id: 'symB', symbolId: 'symB', name: 'fnB', symbolKind: 'Function', fileId: 'src/a.ts', file: 'src/a.ts' } },
    ],
}

const LOCALES = {
    en: enMessages,
    zh: zhMessages,
    ja: jaMessages,
    ko: koMessages,
    ru: ruMessages,
    'zh-TW': zhTWMessages,
} as const
type Locale = keyof typeof LOCALES

function renderMap(locale: Locale = 'en') {
    return render(
        <NextIntlClientProvider locale={locale} messages={LOCALES[locale] as unknown as AbstractIntlMessages}>
            <MapLibreView projectId="p1" />
        </NextIntlClientProvider>,
    )
}

// 推到 ready：等 fetch 落地 + 地图实例创建，fire load（fitWhenSized 同步跑完 → ready）。
async function renderReadyMap(locale: Locale = 'en') {
    const utils = renderMap(locale)
    await waitFor(() => expect(ml.maps.length).toBe(1))
    act(() => {
        ml.maps[0].fire('load')
    })
    await screen.findByTestId('map-search-input')
    return utils
}

let media: ReturnType<typeof stubMatchMedia>

beforeEach(() => {
    media = stubMatchMedia(false)
    ml.maps.length = 0
    geo.fetchMapGeoJSON.mockReset()
    geo.fetchMapGeoJSON.mockResolvedValue(SAMPLE_DATA)
    mockedApi.graph.rebuildLayout.mockReset().mockResolvedValue({} as never)
    mockedApi.graph.allPaths.mockReset().mockResolvedValue({ paths: [] } as never)
    mockedApi.graph.mapInsight.mockReset().mockResolvedValue({ answer: '', cached: true, source: 'mock' } as never)
    mockedApi.graph.fileGraph.mockReset().mockResolvedValue({ internal_count: 0, external_count: 0 } as never)
    mockedApi.files.content.mockReset().mockResolvedValue({ content: '', is_binary: false, line_count: 0 } as never)
    window.history.replaceState(null, '', '/codesets/p1/graph?view=map')
})

afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe('map i18n', () => {
    it('六种 locale 的 map key-set 完全一致且值非空', () => {
        const shape = (obj: Record<string, unknown>, prefix = ''): string[] =>
            Object.keys(obj).flatMap((key) => {
                const value = obj[key]
                return value && typeof value === 'object' ? shape(value as Record<string, unknown>, `${prefix}${key}.`) : [`${prefix}${key}`]
            }).sort()
        const reference = shape(enMessages.map as Record<string, unknown>)
        expect(reference.length).toBeGreaterThan(100)
        for (const messages of [zhMessages, jaMessages, koMessages, ruMessages, zhTWMessages]) {
            expect(shape(messages.map as Record<string, unknown>)).toEqual(reference)
        }
        for (const messages of Object.values(LOCALES)) {
            const walk = (obj: Record<string, unknown>) => {
                for (const value of Object.values(obj)) {
                    if (value && typeof value === 'object') walk(value as Record<string, unknown>)
                    else expect(String(value).trim().length).toBeGreaterThan(0)
                }
            }
            walk(messages.map as Record<string, unknown>)
        }
    })

    it('英文 locale 下 ready UI 不泄漏中文，zh 下呈现翻译文案', async () => {
        await renderReadyMap('en')
        fireEvent.click(screen.getByTestId('map-path-nav-open'))
        expect(screen.getByTestId('map-path-panel')).toBeTruthy()
        expect(document.body.textContent ?? '').not.toMatch(/[\u4e00-\u9fff]/)
        expect(screen.getByTestId('map-path-panel').textContent).toContain(enMessages.map.path.keyboardHint)
        expect(screen.getByTestId('map-search-input').getAttribute('placeholder')).toBe(enMessages.map.search.placeholder)
        cleanup()
        ml.maps.length = 0

        await renderReadyMap('zh')
        expect(screen.getByText(zhMessages.map.controls.fitAll)).toBeTruthy()
        expect(screen.getByText(zhMessages.map.controls.pathNav)).toBeTruthy()
        expect(screen.getByTestId('map-search-input').getAttribute('placeholder')).toBe(zhMessages.map.search.placeholder)
    })

    it('空态为可键盘操作的重建布局动作：成功后重取 GeoJSON，失败给可恢复反馈', async () => {
        geo.fetchMapGeoJSON.mockReset()
        geo.fetchMapGeoJSON.mockRejectedValueOnce(new MapNotReadyError('404')).mockResolvedValueOnce(SAMPLE_DATA)
        renderMap('zh')
        const rebuildButton = await screen.findByTestId('map-rebuild-layout')
        expect(screen.getByTestId('map-empty-state').textContent).toContain(zhMessages.map.empty.title)
        expect((rebuildButton as HTMLButtonElement).disabled).toBe(false)

        // 失败路径：留在空态、role=alert 反馈、按钮恢复可用
        mockedApi.graph.rebuildLayout.mockRejectedValueOnce(new Error('layout backend down'))
        fireEvent.click(rebuildButton)
        await screen.findByRole('alert')
        expect(screen.getByRole('alert').textContent).toContain('layout backend down')
        expect((screen.getByTestId('map-rebuild-layout') as HTMLButtonElement).disabled).toBe(false)

        // 成功路径：rebuildLayout → 重新 fetchMapGeoJSON → ready
        fireEvent.click(screen.getByTestId('map-rebuild-layout'))
        await waitFor(() => expect(mockedApi.graph.rebuildLayout).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(geo.fetchMapGeoJSON).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(ml.maps.length).toBe(1))
        act(() => {
            ml.maps[0].fire('load')
        })
        await screen.findByTestId('map-search-input')
    })

    it('普通请求错误有重试入口：重试后重新取数，无需整页刷新', async () => {
        geo.fetchMapGeoJSON.mockReset()
        geo.fetchMapGeoJSON.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(SAMPLE_DATA)
        renderMap('en')
        const errorState = await screen.findByTestId('map-error-state')
        expect(errorState.textContent).toContain(enMessages.map.error.title)
        expect(errorState.textContent).toContain('boom')

        fireEvent.click(screen.getByTestId('map-retry-load'))
        await waitFor(() => expect(geo.fetchMapGeoJSON).toHaveBeenCalledTimes(2))
        await waitFor(() => expect(ml.maps.length).toBe(1))
        act(() => {
            ml.maps[0].fire('load')
        })
        await screen.findByTestId('map-search-input')
    })
})

describe('map 浮层层级与中性灰阶', () => {
    it('运行期浮层使用 MAP_Z_INDEX token，tooltip/overlay 层级正确且 overlay 可交互', async () => {
        await renderReadyMap('en')
        // 状态层：触发 empty 渲染以断言 overlay 结构（单独的渲染）
        cleanup()
        ml.maps.length = 0
        geo.fetchMapGeoJSON.mockReset()
        geo.fetchMapGeoJSON.mockRejectedValueOnce(new MapNotReadyError('404'))
        renderMap('en')
        const emptyState = await screen.findByTestId('map-empty-state')
        const overlay = emptyState.closest('.pointer-events-none') as HTMLElement
        expect(overlay.style.zIndex).toBe(String(MAP_Z_INDEX.overlay))
        // 内容块恢复 pointer-events（可操作状态必须接受指针/键盘）
        expect((emptyState.parentElement as HTMLElement).className).toContain('pointer-events-auto')
        expect(screen.getByTestId('map-rebuild-layout')).toBeTruthy()
    })

    it('四个运行期文件无散落 z-* class、无 slate-* UI class，统一引用 MAP_Z_INDEX', () => {
        const base = join(process.cwd(), 'src/app/(dashboard)/codesets/[id]/graph/map/_map')
        const view = readFileSync(join(base, 'MapLibreView.tsx'), 'utf8')
        const panel = readFileSync(join(base, 'GraphInfoPanel.tsx'), 'utf8')
        const focus = readFileSync(join(base, 'FocusSubgraph.tsx'), 'utf8')
        for (const source of [view, panel, focus]) {
            expect(source).not.toMatch(/\bz-\d+\b/)
            // slate- 作为独立 class 词出现才算（translate-x-1/2 内的 "slate" 字母序列不算）
            expect(source).not.toMatch(/(^|[^a-zA-Z])slate-/)
            expect(source).toContain('MAP_Z_INDEX')
        }
    })
})

describe('map 寻路入口', () => {
    it('ready 时有可发现的寻路工具栏入口，可打开并聚焦寻路面板', async () => {
        await renderReadyMap('en')
        const openButton = screen.getByTestId('map-path-nav-open')
        expect(openButton.textContent).toContain(enMessages.map.controls.pathNav)
        fireEvent.click(openButton)
        const panel = await screen.findByTestId('map-path-panel')
        // 空面板也给起点/终点说明与键盘等价说明（不虚称 canvas 逐要素键盘导航）
        expect(panel.textContent).toContain(enMessages.map.path.setFromHint)
        expect(panel.textContent).toContain(enMessages.map.path.setToHint)
        expect(panel.textContent).toContain(enMessages.map.path.keyboardHint)
        await waitFor(() => expect(document.activeElement).toBe(panel))
    })

    it('键盘可完成两点寻路：搜索两个符号→面板可聚焦按钮设起/终点→复用 allPaths', async () => {
        await renderReadyMap('en')
        // 1) MapSearch 选中符号 fnA（标准按钮，键盘可 Tab+Enter），打开寻路面板看到候选
        fireEvent.change(screen.getByTestId('map-search-input'), { target: { value: 'fnA' } })
        fireEvent.click(screen.getByText('fnA'))
        fireEvent.click(screen.getByTestId('map-path-nav-open'))
        const candidate = await screen.findByTestId('map-path-candidate')
        expect(candidate.textContent).toContain(enMessages.map.path.candidate)
        expect(candidate.textContent).toContain('fnA')

        // 2) 候选设为起点（可聚焦按钮，复用 setPathEndpoint）
        fireEvent.click(screen.getByTestId('map-path-candidate-from'))
        expect(screen.getByTestId('map-path-panel').textContent).toContain('fnA →')
        expect(mockedApi.graph.allPaths).not.toHaveBeenCalled()

        // 3) 包/文件结果不伪装为端点候选：搜索并选中包 pkgA 后候选不变
        fireEvent.change(screen.getByTestId('map-search-input'), { target: { value: 'pkg' } })
        fireEvent.click(screen.getByRole('button', { name: /pkgA/ }))
        expect(screen.getByTestId('map-path-candidate').textContent).toContain('fnA')

        // 4) 重复流程选第二个符号 fnB 设为终点 → 两端齐全自动 runPathNav
        fireEvent.change(screen.getByTestId('map-search-input'), { target: { value: 'fnB' } })
        fireEvent.click(screen.getByText('fnB'))
        expect(screen.getByTestId('map-path-candidate').textContent).toContain('fnB')
        fireEvent.click(screen.getByTestId('map-path-candidate-to'))

        await waitFor(() =>
            expect(mockedApi.graph.allPaths).toHaveBeenCalledWith('p1', { from: 'symA', to: 'symB', maxDepth: 8, limit: 5 }),
        )
        // 无路径结果经翻译后的诚实提示（allPaths mock 返回空 paths）
        await waitFor(() => expect(screen.getByTestId('map-path-panel').textContent).toContain(enMessages.map.path.noPath))
    })

    it('右键入口（起/终点与 Explorer 跳转）的 testid 与行为保留', () => {
        const source = readFileSync(
            join(process.cwd(), 'src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx'),
            'utf8',
        )
        expect(source).toContain('data-testid="map-path-from"')
        expect(source).toContain('data-testid="map-path-to"')
        expect(source).toContain('data-testid="map-open-in-explorer"')
        expect(source).toContain("onSetPath('a')")
        expect(source).toContain("onSetPath('b')")
        expect(source).toContain('seedq=')
    })
})

describe('map reduced-motion', () => {
    it('初始 reduce：深链/搜索飞行即时完成且无延时焦点', async () => {
        stubMatchMedia(true)
        window.history.replaceState(null, '', '/codesets/p1/graph?view=map&focus=src/a.ts')
        const timeoutSpy = vi.spyOn(window, 'setTimeout')
        await renderReadyMap('en')
        // 深链 easeTo：duration 0，进场 delay 0（easeTo 在计时器回调里，等它落地）
        await waitFor(() => expect(ml.maps[0].easeToCalls.some((call: Record<string, unknown>) => call.zoom === 7)).toBe(true))
        const deepLink = ml.maps[0].easeToCalls.find((call: Record<string, unknown>) => call.zoom === 7)
        expect(deepLink?.duration).toBe(0)
        expect(timeoutSpy.mock.calls.some((call) => call[1] === 600)).toBe(false)

        // 搜索选中：duration 0、符号聚焦 delay 0
        fireEvent.change(screen.getByTestId('map-search-input'), { target: { value: 'fn' } })
        fireEvent.click(screen.getByText('fnA'))
        const searchFly = ml.maps[0].easeToCalls.at(-1)
        expect(searchFly?.duration).toBe(0)
        expect(timeoutSpy.mock.calls.some((call) => call[1] === 900)).toBe(false)
        expect(timeoutSpy.mock.calls.some((call) => call[1] === 0)).toBe(true)
    })

    it('运行期偏好翻转后同一地图实例的后续操作即时/恢复动画，不重建地图', async () => {
        await renderReadyMap('en')

        // 非 reduce：适应全图带动画
        fireEvent.click(screen.getByText(enMessages.map.controls.fitAll))
        expect(ml.maps[0].easeToCalls.at(-1)?.duration).toBe(600)

        // 翻转为 reduce：同一实例（不新建 Map、不重取数）后续飞行 duration 0
        act(() => {
            media.setMatches(true)
        })
        fireEvent.click(screen.getByText(enMessages.map.controls.fitAll))
        expect(ml.maps[0].easeToCalls.at(-1)?.duration).toBe(0)
        expect(ml.maps.length).toBe(1)
        expect(geo.fetchMapGeoJSON).toHaveBeenCalledTimes(1)

        // 恢复非 reduce：动画恢复
        act(() => {
            media.setMatches(false)
        })
        fireEvent.click(screen.getByText(enMessages.map.controls.fitAll))
        expect(ml.maps[0].easeToCalls.at(-1)?.duration).toBe(600)
        expect(ml.maps.length).toBe(1)
    })
})

describe('map 清理', () => {
    it('卸载销毁地图实例；取数中的卸载 abort 请求', async () => {
        // 1) ready 后卸载：map.remove 被调用，controller abort
        const utils = await renderReadyMap('en')
        const signal = geo.fetchMapGeoJSON.mock.calls[0][1] as AbortSignal
        utils.unmount()
        expect(ml.maps[0].removed).toBe(true)
        expect(signal.aborted).toBe(true)

        // 2) 取数 pending 时卸载：signal abort，且 resolve 后不写回（无地图实例）
        cleanup()
        ml.maps.length = 0
        let resolveFetch: (value: unknown) => void = () => {}
        geo.fetchMapGeoJSON.mockReset()
        geo.fetchMapGeoJSON.mockReturnValue(new Promise((resolve) => { resolveFetch = resolve }))
        const pending = renderMap('en')
        const pendingSignal = geo.fetchMapGeoJSON.mock.calls[0][1] as AbortSignal
        pending.unmount()
        expect(pendingSignal.aborted).toBe(true)
        await act(async () => {
            resolveFetch(SAMPLE_DATA)
        })
        expect(ml.maps.length).toBe(0)
    })
})
