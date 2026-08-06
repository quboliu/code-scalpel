'use client'

// MapLibre 真地图渲染（ADR 0023 修订三 / M2）。只读后端 GeoJSON（固化布局投影 lng/lat），
// 用开源地图引擎 MapLibre GL JS 渲染——缩放/平移/标签碰撞/LOD 全部引擎免费提供，不自研。
// 取代旧 deck.gl + protobuf 瓦片渲染路径。亮色基调（硬性 UI 原则）。

import { useEffect, useRef, useState } from 'react'
import { Map as MapLibreMap, NavigationControl, type ExpressionSpecification, type GeoJSONSource } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useTranslations } from 'next-intl'

import { api } from '@/lib/api'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { fetchMapGeoJSON, MapGeoJSONRequestError, MapNotReadyError, type MapGeoJSON } from './lib/geojsonApi'
import {
    baseStyle,
    buildLayers,
    FOCUS_SOURCE,
    KIND_LEGEND,
    REL_EDGE_COLORS,
    SOURCE_ID,
    SYMBOL_CORE_LAYER_ID,
    SYMBOL_LABEL_LAYER_ID,
    symbolRevealFilter,
} from './lib/style'
import { FocusSubgraph, type FocusGraph, type FocusNeighbor } from './FocusSubgraph'
import {
    GraphInfoPanel,
    relationExplanation,
    type GraphInfoEntity,
    type GraphInfoFile,
    type GraphInfoPackage,
    type GraphInfoRelation,
    type GraphInfoSymbol,
} from './GraphInfoPanel'

// MAP_Z_INDEX：Map 全部 UI 浮层的单一层级 token（可审计、不散落 z-*）。相对次序即叠放次序：
// 图例/面包屑 < 搜索/控制簇/寻路面板/焦点子图 < 信息面板 < 状态层 < tooltip < 右键菜单(含幕布)。
export const MAP_Z_INDEX = {
    legend: 10,
    breadcrumb: 10,
    search: 20,
    controls: 20,
    pathPanel: 20,
    focusSubgraph: 20,
    infoPanel: 30,
    overlay: 35,
    tooltip: 40,
    contextMenuScrim: 45,
    contextMenu: 50,
} as const

// MapTranslator：传给非组件函数（wireInteractions 等）的最小翻译签名。
export type MapTranslator = (key: string, values?: Record<string, string | number>) => string

type Status = 'loading' | 'ready' | 'empty' | 'error'

// 选中包信息（点色块弹分散度/内聚面板用）。islandId = 点中的那座岛（差异化高亮用）。
type SelectedPkg = { id: string; islandId: string; label: string; islands: number; spread: number; files: number }

// Crumb：视口中心所在的 包/文件/类 面包屑（深缩进类楼时类名会出屏，靠它常驻指示"我在哪"）。
type Crumb = { pkg?: string; file?: string; cls?: string }

interface Props {
    projectId: string
}

export default function MapLibreView({ projectId }: Props) {
    const t = useTranslations('map')
    const containerRef = useRef<HTMLDivElement | null>(null)
    const mapRef = useRef<MapLibreMap | null>(null)
    const focusApiRef = useRef<{ focusById: (id: string) => void; selectSymbol: (id: string) => void; clear: () => void; clearAll: () => void } | null>(null)
    const [status, setStatus] = useState<Status>('loading')
    const [errMsg, setErrMsg] = useState('')
    // reloadToken：重建布局成功/错误重试后让取数 effect 重跑（旧 controller abort、旧地图销毁，契约不变）。
    const [reloadToken, setReloadToken] = useState(0)
    // 重建布局反馈：running（按钮 disabled+转圈）/ error（可恢复失败文案）/ done（成功后进入重取）。
    const [rebuild, setRebuild] = useState<{ running: boolean; error?: string; done?: boolean }>({ running: false })
    // reduced-motion：ref 始终持当前值，地图存活期间偏好翻转后，后续飞行/延时立即生效（不重建地图）。
    const reducedMotion = useReducedMotion()
    const reducedMotionRef = useRef(reducedMotion)
    useEffect(() => {
        reducedMotionRef.current = reducedMotion
    }, [reducedMotion])
    const cameraDuration = (ms: number) => (reducedMotionRef.current ? 0 : ms)
    const cameraDelay = (ms: number) => (reducedMotionRef.current ? 0 : ms)
    // tRef：mount effect 闭包内取当前翻译（tooltip/搜索索引/canvas 提示/错误包装），避免 locale 变化重建地图。
    const tRef = useRef<MapTranslator>(t)
    useEffect(() => {
        tRef.current = t
    }, [t])
    const [focus, setFocus] = useState<FocusGraph | null>(null)
    const [infoEntity, setInfoEntity] = useState<GraphInfoEntity | null>(null)
    // 统一选中态：null / symbol / package / file 三者互斥，驱动单一清除入口。
    const [selKind, setSelKind] = useState<'symbol' | 'package' | 'file' | null>(null)
    const [crumb, setCrumb] = useState<Crumb | null>(null) // 面包屑：视口中心所在 包/文件/类
    const [menu, setMenu] = useState<MenuVM | null>(null) // 右键符号上下文菜单（自选显示哪类关系边）
    const clearAllRef = useRef<(() => void) | null>(null)
    const fitAllRef = useRef<(() => void) | null>(null)
    // hover tooltip：悬停即读，不必点开大面板（可读性重做，task 202607042257-map-redesign）。
    const [tooltip, setTooltip] = useState<{ x: number; y: number; title: string; sub: string } | null>(null)
    // 地图内搜索索引：从 GeoJSON 本地建（包/文件/符号 → 中心点），选中即飞行定位。
    const searchIndexRef = useRef<MapSearchItem[]>([])
    // 连线增强：关系类型计数（动态图例）/ 类型开关 / 流量阈值 / 热力模式 / 两点导航。
    const [relCounts, setRelCounts] = useState<Array<{ rel: string; count: number }>>([])
    const [disabledRels, setDisabledRels] = useState<Set<string>>(new Set())
    const [flowMin, setFlowMin] = useState(1)
    const [heatMode, setHeatMode] = useState(false)
    const [pathNav, setPathNav] = useState<{ a?: { id: string; name: string }; b?: { id: string; name: string }; hops?: Array<{ name: string; center: [number, number] | null }>; running?: boolean; error?: string } | null>(null)
    // 键盘寻路候选：MapSearch 选中的**符号**结果（仅 symbolId 稳定的结果可入候选；包/文件不算）。
    // 寻路面板对其提供可聚焦的 设起点/设终点 按钮，复用 setPathEndpoint → runPathNav。
    const [searchSymbol, setSearchSymbol] = useState<{ id: string; name: string } | null>(null)
    const symCenterByName = useRef<Map<string, [number, number]>>(new Map())
    const symNameById = useRef<Map<string, string>>(new Map())
    const baseFiltersRef = useRef<Map<string, unknown>>(new Map())
    const symCountByFile = useRef<Map<string, number>>(new Map())
    const basePaintRef = useRef<Map<string, unknown>>(new Map())
    // 寻路面板 DOM 句柄：工具栏打开后把焦点移进面板（键盘可达）。
    const pathPanelRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        if (!containerRef.current) return
        const controller = new AbortController()
        let disposed = false
        let resizeObserver: ResizeObserver | null = null

        ;(async () => {
            try {
                const data = await fetchMapGeoJSON(projectId, controller.signal)
                if (disposed || controller.signal.aborted) return
                if (!data.features || data.features.length === 0) {
                    setStatus('empty')
                    return
                }
                const map = new MapLibreMap({
                    container: containerRef.current!,
                    style: baseStyle(),
                    center: [0, 0],
                    zoom: 1,
                    minZoom: 0,
                    maxZoom: 22,
                    attributionControl: false,
                    dragRotate: false,
                    pitchWithRotate: false,
                })
                mapRef.current = map
                // 验证用句柄（frontend-verify 精准导航到指定区/楼用；纯只读引用，不改行为）。
                if (typeof window !== 'undefined') {
                    ;(window as unknown as { __csmap?: MapLibreMap }).__csmap = map
                }
                map.addControl(new NavigationControl({ showCompass: false, visualizePitch: false }), 'bottom-left')
                map.on('load', () => {
                    if (disposed || controller.signal.aborted) return
                    map.addSource(SOURCE_ID, { type: 'geojson', data: data as unknown as GeoJSON.FeatureCollection })
                    // 聚焦关系网专用空 source（点符号时 setData 注入 glyph→glyph 直线，清除时置空）。须在 buildLayers 前加。
                    map.addSource(FOCUS_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } as GeoJSON.FeatureCollection })
                    registerKindIcons(map) // 每类元素的量身 logo（room-label 的 icon-image 用），须在 buildLayers 前注册
                    const api = wireInteractions(map, setFocus, buildGraphIndex(data, (key, values) => tRef.current(key, values)), setSelKind, setMenu, setInfoEntity, (key, values) => tRef.current(key, values))
                    focusApiRef.current = api
                    clearAllRef.current = api.clearAll
                    map.on('moveend', () => updateCrumb(map, setCrumb)) // 面包屑：视口中心所在 包/文件/类

                    // hover tooltip：三层皆挂 mousemove（symbol 优先级最高，靠图层顺序天然实现）。
                    // 仅悬停触发，不承诺键盘等价（键盘等价说明放在搜索框/寻路面板）。
                    const tt = tRef.current
                    const tooltipFor = (kind: 'symbol' | 'building' | 'district') => (e: { point: { x: number; y: number }; features?: Array<{ properties?: Record<string, unknown> }> }) => {
                        const props = e.features?.[0]?.properties
                        if (!props) return
                        if (kind === 'symbol') {
                            setTooltip({ x: e.point.x, y: e.point.y, title: String(props.name ?? ''), sub: String(props.kindLabel ?? props.symbolKind ?? props.kind ?? '') })
                        } else if (kind === 'building') {
                            const count = symCountByFile.current.get(String(props.fileId ?? '')) ?? 0
                            setTooltip({ x: e.point.x, y: e.point.y, title: String(props.name ?? ''), sub: `${props.packageId ?? ''} · ${count > 0 ? tt('tooltip.symbolsCount', { count }) : tt('tooltip.importOnly')}` })
                        } else {
                            setTooltip({ x: e.point.x, y: e.point.y, title: String(props.label ?? ''), sub: tt('tooltip.filesCount', { count: String(props.fileCount ?? '?') }) })
                        }
                    }
                    map.on('mousemove', 'symbol-core', tooltipFor('symbol'))
                    map.on('mousemove', 'building-fill', tooltipFor('building'))
                    map.on('mousemove', 'district-fill', tooltipFor('district'))
                    for (const layerId of ['symbol-core', 'building-fill', 'district-fill']) {
                        map.on('mouseleave', layerId, () => setTooltip(null))
                    }

                    // 本地搜索索引：districtLabel/buildingLabel/symbol 三类要素的名称与锚点。
                    const index: MapSearchItem[] = []
                    for (const feature of data.features) {
                        const props = (feature.properties ?? {}) as Record<string, unknown>
                        const kind = String(props.kind ?? '')
                        const geometry = feature.geometry as { type?: string; coordinates?: unknown }
                        if (geometry?.type !== 'Point' || !Array.isArray(geometry.coordinates)) continue
                        const center = geometry.coordinates as [number, number]
                        if (kind === 'districtLabel') {
                            index.push({ kind: tt('search.kindPackage'), label: String(props.label ?? ''), sub: String(props.packageId ?? ''), center, zoom: 3 })
                        } else if (kind === 'buildingLabel') {
                            index.push({ kind: tt('search.kindFile'), label: String(props.name ?? ''), sub: String(props.fileId ?? ''), center, zoom: 6 })
                        } else if (kind === 'symbol') {
                            index.push({ kind: tt('search.kindSymbol'), label: String(props.name ?? ''), sub: String(props.file ?? props.fileId ?? ''), center, zoom: 9, symbolId: typeof props.id === 'string' ? props.id : undefined })
                        }
                    }
                    searchIndexRef.current = index
                    for (const feature of data.features) {
                        const props = (feature.properties ?? {}) as Record<string, unknown>
                        if (String(props.kind ?? '') !== 'symbol') continue
                        const geometry = feature.geometry as { type?: string; coordinates?: unknown }
                        if (geometry?.type !== 'Point' || !Array.isArray(geometry.coordinates)) continue
                        const center = geometry.coordinates as [number, number]
                        const symbolName = String(props.name ?? '')
                        const symbolId = String(props.symbolId ?? '')
                        if (symbolName && !symCenterByName.current.has(symbolName)) symCenterByName.current.set(symbolName, center)
                        if (symbolId) symNameById.current.set(symbolId, symbolName)
                        const fileId = String(props.fileId ?? '')
                        if (fileId) symCountByFile.current.set(fileId, (symCountByFile.current.get(fileId) ?? 0) + 1)
                    }
                    // 空楼（纯导入文件）：深景给一条灰字提示，免得用户以为丢数据。
                    const emptyHints = [] as unknown[]
                    for (const feature of data.features) {
                        const props = (feature.properties ?? {}) as Record<string, unknown>
                        if (String(props.kind ?? '') !== 'buildingLabel') continue
                        const fileId = String(props.fileId ?? '')
                        if (fileId && !symCountByFile.current.get(fileId)) {
                            emptyHints.push({ type: 'Feature', geometry: feature.geometry, properties: { name: String(props.name ?? '') } })
                        }
                    }
                    if (emptyHints.length > 0 && !map.getSource('empty-buildings')) {
                        map.addSource('empty-buildings', { type: 'geojson', data: { type: 'FeatureCollection', features: emptyHints } as GeoJSON.FeatureCollection })
                    }
                    // 动态图例：走廊按 domRel、明细边按 semanticClass 计数。
                    const relCounter = new Map<string, number>()
                    for (const feature of data.features) {
                        const props = (feature.properties ?? {}) as Record<string, unknown>
                        const kind = String(props.kind ?? '')
                        const rel = kind === 'bundle' ? String(props.domRel ?? '') : kind === 'edge' ? String(props.semanticClass ?? '') : ''
                        if (rel) relCounter.set(rel, (relCounter.get(rel) ?? 0) + (Number(props.flow ?? props.weight ?? 1) || 1))
                    }
                    setRelCounts(Array.from(relCounter.entries()).map(([rel, count]) => ({ rel, count })).sort((a, b) => b.count - a.count))

                    // 走廊/明细边 hover tooltip（连线信息即读）。
                    const DIR_LABEL: Record<string, string> = { '1': tt('tooltip.dirForward'), '-1': tt('tooltip.dirBackward'), '0': tt('tooltip.dirBoth') }
                    map.on('mousemove', 'road-bundle-intra', (e) => {
                        const props = e.features?.[0]?.properties as Record<string, unknown> | undefined
                        if (!props) return
                        setTooltip({ x: e.point.x, y: e.point.y, title: `${props.domRel ?? ''} ×${props.flow ?? '?'}`, sub: `${tt('tooltip.bundleIntra')} · ${DIR_LABEL[String(props.dir ?? '0')] ?? ''}` })
                    })
                    map.on('mousemove', 'road-bundle-cross', (e) => {
                        const props = e.features?.[0]?.properties as Record<string, unknown> | undefined
                        if (!props) return
                        setTooltip({ x: e.point.x, y: e.point.y, title: `${props.domRel ?? ''} ×${props.flow ?? '?'}`, sub: `${tt('tooltip.bundleCross')} · ${DIR_LABEL[String(props.dir ?? '0')] ?? ''}` })
                    })
                    for (const edgeLayer of ['road-highway', 'road-street', 'road-local']) {
                        map.on('mousemove', edgeLayer, (e) => {
                            const props = e.features?.[0]?.properties as Record<string, unknown> | undefined
                            if (!props || String(props.kind ?? '') !== 'edge') return
                            const src = symNameById.current.get(String(props.source ?? '')) || String(props.source ?? '')
                            const dst = symNameById.current.get(String(props.target ?? '')) || String(props.target ?? '')
                            setTooltip({ x: e.point.x, y: e.point.y, title: `${src} → ${dst}`, sub: `${props.semanticClass ?? ''} ×${props.weight ?? 1}${props.crossCommunity ? ` · ${tt('tooltip.crossCommunity')}` : ''}` })
                        })
                        map.on('mouseleave', edgeLayer, () => setTooltip(null))
                    }
                    for (const bundleLayer of ['road-bundle-intra', 'road-bundle-cross']) {
                        map.on('mouseleave', bundleLayer, () => setTooltip(null))
                    }

                    // 探索器 → 地图深链接：?focus=<filePath> 飞到对应文件。
                    // reduced-motion：无进场延时、镜头即时到位（cameraDelay/cameraDuration 读当前偏好）。
                    const focusParam = new URLSearchParams(window.location.search).get('focus')
                    if (focusParam) {
                        const hit = index.find((item) => item.sub === focusParam) || index.find((item) => item.label === focusParam)
                        if (hit) {
                            window.setTimeout(() => map.easeTo({ center: hit.center, zoom: hit.zoom + 1, duration: cameraDuration(900) }), cameraDelay(600))
                        }
                    }

                    // MapLibre 常坑：容器在 init 时高度可能为 0（flex 布局未结算），
                    // 地图会建成 0 高（canvas 退化默认 300）且不自动 resize，cameraForBounds
                    // 也按 0 尺寸算错 → 全空白。用 ResizeObserver 等容器拿到真实尺寸后
                    // resize()，并在那时才拟合相机 + 按真实 worldZoom 加图层（仅一次）。
                    let fitted = false
                    const fitWhenSized = () => {
                        if (disposed) return
                        map.resize()
                        if (fitted) return
                        const bbox = resolveBbox(data)
                        if (!bbox) {
                            for (const layer of buildLayers(4)) map.addLayer(layer)
                            fitted = true
                            setStatus('ready')
                            return
                        }
                        const cam = map.cameraForBounds(bbox, { padding: 16 })
                        if (!cam) return // 容器仍 0 高，等下次 observe
                        // 默认视图整体放大一圈（等比例：色块 + 间距一起放大，就是更近的 zoom）。
                        // LOD 仍按"全图拟合 zoom"(fitZoom)算，保证色块在默认视图就显（默认 zoom 比它更近）。
                        const fitZoom = cam.zoom ?? 4
                        const DEFAULT_ZOOM_BOOST = 1.0 // ≈2× 线性；默认视图等比放大（用户：全局放大一下）。调大/小 = 默认更近/更远
                        map.jumpTo({ ...cam, zoom: fitZoom + DEFAULT_ZOOM_BOOST })
                        // "适应全图"按钮：平滑回到默认全景（与初始视图同口径）。镜头复位与"清除高亮"解耦。
                        // reduced-motion：duration 取当前偏好（ref），偏好翻转后同一地图实例即时生效。
                        fitAllRef.current = () => {
                            const c = map.cameraForBounds(bbox, { padding: 16 })
                            if (c) map.easeTo({ ...c, zoom: (c.zoom ?? 4) + DEFAULT_ZOOM_BOOST, duration: cameraDuration(600) })
                        }
                        for (const layer of buildLayers(Math.round(fitZoom))) {
                            map.addLayer(layer)
                        }
                        for (const layerId of ['road-bundle-intra', 'road-bundle-cross', 'road-bundle-intra-arrow', 'road-bundle-cross-arrow']) {
                            if (map.getLayer(layerId)) baseFiltersRef.current.set(layerId, map.getFilter(layerId))
                        }
                        for (const layerId of ['road-bundle-intra', 'road-bundle-cross']) {
                            if (map.getLayer(layerId)) basePaintRef.current.set(layerId, map.getPaintProperty(layerId, 'line-color'))
                        }
                        if (map.getSource('empty-buildings') && !map.getLayer('empty-building-hint')) {
                            map.addLayer({
                                id: 'empty-building-hint',
                                type: 'symbol',
                                source: 'empty-buildings',
                                minzoom: Math.round(fitZoom) + 3,
                                layout: { 'text-field': tt('canvas.importOnlyHint'), 'text-size': 11, 'text-offset': [0, 1.6], 'text-allow-overlap': false },
                                paint: { 'text-color': '#94a3b8', 'text-halo-color': '#ffffff', 'text-halo-width': 1.2 },
                            })
                        }
                        fitted = true
                        setStatus('ready')
                    }
                    resizeObserver = new ResizeObserver(fitWhenSized)
                    resizeObserver.observe(containerRef.current!)
                    fitWhenSized()
                })
                map.on('error', (e) => {
                    // 字体/资源加载失败不致命（标签可能缺字），仅记录。
                    console.warn('[maplibre] error', e?.error?.message ?? e)
                })
            } catch (e) {
                if (disposed || controller.signal.aborted) return
                if (e instanceof MapNotReadyError) {
                    setStatus('empty')
                } else {
                    // 本地化 wrapper + 后端 detail 原样；非请求错误回退原始 message。
                    setErrMsg(
                        e instanceof MapGeoJSONRequestError
                            ? `${tRef.current('errorRequestFailed', { status: e.status })}${e.detail ? ` ${e.detail}` : ''}`
                            : e instanceof Error
                              ? e.message
                              : String(e),
                    )
                    setStatus('error')
                }
            }
        })()

        return () => {
            disposed = true
            controller.abort()
            resizeObserver?.disconnect()
            resizeObserver = null
            mapRef.current?.remove()
            mapRef.current = null
        }
    }, [projectId, reloadToken])

    // 空态「重建布局」：成功后置 loading 并重取 GeoJSON；失败留在空态给可恢复错误。
    const onRebuildLayout = () => {
        if (rebuild.running) return
        setRebuild({ running: true })
        api.graph
            .rebuildLayout(projectId)
            .then(() => {
                setRebuild({ running: false, done: true })
                setErrMsg('')
                setStatus('loading')
                setReloadToken((value) => value + 1)
            })
            .catch((error: unknown) => {
                setRebuild({ running: false, error: error instanceof Error ? error.message : String(error) })
            })
    }

    // 错误态重试：重新走完整取数流程（旧 controller abort），无需整页刷新。
    const onRetryLoad = () => {
        setErrMsg('')
        setRebuild({ running: false })
        setStatus('loading')
        setReloadToken((value) => value + 1)
    }

    // 连线过滤（类型开关 + 流量阈值）应用到走廊与箭头图层。
    useEffect(() => {
        const map = mapRef.current
        if (!map || status !== 'ready') return
        for (const [layerId, base] of baseFiltersRef.current.entries()) {
            if (!map.getLayer(layerId)) continue
            const conds: unknown[] = ['all']
            if (base) conds.push(base)
            if (flowMin > 1) conds.push(['>=', ['coalesce', ['get', 'flow'], 1], flowMin])
            if (disabledRels.size > 0) conds.push(['!', ['in', ['get', 'domRel'], ['literal', Array.from(disabledRels)]]])
            map.setFilter(layerId, (conds.length > 1 ? conds : base ?? null) as never)
        }
    }, [disabledRels, flowMin, status])

    // 热力模式：走廊按 flow 黄→红，一眼看最热干道；关闭恢复语义色。
    useEffect(() => {
        const map = mapRef.current
        if (!map || status !== 'ready') return
        for (const layerId of ['road-bundle-intra', 'road-bundle-cross']) {
            if (!map.getLayer(layerId)) continue
            if (heatMode) {
                map.setPaintProperty(layerId, 'line-color', ['interpolate', ['linear'], ['coalesce', ['get', 'flow'], 1], 1, '#fde047', 4, '#f97316', 12, '#dc2626'] as never)
            } else {
                const original = basePaintRef.current.get(layerId)
                if (original) map.setPaintProperty(layerId, 'line-color', original as never)
            }
        }
    }, [heatMode, status])

    // 蚂蚁线：符号选中时高亮走廊 dash 流动（方向感），120ms 步进循环。
    // reduced-motion：不做步进动画，保留静态高亮（偏好翻转经 deps 即时生效，不重建地图）。
    useEffect(() => {
        const map = mapRef.current
        if (!map || status !== 'ready' || selKind !== 'symbol') return
        if (!map.getLayer('road-bundle-highlight')) return
        if (reducedMotion) return
        const frames = [[0, 4, 3], [1, 4, 2], [2, 4, 1], [3, 4, 0]]
        let frame = 0
        const timer = window.setInterval(() => {
            frame = (frame + 1) % frames.length
            if (mapRef.current?.getLayer('road-bundle-highlight')) {
                mapRef.current.setPaintProperty('road-bundle-highlight', 'line-dasharray', frames[frame] as never)
            }
        }, 120)
        return () => {
            window.clearInterval(timer)
            if (mapRef.current?.getLayer('road-bundle-highlight')) {
                mapRef.current.setPaintProperty('road-bundle-highlight', 'line-dasharray', [1, 0] as never)
            }
        }
    }, [selKind, status, reducedMotion])

    // 两点调用链导航：all-paths（elementId/property-id 双空间后端自适配）→ 首条（最短）
    // 沿符号锚点在 FOCUS_SOURCE 画发光链 + 逐跳列表飞行。
    const runPathNav = (a: { id: string; name: string }, b: { id: string; name: string }) => {
        setPathNav({ a, b, running: true })
        api.graph
            .allPaths(projectId, { from: a.id, to: b.id, maxDepth: 8, limit: 5 })
            .then((resp) => {
                const best = resp.paths[0]
                if (!best) {
                    setPathNav({ a, b, hops: [], error: t('path.noPath') })
                    return
                }
                const hops = best.nodes.map((node) => ({ name: node.name, center: symCenterByName.current.get(node.name) ?? null }))
                const map = mapRef.current
                const source = map?.getSource(FOCUS_SOURCE) as { setData?: (d: unknown) => void } | undefined
                const located = hops.filter((hop) => hop.center)
                if (source?.setData && located.length >= 2) {
                    const features = [] as unknown[]
                    for (let i = 0; i + 1 < located.length; i++) {
                        features.push({
                            type: 'Feature',
                            geometry: { type: 'LineString', coordinates: [located[i].center, located[i + 1].center] },
                            properties: { color: '#f59e0b', dir: 1 },
                        })
                    }
                    source.setData({ type: 'FeatureCollection', features })
                    const lngs = located.map((hop) => hop.center![0])
                    const lats = located.map((hop) => hop.center![1])
                    map!.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 120, duration: cameraDuration(900) })
                }
                setPathNav({ a, b, hops })
            })
            .catch((error: unknown) => setPathNav({ a, b, hops: [], error: error instanceof Error ? error.message : t('path.queryFailed') }))
    }

    const setPathEndpoint = (slot: 'a' | 'b', endpoint: { id: string; name: string }) => {
        const next = { ...(pathNav ?? {}), [slot]: endpoint, hops: undefined, error: undefined }
        setPathNav(next)
        if (next.a && next.b) runPathNav(next.a, next.b)
    }

    // ESC 清除选中（方案 B）：统一清除入口的键盘快捷键，任何缩放都够得着。
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') clearAllRef.current?.()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    // 工具栏打开寻路面板后聚焦面板本身（delay 0；reduced-motion 同样立即，不做延时焦点）。
    const openPathNav = () => {
        setPathNav((prev) => prev ?? {})
        window.setTimeout(() => pathPanelRef.current?.focus(), 0)
    }

    return (
        <div className="relative flex h-full min-h-0 w-full flex-1 flex-col bg-gray-50">
            <div ref={containerRef} className="min-h-0 w-full flex-1" />
            {status === 'ready' && (
                <div className="pointer-events-none absolute right-4 top-4 flex flex-col items-end gap-2" style={{ zIndex: MAP_Z_INDEX.controls }}>
                    <TopControls
                        showClear={selKind !== null}
                        onClear={() => clearAllRef.current?.()}
                        onFit={() => fitAllRef.current?.()}
                        onOpenPathNav={openPathNav}
                        t={t}
                    />
                </div>
            )}
            {status === 'ready' && <EdgeLegend relCounts={relCounts} disabled={disabledRels} onToggle={(rel) => setDisabledRels((prev) => { const next = new Set(prev); if (next.has(rel)) next.delete(rel); else next.add(rel); return next })} flowMin={flowMin} onFlowMin={setFlowMin} heatMode={heatMode} onHeatMode={setHeatMode} t={t} />}
            {status === 'ready' && crumb && <Breadcrumb crumb={crumb} />}
            {status === 'ready' && (
                <MapSearch
                    indexRef={searchIndexRef}
                    onPick={(item) => {
                        // reduced-motion：飞行即时完成，符号聚焦不做延时（delay 0 排到最后即可）。
                        mapRef.current?.easeTo({ center: item.center, zoom: item.zoom + 1, duration: cameraDuration(800) })
                        if (item.symbolId) {
                            window.setTimeout(() => focusApiRef.current?.selectSymbol(item.symbolId!), cameraDelay(900))
                            // 键盘寻路入口：仅符号结果（有稳定 symbolId）成为端点候选，包/文件不伪装。
                            setSearchSymbol({ id: item.symbolId, name: item.label })
                        }
                    }}
                    t={t}
                />
            )}
            {tooltip && (
                <div
                    className="pointer-events-none absolute rounded-lg border border-gray-200 bg-white/95 px-2.5 py-1.5 shadow-md"
                    style={{ left: tooltip.x + 12, top: tooltip.y + 12, zIndex: MAP_Z_INDEX.tooltip }}
                    data-testid="map-tooltip"
                >
                    <p className="max-w-[260px] truncate text-xs font-semibold text-gray-950">{tooltip.title}</p>
                    {tooltip.sub ? <p className="max-w-[260px] truncate text-[10px] text-gray-500">{tooltip.sub}</p> : null}
                </div>
            )}
            {infoEntity && (
                <GraphInfoPanel
                    projectId={projectId}
                    entity={infoEntity}
                    onClose={() => clearAllRef.current?.()}
                    onPickSymbol={(id) => focusApiRef.current?.selectSymbol(id)}
                />
            )}
            {menu && <ContextMenu vm={menu} projectId={projectId} onSetPath={(slot) => { setPathEndpoint(slot, { id: menu.symbolId, name: menu.name }); setMenu(null) }} t={t} />}
            {pathNav && (
                <div
                    ref={pathPanelRef}
                    tabIndex={-1}
                    className="absolute left-1/2 top-4 w-[340px] -translate-x-1/2 rounded-lg border border-gray-200 bg-white/95 p-2.5 text-xs shadow-lg outline-none backdrop-blur-sm"
                    style={{ zIndex: MAP_Z_INDEX.pathPanel }}
                    data-testid="map-path-panel"
                >
                    <div className="flex items-center justify-between">
                        <span className="font-semibold text-gray-700">{t('path.title')}</span>
                        <button type="button" aria-label={t('path.close')} className="text-gray-400 hover:text-gray-700" onClick={() => { setPathNav(null); clearAllRef.current?.() }}>×</button>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-gray-500">
                        {pathNav.a?.name ?? t('path.setFromHint')} → {pathNav.b?.name ?? t('path.setToHint')}
                        {pathNav.running ? ` · ${t('path.running')}` : ''}
                    </p>
                    {searchSymbol ? (
                        <div className="mt-1.5 rounded border border-gray-200 bg-gray-50 px-2 py-1.5" data-testid="map-path-candidate">
                            <p className="truncate text-[11px] text-gray-600">
                                {t('path.candidate')} <span className="font-semibold text-gray-800">{searchSymbol.name}</span>
                            </p>
                            <div className="mt-1 flex gap-1">
                                <button
                                    type="button"
                                    onClick={() => setPathEndpoint('a', searchSymbol)}
                                    className="flex-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-1 text-[11px] text-amber-800 hover:bg-amber-100"
                                    data-testid="map-path-candidate-from"
                                >
                                    {t('menu.setPathFrom')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPathEndpoint('b', searchSymbol)}
                                    className="flex-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-1 text-[11px] text-amber-800 hover:bg-amber-100"
                                    data-testid="map-path-candidate-to"
                                >
                                    {t('menu.setPathTo')}
                                </button>
                            </div>
                        </div>
                    ) : null}
                    <p className="mt-1 text-[10px] leading-4 text-gray-400">{t('path.keyboardHint')}</p>
                    {pathNav.error ? <p className="mt-1 rounded bg-red-50 px-1.5 py-1 text-[11px] text-red-700">{pathNav.error}</p> : null}
                    {pathNav.hops && pathNav.hops.length > 0 ? (
                        <div className="mt-1.5 flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                            {pathNav.hops.map((hop, index) => (
                                <button
                                    key={`${hop.name}-${index}`}
                                    type="button"
                                    disabled={!hop.center}
                                    onClick={() => hop.center && mapRef.current?.easeTo({ center: hop.center, zoom: Math.max(mapRef.current.getZoom(), 9), duration: cameraDuration(700) })}
                                    className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] text-amber-800 hover:bg-amber-100 disabled:opacity-40"
                                >
                                    {index + 1}. {hop.name}
                                </button>
                            ))}
                        </div>
                    ) : null}
                </div>
            )}
            {focus && (
                <FocusSubgraph
                    graph={focus}
                    onClose={() => clearAllRef.current?.()}
                    onPick={(id) => focusApiRef.current?.selectSymbol(id)}
                />
            )}
            {status === 'loading' && (
                <Overlay>
                    <div role="status" aria-label={t('loading')} className="flex flex-col items-center gap-2">
                        <div className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-gray-500" />
                        {rebuild.done ? <span className="text-xs text-gray-500">{t('empty.reloading')}</span> : null}
                    </div>
                </Overlay>
            )}
            {status === 'empty' && (
                <Overlay>
                    <div className="flex max-w-sm flex-col items-center gap-3 text-center" data-testid="map-empty-state">
                        <p className="text-sm font-semibold text-gray-700">{t('empty.title')}</p>
                        <p className="text-xs leading-5 text-gray-500">{t('empty.body')}</p>
                        <button
                            type="button"
                            onClick={onRebuildLayout}
                            disabled={rebuild.running}
                            className="rounded-lg border border-gray-300 bg-white px-4 py-1.5 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                            data-testid="map-rebuild-layout"
                        >
                            {rebuild.running ? t('empty.rebuilding') : t('empty.rebuild')}
                        </button>
                        {rebuild.error ? (
                            <p role="alert" className="rounded bg-red-50 px-2 py-1 text-[11px] text-red-700">
                                {t('empty.rebuildFailed', { message: rebuild.error })}
                            </p>
                        ) : null}
                    </div>
                </Overlay>
            )}
            {status === 'error' && (
                <Overlay>
                    <div className="flex max-w-sm flex-col items-center gap-3 text-center" data-testid="map-error-state">
                        <p className="text-sm font-semibold text-rose-600">{t('error.title')}</p>
                        <p className="break-all text-xs leading-5 text-rose-600/80">{errMsg}</p>
                        <button
                            type="button"
                            onClick={onRetryLoad}
                            className="rounded-lg border border-gray-300 bg-white px-4 py-1.5 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50"
                            data-testid="map-retry-load"
                        >
                            {t('error.retry')}
                        </button>
                    </div>
                </Overlay>
            )}
        </div>
    )
}

// Overlay：状态层（loading/empty/error）。容器不吃指针（视觉层不吞控制），
// 内容块恢复 pointer-events，保证重建/重试按钮可点、可 Tab 聚焦。
function Overlay({ children }: { children: React.ReactNode }) {
    return (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-gray-50/60" style={{ zIndex: MAP_Z_INDEX.overlay }}>
            <div className="pointer-events-auto">{children}</div>
        </div>
    )
}

// ContextMenu：右键符号弹出的关系选择菜单（在符号上自选显示哪类一跳关系边）。勾选可叠加，✓=已显示。
// 点空白 / ESC / 右键空白都关闭。位置 = 光标处（地图容器内绝对定位）。
function ContextMenu({ vm, projectId, onSetPath, t }: { vm: MenuVM; projectId: string; onSetPath: (slot: 'a' | 'b') => void; t: MapTranslator }) {
    useEffect(() => {
        const onKey = (ev: KeyboardEvent) => {
            if (ev.key === 'Escape') vm.onClose()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [vm])
    return (
        <>
            <div
                className="absolute inset-0"
                style={{ zIndex: MAP_Z_INDEX.contextMenuScrim }}
                onClick={vm.onClose}
                onContextMenu={(e) => {
                    e.preventDefault()
                    vm.onClose()
                }}
            />
            <div
                className="absolute max-h-[60%] min-w-[210px] max-w-[280px] overflow-auto rounded-lg border border-gray-200 bg-white/97 p-1.5 text-xs shadow-xl backdrop-blur-sm"
                style={{ left: Math.round(vm.x) + 4, top: Math.round(vm.y) + 4, zIndex: MAP_Z_INDEX.contextMenu }}
            >
                <div className="truncate px-2 pt-1 text-[11px] font-semibold text-gray-700">{vm.name}</div>
                <div className="mb-1 px-2 pb-1 text-[10px] text-gray-400">{vm.kind} · {t('menu.relationHint')}</div>
                <div className="mb-1 flex gap-1">
                    <button type="button" onClick={() => onSetPath('a')} className="flex-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-1 text-[11px] text-amber-800 hover:bg-amber-100" data-testid="map-path-from">
                        {t('menu.setPathFrom')}
                    </button>
                    <button type="button" onClick={() => onSetPath('b')} className="flex-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-1 text-[11px] text-amber-800 hover:bg-amber-100" data-testid="map-path-to">
                        {t('menu.setPathTo')}
                    </button>
                </div>
                <a
                    href={`/codesets/${projectId}/graph?seedq=${encodeURIComponent(vm.name)}`}
                    className="mb-1 flex w-full items-center gap-1.5 rounded border border-gray-200 px-2 py-1 text-left text-gray-600 hover:bg-gray-50"
                    data-testid="map-open-in-explorer"
                >
                    ↗ {t('menu.openInExplorer')}
                </a>
                {vm.options.map((o) => (
                    <button
                        key={o.key}
                        onClick={() => vm.onToggle(o.key)}
                        className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-gray-50 ${o.active ? 'bg-gray-100' : ''}`}
                    >
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: o.color, opacity: o.active ? 1 : 0.45 }} />
                        <span className="flex-1 truncate text-gray-700">{o.label}</span>
                        <span className="text-gray-400">{o.count}</span>
                        <span className={`w-3 text-emerald-600 ${o.active ? '' : 'opacity-0'}`}>✓</span>
                    </button>
                ))}
            </div>
        </>
    )
}

// （旧静态 Legend 已被 EdgeLegend 动态图例替换）

// TopControls：右上角控制簇。"清除高亮"(方案 A，仅有选中态时显，与缩放无关永远够得着)+
// "适应全图"(镜头回默认全景，与清除解耦)+"调用链导航"(打开/聚焦寻路面板的常驻入口，ready 即可达)。
// 统一清除入口的可见落点，配合 ESC/点背景/再点取消。
function TopControls({ showClear, onClear, onFit, onOpenPathNav, t }: { showClear: boolean; onClear: () => void; onFit: () => void; onOpenPathNav: () => void; t: MapTranslator }) {
    return (
        <div className="pointer-events-none flex flex-col items-end gap-2" role="group" aria-label={t('controls.ariaLabel')}>
            {showClear && (
                <button
                    onClick={onClear}
                    className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white/95 px-3 py-1.5 text-sm font-medium text-gray-700 shadow-md backdrop-blur-sm hover:bg-gray-50"
                >
                    <span className="text-gray-400">✕</span>
                    {t('controls.clearHighlight')}
                    <span className="ml-1 rounded bg-gray-100 px-1 py-0.5 text-[10px] font-normal text-gray-400">Esc</span>
                </button>
            )}
            <button
                onClick={onOpenPathNav}
                className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/95 px-3 py-1.5 text-sm font-medium text-amber-800 shadow-sm backdrop-blur-sm hover:bg-amber-100"
                data-testid="map-path-nav-open"
            >
                <span className="text-amber-500">⇢</span>
                {t('controls.pathNav')}
            </button>
            <button
                onClick={onFit}
                title={t('controls.fitAll')}
                className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white/90 px-3 py-1.5 text-sm font-medium text-gray-600 shadow-sm backdrop-blur-sm hover:bg-gray-50"
            >
                <span className="text-gray-400">⤢</span>
                {t('controls.fitAll')}
            </button>
        </div>
    )
}

// registerKindIcons：运行时用 canvas 给每类符号画一个"圆圈 + 粗体字母"徽章（对标 JetBrains/VS Code
// 符号体系：F=Function M=Method C=Class S=Struct I=Interface E=Enum T=Type K=Const V=Var），map.addImage
// 注册，供 symbol 层 icon-image 取用。须在 buildLayers 前调用。色块仅到文件层级，符号一律用此徽章（不用方块/三角/菱形）。
function registerKindIcons(map: MapLibreMap) {
    const S = 64 // 高分辨率底图（放大后仍清晰；pixelRatio 2 → icon-size=1 时显 32px）
    const c = S / 2
    const r = S * 0.42
    const add = (name: string, color: string, letter: string) => {
        if (map.hasImage(name)) return
        const cnv = document.createElement('canvas')
        cnv.width = S
        cnv.height = S
        const x = cnv.getContext('2d')
        if (!x) return
        x.clearRect(0, 0, S, S)
        // 实心彩色圆 + 白色细描边（贴底图也读得出）。
        x.fillStyle = color
        x.beginPath()
        x.arc(c, c, r, 0, Math.PI * 2)
        x.fill()
        x.lineWidth = 3
        x.strokeStyle = 'rgba(255,255,255,0.95)'
        x.stroke()
        // 白色粗体字母。
        x.fillStyle = '#ffffff'
        x.font = `bold ${Math.round(S * 0.46)}px ui-sans-serif, system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`
        x.textAlign = 'center'
        x.textBaseline = 'middle'
        x.fillText(letter, c, c + S * 0.04)
        map.addImage(name, x.getImageData(0, 0, S, S), { pixelRatio: 2 })
    }
    const BLUE = '#3b82f6'
    const GREEN = '#22c55e'
    const VIOLET = '#8b5cf6'
    const AMBER = '#f59e0b'
    const CYAN = '#06b6d4'
    const ROSE = '#ec4899'
    const SLATE = '#64748b'
    add('sym-Function', BLUE, 'F')
    add('sym-Method', GREEN, 'M')
    add('sym-Class', AMBER, 'C')
    add('sym-Struct', VIOLET, 'S')
    add('sym-Interface', CYAN, 'I')
    add('sym-Enum', ROSE, 'E')
    add('sym-Type', VIOLET, 'T')
    add('sym-Constant', AMBER, 'K')
    add('sym-Variable', BLUE, 'V')
    add('sym-default', SLATE, '•')

    // label-chip：可拉伸圆角矩形 **SDF** 底（icon-text-fit 随文字撑成长条 + icon-color 按文件区域色重着色）→
    // 文件名做成"贴边的长方形彩色色块"（色 = 该文件区域色）。SDF=实心白形状，运行时由 icon-color 染色。
    if (!map.hasImage('label-chip')) {
        const W = 32
        const H = 24
        const r = 7
        const cnv = document.createElement('canvas')
        cnv.width = W
        cnv.height = H
        const x = cnv.getContext('2d')
        if (x) {
            x.clearRect(0, 0, W, H)
            x.beginPath()
            x.moveTo(r, 0)
            x.arcTo(W, 0, W, H, r)
            x.arcTo(W, H, 0, H, r)
            x.arcTo(0, H, 0, 0, r)
            x.arcTo(0, 0, W, 0, r)
            x.closePath()
            x.fillStyle = '#ffffff' // SDF 掩膜：实心白形状，icon-color 重着色为文件区域色
            x.fill()
            map.addImage('label-chip', x.getImageData(0, 0, W, H), {
                pixelRatio: 2,
                sdf: true,
                stretchX: [[r, W - r]],
                stretchY: [[r, H - r]],
                content: [r, 3, W - r, H - 3],
            })
        }
    }
}

// updateCrumb：查视口中心所在的 容器楼/文件/包，更新面包屑。moveend 触发（不连续，省）。
function updateCrumb(map: MapLibreMap, setCrumb: (c: Crumb | null) => void) {
    let center
    try {
        center = map.project(map.getCenter())
    } catch {
        return
    }
    let feats: ReturnType<typeof map.queryRenderedFeatures> = []
    try {
        feats = map.queryRenderedFeatures(center, { layers: ['building-fill', 'district-fill'] })
    } catch {
        return
    }
    const crumb: Crumb = {}
    for (const f of feats) {
        const p = f.properties || {}
        // 色块仅到文件层级：面包屑只到 包 / 文件（类不再是色块，符号改图标点）。
        if (p.kind === 'building' && !crumb.file) crumb.file = String(p.name ?? '')
        else if (p.kind === 'district' && !crumb.pkg) crumb.pkg = String(p.label ?? '')
    }
    setCrumb(crumb.pkg || crumb.file || crumb.cls ? crumb : null)
}

// Breadcrumb：左上角常驻"包 / 文件 / 类"路径（深缩进类时类名出屏，靠它知道身处何处）。
function Breadcrumb({ crumb }: { crumb: Crumb }) {
    const parts = [crumb.pkg, crumb.file, crumb.cls].filter(Boolean) as string[]
    if (parts.length === 0) return null
    return (
        <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-lg border border-gray-200 bg-white/90 px-3 py-1 text-xs text-gray-500 shadow-sm backdrop-blur-sm" style={{ zIndex: MAP_Z_INDEX.breadcrumb }}>
            {parts.map((p, i) => (
                <span key={i}>
                    {i > 0 && <span className="mx-1 text-gray-300">/</span>}
                    <span className={i === parts.length - 1 ? 'font-semibold text-gray-700' : ''}>{p}</span>
                </span>
            ))}
        </div>
    )
}

// resolveBbox：优先用响应顶层 bbox；缺失则从 feature 坐标兜底求。
function resolveBbox(data: MapGeoJSON): [number, number, number, number] | null {
    if (data.bbox && data.bbox.length >= 4) {
        return [data.bbox[0], data.bbox[1], data.bbox[2], data.bbox[3]]
    }
    let minLng = Infinity
    let minLat = Infinity
    let maxLng = -Infinity
    let maxLat = -Infinity
    const visit = (lng: number, lat: number) => {
        if (lng < minLng) minLng = lng
        if (lat < minLat) minLat = lat
        if (lng > maxLng) maxLng = lng
        if (lat > maxLat) maxLat = lat
    }
    const walk = (coords: unknown) => {
        if (!Array.isArray(coords)) return
        if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
            visit(coords[0] as number, coords[1] as number)
            return
        }
        for (const c of coords) walk(c)
    }
    for (const f of data.features) walk((f.geometry as { coordinates?: unknown })?.coordinates)
    if (!Number.isFinite(minLng) || maxLng <= minLng || maxLat <= minLat) return null
    return [minLng, minLat, maxLng, maxLat]
}

// 聚焦层默认 filter（匹配空 → 无聚焦时不渲染）。
const NO_FOCUS_NODE = ['==', ['get', 'symbolId'], '__nofocus__'] as unknown as ExpressionSpecification
const NO_FOCUS_BUILDING = ['==', ['get', 'kind'], '__nofocus__'] as unknown as ExpressionSpecification
const NO_FOCUS_ROAD = ['==', ['get', 'roadSegmentId'], '__nofocus__'] as unknown as ExpressionSpecification
const EMPTY_FC = { type: 'FeatureCollection', features: [] } as GeoJSON.FeatureCollection

// focusEdgeColor：聚焦关系边按关系类型 + 方向分色（对标 REL_EDGE_COLORS）。outgoing = 选中→邻居。
function focusEdgeColor(rel: string, outgoing: boolean): string {
    if (rel === 'CALLS') return outgoing ? REL_EDGE_COLORS.CALLS_OUT : REL_EDGE_COLORS.CALLS_IN
    if (rel === 'RETURNS') return REL_EDGE_COLORS.RETURNS
    if (rel === 'IMPLEMENTS') return REL_EDGE_COLORS.IMPLEMENTS
    if (rel === 'EMBEDS') return REL_EDGE_COLORS.EMBEDS
    return REL_EDGE_COLORS.OTHER
}

// RelFilter：决定某条一跳边（关系类型 rel + 方向 dir）是否画出。默认点击/右键菜单都靠它过滤。
type RelFilter = (rel: string, dir: 'out' | 'in') => boolean
type GraphRelation = { id: string; rel: string; segmentIds: string[] }

// MenuVM：右键上下文菜单的视图模型（wireInteractions 构造、React 纯渲染）。options 只列**实际存在**的关系。
type MenuOption = { key: string; label: string; count: number; color: string; active: boolean }
type MenuVM = {
    x: number
    y: number
    name: string
    kind: string
    symbolId: string
    options: MenuOption[]
    onToggle: (key: string) => void
    onClose: () => void
}

// relDirLabel：关系类型 + 方向 → 人话标签（右键菜单用，覆盖类/接口/类型/函数等场景），文案走 messages `map.relDir.*`。
function relDirLabel(t: MapTranslator, rel: string, dir: 'out' | 'in'): string {
    const group = rel === 'CALLS' ? 'calls' : rel === 'RETURNS' ? 'returns' : rel === 'IMPLEMENTS' ? 'implements' : rel === 'EMBEDS' ? 'embeds' : null
    if (group) return t(`relDir.${group}.${dir}`)
    return `${rel} · ${t(`relDir.fallback.${dir}`)}`
}

// wireInteractions：hover 指针 + 点击房间 → 地理高亮（背景上下文）+ 弹出紧凑焦点子图覆盖层；
// 点楼弹文件 popup；点空白复位。返回 {focusById, clear} 供覆盖层内点击邻居卡片再聚焦/关闭。
function wireInteractions(
    map: MapLibreMap,
    setFocus: (g: FocusGraph | null) => void,
    index: GraphIndex,
    setSelKind: (k: 'symbol' | 'package' | 'file' | null) => void,
    setMenu: (m: MenuVM | null) => void,
    setInfoEntity: (entity: GraphInfoEntity | null) => void,
    t: MapTranslator,
) {
    // 统一选中态（互斥）：当前选中的是哪个符号/哪座岛，供"再点取消"(D) 与互斥切换判定。
    let curSel: { kind: 'symbol' | 'package' | 'file'; id: string } | null = null
    for (const layer of [SYMBOL_CORE_LAYER_ID, 'building-fill', 'district-fill']) {
        map.on('mouseenter', layer, () => {
            map.getCanvas().style.cursor = 'pointer'
        })
        map.on('mouseleave', layer, () => {
            map.getCanvas().style.cursor = ''
        })
    }
    // 阻止浏览器原生右键菜单（否则盖住/抢占我们的符号上下文菜单 → "右键不生效"根因）。
    map.getCanvas().addEventListener('contextmenu', (ev) => ev.preventDefault())

    // 焦点态背景压暗（Codex P1：非相关背景 desaturate，让焦点子图浮起）。聚焦时存原 paint、设暗值；
    // 复位时还原。layer 只建一次（fitWhenSized 有 fitted 守卫），故 setPaintProperty 状态稳定。
    // 聚焦态背景压暗：territory / 文件块 / 基底符号徽章 / 路网 / 捆绑走廊全压淡，让 glyph→glyph 焦点网络浮起。
    // 基底 symbol 的 icon/text 一并压暗（焦点徽章由 symbol-focus-icon 在最顶 allow-overlap 重绘，始终亮）。
    const DIM: Array<[string, string, number]> = [
        ['district-fill', 'fill-opacity', 0.03],
        ['building-fill', 'fill-opacity', 0.22],
        ['building-outline', 'line-opacity', 0.12],
        [SYMBOL_CORE_LAYER_ID, 'icon-opacity', 0.16],
        [SYMBOL_LABEL_LAYER_ID, 'text-opacity', 0.0],
        ['road-highway', 'line-opacity', 0.04],
        ['road-highway-casing', 'line-opacity', 0.04],
        ['road-bundle-intra', 'line-opacity', 0.05],
        ['road-bundle-intra-arrow', 'text-opacity', 0],
        ['road-bundle-cross', 'line-opacity', 0.04],
        ['road-bundle-cross-arrow', 'text-opacity', 0],
    ]
    let savedPaint: Array<[string, string, unknown]> | null = null
    const dimBackground = () => {
        if (savedPaint) return
        savedPaint = DIM.map(([l, p]) => [l, p, map.getPaintProperty(l, p)])
        for (const [l, p, v] of DIM) {
            try {
                map.setPaintProperty(l, p, v)
            } catch {
                /* layer 可能未加（空 bbox 路径）*/
            }
        }
    }
    const restoreBackground = () => {
        if (!savedPaint) return
        for (const [l, p, orig] of savedPaint) {
            try {
                map.setPaintProperty(l, p, orig)
            } catch {
                /* noop */
            }
        }
        savedPaint = null
    }

    const clearFocus = () => {
        try {
            ;(map.getSource(FOCUS_SOURCE) as GeoJSONSource | undefined)?.setData(EMPTY_FC)
        } catch {
            /* source 未加 */
        }
        for (const l of ['symbol-focus-ring', 'symbol-focus-icon', 'symbol-focus-label']) {
            try {
                map.setFilter(l, NO_FOCUS_NODE)
            } catch {
                /* layer 未加 */
            }
        }
        for (const l of ['building-focus-fill', 'building-focus-outline']) {
            try {
                map.setFilter(l, NO_FOCUS_BUILDING)
            } catch {
                /* layer 未加 */
            }
        }
        setRoadHighlight(new Set())
        restoreBackground()
    }
    const roadHighlightFilter = (ids: string[], withDirection: boolean): ExpressionSpecification => {
        if (ids.length === 0) return NO_FOCUS_ROAD
        const filter: unknown[] = [
            'all',
            ['==', ['get', 'kind'], 'bundle'],
            ['in', ['get', 'roadSegmentId'], ['literal', ids]],
        ]
        if (withDirection) {
            filter.push(['!=', ['get', 'dir'], 0])
        }
        return filter as unknown as ExpressionSpecification
    }
    const setRoadHighlight = (ids: Set<string>) => {
        const segmentIds = Array.from(ids).sort()
        for (const l of ['road-bundle-highlight-casing', 'road-bundle-highlight']) {
            try {
                map.setFilter(l, roadHighlightFilter(segmentIds, false))
            } catch {
                /* layer 未加 */
            }
        }
        try {
            map.setFilter('road-bundle-highlight-arrow', roadHighlightFilter(segmentIds, true))
        } catch {
            /* layer 未加 */
        }
    }
    const collectSymbolRoads = (symId: string, pred: RelFilter): { segmentIds: Set<string>; others: Set<string> } => {
        const segmentIds = new Set<string>()
        const others = new Set<string>()
        for (const e of index.outAdj.get(symId) ?? []) {
            if (!pred(e.rel, 'out')) continue
            others.add(e.id)
            for (const id of e.segmentIds) segmentIds.add(id)
        }
        for (const e of index.inAdj.get(symId) ?? []) {
            if (!pred(e.rel, 'in')) continue
            others.add(e.id)
            for (const id of e.segmentIds) segmentIds.add(id)
        }
        return { segmentIds, others }
    }
    const highlightRoadsForSymbols = (symIds: string[]) => {
        const segmentIds = new Set<string>()
        for (const symId of symIds) {
            const roads = collectSymbolRoads(symId, () => true)
            roads.segmentIds.forEach((id) => segmentIds.add(id))
        }
        setRoadHighlight(segmentIds)
        if (segmentIds.size > 0) dimBackground()
    }
    // focusSymbol：点击/右键符号 → 高亮该符号一跳关系实际经过的既有 RoadSegment。
    // relPred 决定高亮哪些一跳边；默认左键包含所有关系类型，右键菜单可过滤。
    const focusSymbol = (symId: string, relPred?: RelFilter) => {
        const pred: RelFilter = relPred ?? (() => true)
        const { segmentIds, others } = collectSymbolRoads(symId, pred)
        try {
            ;(map.getSource(FOCUS_SOURCE) as GeoJSONSource | undefined)?.setData(EMPTY_FC)
        } catch {
            /* noop */
        }
        setRoadHighlight(segmentIds)

        const focusIds = [symId, ...Array.from(others)]
        const nodeFilter = [
            'all',
            ['==', ['get', 'kind'], 'symbol'],
            symbolRevealFilter(),
            ['in', ['get', 'symbolId'], ['literal', focusIds]],
        ] as unknown as ExpressionSpecification
        for (const l of ['symbol-focus-ring', 'symbol-focus-icon', 'symbol-focus-label']) {
            try {
                map.setFilter(l, nodeFilter)
            } catch {
                /* noop */
            }
        }
        // 选中徽章 vs 邻居徽章的差异化强调（case-on-symbolId；circle-radius 把 zoom 留最外层）。
        const isSel = ['==', ['get', 'symbolId'], symId]
        try {
            map.setPaintProperty('symbol-focus-ring', 'circle-radius', [
                'interpolate', ['linear'], ['zoom'],
                0, ['case', isSel, 13, 9],
                22, ['case', isSel, 40, 24],
            ] as unknown as ExpressionSpecification)
            map.setPaintProperty('symbol-focus-ring', 'circle-stroke-color', ['case', isSel, '#ea580c', '#2563eb'] as unknown as ExpressionSpecification)
            map.setPaintProperty('symbol-focus-ring', 'circle-stroke-width', ['case', isSel, 4, 2.4] as unknown as ExpressionSpecification)
            map.setPaintProperty('symbol-focus-ring', 'circle-color', ['case', isSel, 'rgba(234,88,12,0.14)', 'rgba(0,0,0,0)'] as unknown as ExpressionSpecification)
            map.setPaintProperty('symbol-focus-label', 'text-color', ['case', isSel, '#c2410c', '#1e293b'] as unknown as ExpressionSpecification)
        } catch {
            /* layer 未加 */
        }
        // 选中符号所在文件色块高亮（填充 + 亮边）→ 一眼确认"点中的符号在这个文件"。
        const fid = index.nodeIndex.get(symId)?.file
        const fileFilter = fid
            ? (['all', ['==', ['get', 'kind'], 'building'], ['==', ['get', 'fileId'], fid]] as unknown as ExpressionSpecification)
            : NO_FOCUS_BUILDING
        for (const l of ['building-focus-fill', 'building-focus-outline']) {
            try {
                map.setFilter(l, fileFilter)
            } catch {
                /* noop */
            }
        }
        // 背景压暗，焦点网络浮起。
        dimBackground()
    }

    // focusById：地理高亮（背景上下文）+ 构造紧凑焦点子图数据 → 弹覆盖层。覆盖层内点邻居卡片复用它。
    const focusById = (symId: string) => {
        if (!symId) return
        focusSymbol(symId)
        setFocus(gatherSubgraph(index, symId))
    }
    const clear = () => {
        clearFocus()
        setFocus(null)
    }

    // ── 包选择（点色块 → 整包所有岛屿一起高亮 + 压暗其它包 + 弹分散度/内聚面板）。
    // 每包是一个 MultiPolygon 要素，点任意岛即整包；散布越开 = 功能越分散 = 内聚越低（架构信号）。
    const DISTRICT_DIM: Array<[string, string, number]> = [
        ['district-fill', 'fill-opacity', 0.05],
        ['district-outline', 'line-opacity', 0.18],
        ['district-label', 'text-opacity', 0.3],
    ]
    const NO_SEL_PKG = ['==', ['get', 'packageId'], '__nosel__'] as unknown as ExpressionSpecification
    const NO_SEL_ISL = ['==', ['get', 'islandId'], '__nosel__'] as unknown as ExpressionSpecification
    let savedDistrict: Array<[string, string, unknown]> | null = null
    const selectPackage = (info: SelectedPkg) => {
        if (!savedDistrict) savedDistrict = DISTRICT_DIM.map(([l, p]) => [l, p, map.getPaintProperty(l, p)])
        for (const [l, p, v] of DISTRICT_DIM) {
            try { map.setPaintProperty(l, p, v) } catch { /* layer 未加 */ }
        }
        const byPkg = ['==', ['get', 'packageId'], info.id] as unknown as ExpressionSpecification
        const byIsland = ['==', ['get', 'islandId'], info.islandId] as unknown as ExpressionSpecification
        map.setFilter('district-highlight-fill', byPkg) // weak：同包所有岛（中等亮）
        map.setFilter('district-highlight-outline', byPkg)
        map.setFilter('district-sel-strong-fill', byIsland) // strong：点中那座岛（最亮）
        map.setFilter('district-sel-strong-outline', byIsland)
    }
    const clearPackage = () => {
        if (savedDistrict) {
            for (const [l, p, o] of savedDistrict) {
                try { map.setPaintProperty(l, p, o) } catch { /* noop */ }
            }
            savedDistrict = null
        }
        map.setFilter('district-highlight-fill', NO_SEL_PKG)
        map.setFilter('district-highlight-outline', NO_SEL_PKG)
        map.setFilter('district-sel-strong-fill', NO_SEL_ISL)
        map.setFilter('district-sel-strong-outline', NO_SEL_ISL)
    }

    // ── 统一清除入口（A 按钮 / B ESC / C 点背景 / D 再点 都走 clearAll）。清符号 focus + 包高亮 + 选中态。
    // 仅解除高亮/压暗，镜头不动（"适应全图"按钮另管镜头复位，两者解耦）。
    const clearAll = () => {
        clear()
        clearPackage()
        curSel = null
        setSelKind(null)
        setMenu(null)
        setInfoEntity(null)
    }

    // 房间（方法/函数/常量…）与容器楼（类/结构体/接口）：点 → 符号 focus（地理高亮 + 关系边 + 压暗背景）。
    // **焦点子图覆盖层已下线**（用户决定：关系直接画地图上、不跳出遮蔽全局）；focusById 作 dormant 接口保留。
    const selectSymbol = (symId: string) => {
        if (!symId) return
        setMenu(null) // 左键关掉右键菜单
        if (curSel?.kind === 'symbol' && curSel.id === symId) {
            clearAll() // D：再点同一块 = 取消
            return
        }
        clearPackage() // 互斥：先清包高亮（两套选择只存其一）
        focusSymbol(symId) // 默认：仅函数/方法画 CALLS，其它 kind 只高亮不画边
        curSel = { kind: 'symbol', id: symId }
        setSelKind('symbol')
        const symbol = index.info.symbols.get(symId)
        if (symbol) {
            setInfoEntity({
                kind: 'symbol',
                key: symId,
                title: symbol.name || symId,
                symbol,
                file: index.info.files.get(symbol.fileId),
            })
        }
    }
    const selectFile = (file: GraphInfoFile) => {
        if (!file.id) return
        setMenu(null)
        if (curSel?.kind === 'file' && curSel.id === file.id) {
            clearAll()
            return
        }
        clearPackage()
        clearFocus()
        const fileFilter = ['all', ['==', ['get', 'kind'], 'building'], ['==', ['get', 'fileId'], file.id]] as unknown as ExpressionSpecification
        for (const l of ['building-focus-fill', 'building-focus-outline']) {
            try {
                map.setFilter(l, fileFilter)
            } catch {
                /* layer 未加 */
            }
        }
        highlightRoadsForSymbols(file.symbols.map((s) => s.id))
        curSel = { kind: 'file', id: file.id }
        setSelKind('file')
        setInfoEntity({ kind: 'file', key: file.id, title: file.id, file })
    }
    // 右键符号 → 上下文菜单：自选显示哪类一跳关系边（精确控制，不默认无差别全画）。
    map.on('contextmenu', (e) => {
        e.preventDefault()
        // 容差框：badge 小、右键难精确命中，点附近 ±9px 内有符号即算中。
        const r = 9
        const box: [[number, number], [number, number]] = [
            [e.point.x - r, e.point.y - r],
            [e.point.x + r, e.point.y + r],
        ]
        const f = map.queryRenderedFeatures(box, { layers: [SYMBOL_CORE_LAYER_ID] })[0]
        if (!f) {
            setMenu(null)
            return
        }
        const symId = String(f.properties?.symbolId ?? '')
        if (!symId) return
        const name = String(f.properties?.name ?? '')
        const kind = String(f.properties?.symbolKind ?? '')
        // 该符号实际存在的关系组（relType + 方向）+ 计数。
        const counts = new Map<string, number>()
        for (const ed of index.outAdj.get(symId) ?? []) counts.set(ed.rel + '|out', (counts.get(ed.rel + '|out') ?? 0) + 1)
        for (const ed of index.inAdj.get(symId) ?? []) counts.set(ed.rel + '|in', (counts.get(ed.rel + '|in') ?? 0) + 1)
        const baseOpts = Array.from(counts.entries())
            .map(([key, count]) => {
                const [rel, dir] = key.split('|') as [string, 'out' | 'in']
                return { key, label: relDirLabel(t, rel, dir), count, color: focusEdgeColor(rel, dir === 'out') }
            })
            .sort((a, b) => b.count - a.count)
        if (baseOpts.length === 0) {
            setMenu(null)
            return
        }
        // 右键即选中该符号（高亮 + 文件高亮 + 压暗），active 关系集从空起、用户勾选要看的边。
        clearPackage()
        curSel = { kind: 'symbol', id: symId }
        setSelKind('symbol')
        const active = new Set<string>()
        focusSymbol(symId, () => false) // 先只高亮、不画边
        const build = (): MenuVM => ({
            x: e.point.x,
            y: e.point.y,
            name,
            kind,
            symbolId: symId,
            options: baseOpts.map((o) => ({ ...o, active: active.has(o.key) })),
            onToggle: (key: string) => {
                if (active.has(key)) active.delete(key)
                else active.add(key)
                focusSymbol(symId, (rel, dir) => active.has(rel + '|' + dir))
                setMenu(build())
            },
            onClose: () => setMenu(null),
        })
        setMenu(build())
    })
    // 符号图标点（函数/方法/类/结构体…）：点徽章 → 符号 focus（关系边 + 压暗背景）。
    map.on('click', SYMBOL_CORE_LAYER_ID, (e) => {
        const f = e.features?.[0]
        if (f) selectSymbol(String(f.properties?.symbolId ?? ''))
    })
    map.on('click', 'building-fill', (e) => {
        // 点到符号徽章时不再重复弹楼 popup（消除双 popup）。
        if (map.queryRenderedFeatures(e.point, { layers: [SYMBOL_CORE_LAYER_ID] }).length > 0) return
        if (curSel?.kind === 'symbol') clearAll()
        const f = e.features?.[0]
        if (!f) return
        const fileId = String(f.properties?.fileId ?? '')
        const file = index.info.files.get(fileId) ?? fallbackInfoFile(fileId, String(f.properties?.name ?? ''), String(f.properties?.packageId ?? ''), String(f.properties?.color ?? ''))
        selectFile(file)
    })
    map.on('click', 'district-fill', (e) => {
        // 深景点符号徽章/楼时不抢（territory 在底层）。
        if (map.queryRenderedFeatures(e.point, { layers: [SYMBOL_CORE_LAYER_ID, 'building-fill'] }).length > 0) return
        const f = e.features?.[0]
        if (!f) return
        if (curSel?.kind === 'symbol') clearAll()
        const pkg = String(f.properties?.packageId ?? '')
        if (!pkg) return
        const islandId = String(f.properties?.islandId ?? '')
        if (curSel?.kind === 'package' && curSel.id === islandId) {
            clearAll() // D：再点同一座岛 = 取消
            return
        }
        clearFocus() // 互斥（稳妥；理论上此时无 focus）
        selectPackage({
            id: pkg,
            islandId,
            label: String(f.properties?.label ?? pkg),
            islands: Number(f.properties?.islandCount ?? 1),
            spread: Number(f.properties?.spread ?? 0),
            files: Number(f.properties?.fileCount ?? 0),
        })
        const pkgInfo = index.info.packages.get(pkg) ?? fallbackInfoPackage(pkg, islandId, f.properties)
        highlightRoadsForSymbols(pkgInfo.files.flatMap((file) => file.symbols.map((s) => s.id)))
        setInfoEntity({
            kind: 'package',
            key: pkg,
            title: pkg,
            pkg: { ...pkgInfo, islandId },
        })
        curSel = { kind: 'package', id: islandId }
        setSelKind('package')
    })

    // C：点真空白（未命中符号/楼/色块 = 海洋）→ 统一清除。
    map.on('click', (e) => {
        const hits = map.queryRenderedFeatures(e.point, { layers: [SYMBOL_CORE_LAYER_ID, 'building-fill', 'district-fill'] })
        if (hits.length === 0) clearAll()
    })

    return { focusById, selectSymbol, clear, clearPackage, clearAll }
}

// GraphIndex：从完整 geojson 一次性建的"节点名/类型索引 + 出/入边邻接表"。**不用 querySourceFeatures**
// （那只返回当前已加载瓦片内的要素，远邻居拿不到名字 → 退化成显 id）；用全量索引保证任意位置邻居都解析到名。
type GraphIndex = {
    nodeIndex: Map<string, { name: string; kind: string; file: string }>
    outAdj: Map<string, GraphRelation[]>
    inAdj: Map<string, GraphRelation[]>
    info: GraphInfoIndex
}

type GraphInfoIndex = {
    packages: Map<string, GraphInfoPackage>
    files: Map<string, GraphInfoFile>
    symbols: Map<string, GraphInfoSymbol>
}

function buildGraphIndex(data: MapGeoJSON, t: MapTranslator): GraphIndex {
    const nodeIndex = new Map<string, { name: string; kind: string; file: string }>()
    const outAdj = new Map<string, GraphRelation[]>()
    const inAdj = new Map<string, GraphRelation[]>()
    const seen = new Set<string>()
    for (const f of data.features) {
        const p = (f as { properties?: Record<string, unknown> }).properties
        if (!p) continue
        if (p.kind === 'symbol') {
            const id = String(p.symbolId ?? '')
            if (id && !nodeIndex.has(id)) {
                nodeIndex.set(id, { name: String(p.name ?? ''), kind: String(p.symbolKind ?? ''), file: String(p.fileId ?? '') })
            }
        } else if (p.kind === 'relEdge') {
            const s = String(p.source ?? '')
            const t = String(p.target ?? '')
            const rel = String(p.relType ?? '')
            if (!s || !t) continue
            const key = rel + '|' + s + '|' + t
            if (seen.has(key)) continue
            seen.add(key)
            const segmentIds = stringListProp(p, 'segmentIds')
            if (!outAdj.has(s)) outAdj.set(s, [])
            outAdj.get(s)!.push({ id: t, rel, segmentIds })
            if (!inAdj.has(t)) inAdj.set(t, [])
            inAdj.get(t)!.push({ id: s, rel, segmentIds })
        }
    }
    return { nodeIndex, outAdj, inAdj, info: buildGraphInfoIndex(data, t) }
}

function buildGraphInfoIndex(data: MapGeoJSON, t: MapTranslator): GraphInfoIndex {
    const packages = new Map<string, GraphInfoPackage>()
    const files = new Map<string, GraphInfoFile>()
    const symbols = new Map<string, GraphInfoSymbol>()
    const rels: Array<{ source: string; target: string; type: string; scope?: string; segmentIds: string[] }> = []

    for (const f of data.features) {
        const p = (f as { properties?: Record<string, unknown> }).properties
        if (!p) continue
        const kind = strProp(p, 'kind')
        if (kind === 'district') {
            const pkg = strProp(p, 'packageId')
            if (!pkg) continue
            const current = packages.get(pkg)
            packages.set(pkg, {
                id: pkg,
                title: pkg,
                islandId: strProp(p, 'islandId'),
                islandCount: Math.max(current?.islandCount ?? 0, numProp(p, 'islandCount', 1)),
                fileCount: Math.max(current?.fileCount ?? 0, numProp(p, 'fileCount', 0)),
                spread: Math.max(current?.spread ?? 0, numProp(p, 'spread', 0)),
                color: current?.color || strProp(p, 'color'),
                files: current?.files ?? [],
            })
        } else if (kind === 'building') {
            const fileId = strProp(p, 'fileId')
            if (!fileId) continue
            const pkg = strProp(p, 'packageId')
            files.set(fileId, {
                id: fileId,
                name: strProp(p, 'name') || baseNameClient(fileId),
                packageId: pkg,
                color: strProp(p, 'color'),
                symbolCount: files.get(fileId)?.symbolCount ?? 0,
                loc: files.get(fileId)?.loc ?? 0,
                symbols: files.get(fileId)?.symbols ?? [],
            })
            if (pkg && !packages.has(pkg)) {
                packages.set(pkg, { id: pkg, title: pkg, islandCount: 1, fileCount: 0, spread: 0, color: strProp(p, 'color'), files: [] })
            }
        } else if (kind === 'symbol') {
            const id = strProp(p, 'symbolId')
            const fileId = strProp(p, 'fileId')
            if (!id || !fileId || symbols.has(id)) continue
            const sym: GraphInfoSymbol = {
                id,
                name: strProp(p, 'name') || id,
                kind: strProp(p, 'symbolKind'),
                fileId,
                loc: numProp(p, 'loc', 0),
                startLine: optionalNumProp(p, 'startLine'),
                endLine: optionalNumProp(p, 'endLine'),
                isContainer: boolProp(p, 'isContainer'),
                memberCount: optionalNumProp(p, 'memberCount'),
                incoming: [],
                outgoing: [],
            }
            symbols.set(id, sym)
            const file = files.get(fileId) ?? fallbackInfoFile(fileId, baseNameClient(fileId), '', '')
            file.symbolCount += 1
            file.loc += sym.loc || 0
            file.symbols.push(sym)
            files.set(fileId, file)
        } else if (kind === 'relEdge') {
            const source = strProp(p, 'source')
            const target = strProp(p, 'target')
            const type = strProp(p, 'relType')
            if (source && target && type) rels.push({ source, target, type, scope: strProp(p, 'scope'), segmentIds: stringListProp(p, 'segmentIds') })
        }
    }

    for (const rel of rels) {
        const source = symbols.get(rel.source)
        const target = symbols.get(rel.target)
        if (!source || !target) continue
        const out = buildInfoRelation(rel, source, target, 'out', t)
        const inc = buildInfoRelation(rel, source, target, 'in', t)
        source.outgoing.push(out)
        target.incoming.push(inc)
    }

    for (const file of Array.from(files.values())) {
        file.symbols.sort((a, b) => (a.startLine ?? 0) - (b.startLine ?? 0) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    }
    for (const file of Array.from(files.values())) {
        const pkg = file.packageId
        if (!pkg) continue
        const current: GraphInfoPackage = packages.get(pkg) ?? { id: pkg, title: pkg, islandCount: 1, fileCount: 0, spread: 0, color: file.color, files: [] }
        if (!current.files.some((x) => x.id === file.id)) current.files.push(file)
        current.fileCount = Math.max(current.fileCount, current.files.length)
        if (!current.color) current.color = file.color
        packages.set(pkg, current)
    }
    for (const pkg of Array.from(packages.values())) {
        pkg.files.sort((a, b) => a.id.localeCompare(b.id))
    }
    return { packages, files, symbols }
}

function buildInfoRelation(
    rel: { source: string; target: string; type: string; scope?: string; segmentIds: string[] },
    source: GraphInfoSymbol,
    target: GraphInfoSymbol,
    direction: 'in' | 'out',
    t: MapTranslator,
): GraphInfoRelation {
    const other = direction === 'out' ? target : source
    return {
        id: `${rel.type}:${rel.source}:${rel.target}:${direction}`,
        type: rel.type,
        direction,
        from: source.name || rel.source,
        to: target.name || rel.target,
        fromId: rel.source,
        toId: rel.target,
        otherId: other.id,
        otherName: other.name,
        otherKind: other.kind,
        scope: rel.scope,
        pathSegmentCount: rel.segmentIds.length,
        explanation: relationExplanation(t, rel.type, direction),
    }
}

function fallbackInfoFile(fileId: string, name: string, packageId: string, color?: string): GraphInfoFile {
    return { id: fileId, name: name || baseNameClient(fileId), packageId, color, symbolCount: 0, loc: 0, symbols: [] }
}

function fallbackInfoPackage(pkg: string, islandId: string, props: Record<string, unknown> | undefined): GraphInfoPackage {
    return {
        id: pkg,
        title: pkg,
        islandId,
        islandCount: numProp(props, 'islandCount', 1),
        fileCount: numProp(props, 'fileCount', 0),
        spread: numProp(props, 'spread', 0),
        color: strProp(props, 'color'),
        files: [],
    }
}

function strProp(props: Record<string, unknown> | undefined, key: string): string {
    const v = props?.[key]
    return typeof v === 'string' ? v : v == null ? '' : String(v)
}

function numProp(props: Record<string, unknown> | undefined, key: string, fallback: number): number {
    const v = props?.[key]
    if (typeof v === 'number' && Number.isFinite(v)) return v
    const n = Number(v)
    return Number.isFinite(n) ? n : fallback
}

function optionalNumProp(props: Record<string, unknown> | undefined, key: string): number | undefined {
    const v = props?.[key]
    if (typeof v === 'number' && Number.isFinite(v)) return v
    const n = Number(v)
    return Number.isFinite(n) ? n : undefined
}

function boolProp(props: Record<string, unknown> | undefined, key: string): boolean {
    return props?.[key] === true || props?.[key] === 'true'
}

function stringListProp(props: Record<string, unknown> | undefined, key: string): string[] {
    const v = props?.[key]
    if (!Array.isArray(v)) return []
    return v.map((x) => String(x)).filter(Boolean)
}

function baseNameClient(path: string): string {
    const parts = path.split(/[\\/]/).filter(Boolean)
    return parts[parts.length - 1] || path
}

// gatherSubgraph：纯索引查找构造"源 + 一跳邻居（带 relType/方向）"。入边(s→源)=谁指向它；出边(源→t)=它指向谁。
function gatherSubgraph(index: GraphIndex, symId: string): FocusGraph | null {
    const src = index.nodeIndex.get(symId)
    if (!src) return null
    const order = (rel: string) => (rel === 'CALLS' ? 0 : rel === 'RETURNS' ? 1 : rel === 'IMPLEMENTS' ? 2 : 3)
    const toN = (x: GraphRelation): FocusNeighbor => {
        const m = index.nodeIndex.get(x.id)
        return { id: x.id, rel: x.rel, name: m?.name || x.id, kind: m?.kind || '' }
    }
    const sortN = (a: FocusNeighbor, b: FocusNeighbor) => order(a.rel) - order(b.rel) || a.name.localeCompare(b.name)
    return {
        source: { id: symId, name: src.name, kind: src.kind },
        incoming: (index.inAdj.get(symId) ?? []).map(toN).sort(sortN),
        outgoing: (index.outAdj.get(symId) ?? []).map(toN).sort(sortN),
    }
}


// ── 地图内搜索（task 202607042257-map-redesign）────────────────────────────
interface MapSearchItem {
    kind: string
    label: string
    sub: string
    center: [number, number]
    zoom: number
    symbolId?: string
}

// 左上角搜索框：本地索引（包/文件/符号），选中飞行定位；符号命中顺带高亮。
// 键盘等价说明：canvas 要素本身不可 Tab，键盘用户用本框（输入→Tab→Enter）完成定位。
function MapSearch({ indexRef, onPick, t }: { indexRef: { current: MapSearchItem[] }; onPick: (item: MapSearchItem) => void; t: MapTranslator }) {
    const [query, setQuery] = useState('')
    const [open, setOpen] = useState(false)
    const trimmed = query.trim().toLowerCase()
    const hits = trimmed.length >= 2
        ? indexRef.current.filter((item) => item.label.toLowerCase().includes(trimmed) || item.sub.toLowerCase().includes(trimmed)).slice(0, 8)
        : []
    return (
        <div className="absolute left-4 top-4 w-[260px]" style={{ zIndex: MAP_Z_INDEX.search }}>
            <input
                value={query}
                onChange={(event) => { setQuery(event.target.value); setOpen(true) }}
                onFocus={() => setOpen(true)}
                placeholder={t('search.placeholder')}
                aria-label={t('search.ariaLabel')}
                className="h-8 w-full rounded-lg border border-gray-200 bg-white/95 px-3 text-xs shadow-sm outline-none placeholder:text-gray-400 focus:border-gray-400"
                data-testid="map-search-input"
            />
            <p className="mt-1 text-[10px] leading-4 text-gray-400">{t('search.keyboardHint')}</p>
            {open && hits.length > 0 && (
                <div className="mt-1 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg">
                    {hits.map((item, index) => (
                        <button
                            key={`${item.kind}-${item.label}-${index}`}
                            type="button"
                            onClick={() => { onPick(item); setOpen(false); setQuery('') }}
                            className="flex w-full items-center gap-2 border-b border-gray-100 px-2.5 py-1.5 text-left text-xs last:border-0 hover:bg-gray-50"
                        >
                            <span className="shrink-0 rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500">{item.kind}</span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-gray-800">{item.label}</span>
                                {item.sub ? <span className="block truncate text-[10px] text-gray-400">{item.sub}</span> : null}
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}


// ── 动态连线图例（task 202607042257-map-redesign 批2/3）────────────────────
// 只列当前数据真实存在的关系 + 加权计数；点击 = 图层开关；含流量阈值与热力模式。
function EdgeLegend({ relCounts, disabled, onToggle, flowMin, onFlowMin, heatMode, onHeatMode, t }: {
    relCounts: Array<{ rel: string; count: number }>
    disabled: Set<string>
    onToggle: (rel: string) => void
    flowMin: number
    onFlowMin: (value: number) => void
    heatMode: boolean
    onHeatMode: (value: boolean) => void
    t: MapTranslator
}) {
    const [open, setOpen] = useState(true)
    return (
        <div className="pointer-events-auto absolute bottom-4 right-4 w-[210px] rounded-lg border border-gray-200 bg-white/92 px-3 py-2 text-[11px] text-gray-600 shadow-sm backdrop-blur-sm" style={{ zIndex: MAP_Z_INDEX.legend }} data-testid="map-edge-legend">
            <button className="flex w-full items-center justify-between gap-3 font-semibold text-gray-700" onClick={() => setOpen((value) => !value)}>
                <span>{t('legend.title')}</span>
                <span>{open ? '−' : '+'}</span>
            </button>
            {open && (
                <div className="mt-1.5 space-y-1">
                    {relCounts.length === 0 ? <p className="text-gray-400">{t('legend.empty')}</p> : null}
                    {relCounts.map(({ rel, count }) => (
                        <button
                            key={rel}
                            type="button"
                            onClick={() => onToggle(rel)}
                            className={`flex w-full items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-gray-50 ${disabled.has(rel) ? 'opacity-40' : ''}`}
                            title={t('legend.toggleHint')}
                        >
                            <span className="h-[3px] w-5 rounded-full" style={{ background: focusEdgeColor(rel, true) }} />
                            <span className="flex-1 truncate">{rel}</span>
                            <span className="font-mono text-[10px] text-gray-400">{count}</span>
                        </button>
                    ))}
                    <div className="flex items-center gap-1.5 border-t border-gray-100 pt-1.5">
                        <span className="shrink-0 text-[10px] text-gray-400">{t('legend.flowMin', { min: flowMin })}</span>
                        <input type="range" min={1} max={10} value={flowMin} onChange={(event) => onFlowMin(Number(event.target.value))} className="h-1 min-w-0 flex-1 accent-gray-700" />
                    </div>
                    <button
                        type="button"
                        onClick={() => onHeatMode(!heatMode)}
                        className={`w-full rounded border px-1.5 py-1 text-[11px] ${heatMode ? 'border-orange-300 bg-orange-50 text-orange-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                        data-testid="map-heat-toggle"
                    >
                        {heatMode ? t('legend.heatOn') : t('legend.heatOff')}
                    </button>
                    <div className="border-t border-gray-100 pt-1.5">
                        {KIND_LEGEND.map((item) => (
                            <span key={item.letter} className="mr-2 inline-flex items-center gap-1">
                                <span className="inline-block h-2 w-2 rounded-full" style={{ background: item.color }} />
                                <span className="text-[10px]">{t(`legend.kind.${item.letter}`)}</span>
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
