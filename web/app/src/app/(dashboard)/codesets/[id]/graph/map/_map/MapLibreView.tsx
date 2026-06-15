'use client'

// MapLibre 真地图渲染（ADR 0023 修订三 / M2）。只读后端 GeoJSON（固化布局投影 lng/lat），
// 用开源地图引擎 MapLibre GL JS 渲染——缩放/平移/标签碰撞/LOD 全部引擎免费提供，不自研。
// 取代旧 deck.gl + protobuf 瓦片渲染路径。亮色基调（硬性 UI 原则）。

import { useEffect, useRef, useState } from 'react'
import { Map as MapLibreMap, NavigationControl, Popup, type ExpressionSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

import { fetchMapGeoJSON, MapNotReadyError, type MapGeoJSON } from './lib/geojsonApi'
import { baseStyle, buildLayers, BUNDLE_LEGEND, KIND_LEGEND, REL_EDGE_COLORS, SOURCE_ID } from './lib/style'
import { FocusSubgraph, type FocusGraph, type FocusNeighbor } from './FocusSubgraph'

type Status = 'loading' | 'ready' | 'empty' | 'error'

// 选中包信息（点色块弹分散度/内聚面板用）。islandId = 点中的那座岛（差异化高亮用）。
type SelectedPkg = { id: string; islandId: string; label: string; islands: number; spread: number; files: number }

// Crumb：视口中心所在的 包/文件/类 面包屑（深缩进类楼时类名会出屏，靠它常驻指示"我在哪"）。
type Crumb = { pkg?: string; file?: string; cls?: string }

interface Props {
    projectId: string
}

export default function MapLibreView({ projectId }: Props) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const mapRef = useRef<MapLibreMap | null>(null)
    const focusApiRef = useRef<{ focusById: (id: string) => void; clear: () => void; clearAll: () => void } | null>(null)
    const [status, setStatus] = useState<Status>('loading')
    const [errMsg, setErrMsg] = useState('')
    const [focus, setFocus] = useState<FocusGraph | null>(null)
    const [selPkg, setSelPkg] = useState<SelectedPkg | null>(null)
    // 统一选中态：null / 'symbol'(房间 focus) / 'package'(色块包高亮) 三者互斥，驱动单一清除入口。
    const [selKind, setSelKind] = useState<'symbol' | 'package' | null>(null)
    const [crumb, setCrumb] = useState<Crumb | null>(null) // 面包屑：视口中心所在 包/文件/类
    const clearAllRef = useRef<(() => void) | null>(null)
    const fitAllRef = useRef<(() => void) | null>(null)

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
                    registerKindIcons(map) // 每类元素的量身 logo（room-label 的 icon-image 用），须在 buildLayers 前注册
                    const api = wireInteractions(map, setFocus, buildGraphIndex(data), setSelPkg, setSelKind)
                    focusApiRef.current = api
                    clearAllRef.current = api.clearAll
                    map.on('moveend', () => updateCrumb(map, setCrumb)) // 面包屑：视口中心所在 包/文件/类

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
                        fitAllRef.current = () => {
                            const c = map.cameraForBounds(bbox, { padding: 16 })
                            if (c) map.easeTo({ ...c, zoom: (c.zoom ?? 4) + DEFAULT_ZOOM_BOOST, duration: 600 })
                        }
                        for (const layer of buildLayers(Math.round(fitZoom))) {
                            map.addLayer(layer)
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
                    setErrMsg(e instanceof Error ? e.message : String(e))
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
    }, [projectId])

    // ESC 清除选中（方案 B）：统一清除入口的键盘快捷键，任何缩放都够得着。
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') clearAllRef.current?.()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    return (
        <div className="relative flex h-full min-h-0 w-full flex-1 flex-col bg-slate-50">
            <div ref={containerRef} className="min-h-0 w-full flex-1" />
            {status === 'ready' && <Legend />}
            {status === 'ready' && crumb && <Breadcrumb crumb={crumb} />}
            {status === 'ready' && (
                <TopControls
                    showClear={selKind !== null}
                    onClear={() => clearAllRef.current?.()}
                    onFit={() => fitAllRef.current?.()}
                />
            )}
            {selPkg && <PackagePanel pkg={selPkg} onClose={() => clearAllRef.current?.()} />}
            {focus && (
                <FocusSubgraph
                    graph={focus}
                    onClose={() => clearAllRef.current?.()}
                    onPick={(id) => focusApiRef.current?.focusById(id)}
                />
            )}
            {status === 'loading' && (
                <Overlay>
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-slate-500" />
                </Overlay>
            )}
            {status === 'empty' && (
                <Overlay>
                    <div className="max-w-sm text-center text-sm text-slate-500">
                        地图尚未生成。请先在图谱页重建布局（layout rebuild），完成后刷新本页。
                    </div>
                </Overlay>
            )}
            {status === 'error' && (
                <Overlay>
                    <div className="max-w-sm text-center text-sm text-rose-600">地图加载失败：{errMsg}</div>
                </Overlay>
            )}
        </div>
    )
}

function Overlay({ children }: { children: React.ReactNode }) {
    return (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-50/60">
            {children}
        </div>
    )
}

// PackagePanel：点色块后弹出的包信息面板（左上角）——文件数 + 岛屿数 + 分散度 + 内聚判定。
// 分散度 = 该包文件在调用图布局里铺开的跨度（散得越开=功能越分散=内聚越低，架构信号）。
function PackagePanel({ pkg, onClose }: { pkg: SelectedPkg; onClose: () => void }) {
    const pct = Math.round(pkg.spread * 100)
    let verdict = '内聚好 · 文件抱团'
    let color = '#16a34a' // green
    if (pkg.spread >= 0.45) {
        verdict = '功能分散 · 内聚低'
        color = '#dc2626' // red
    } else if (pkg.spread >= 0.18) {
        verdict = '中等内聚'
        color = '#d97706' // amber
    }
    return (
        <div className="pointer-events-auto absolute left-4 top-4 z-10 w-64 rounded-lg border border-slate-200 bg-white/95 px-4 py-3 text-sm shadow-md backdrop-blur-sm">
            <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-slate-800">{pkg.label}</div>
                <button className="-mr-1 -mt-1 rounded px-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" onClick={onClose}>
                    ✕
                </button>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <div>
                    <div className="text-lg font-semibold text-slate-700">{pkg.files}</div>
                    <div className="text-[10px] text-slate-400">文件</div>
                </div>
                <div>
                    <div className="text-lg font-semibold text-slate-700">{pkg.islands}</div>
                    <div className="text-[10px] text-slate-400">色块岛屿</div>
                </div>
                <div>
                    <div className="text-lg font-semibold" style={{ color }}>{pct}%</div>
                    <div className="text-[10px] text-slate-400">分散度</div>
                </div>
            </div>
            <div className="mt-2 rounded px-2 py-1 text-center text-xs font-medium" style={{ background: color + '1a', color }}>
                {verdict}
            </div>
            <div className="mt-2 text-[11px] leading-snug text-slate-500">
                高亮的色块是该包文件所在位置。散得越开 → 文件越少互调、功能越分散；抱成一团 → 内聚越好。
            </div>
        </div>
    )
}

// Legend：读懂地图色编码——关系边色（捆绑走廊）+ 节点类型描边色（卡片）。右下角浮层、亮色清爽、
// 默认 pointer-events-none 不挡交互；可折叠（默认展开）。
function Legend() {
    const [open, setOpen] = useState(true)
    return (
        <div className="pointer-events-auto absolute bottom-4 right-4 z-10 rounded-lg border border-slate-200 bg-white/90 px-3 py-2 text-[11px] text-slate-600 shadow-sm backdrop-blur-sm">
            <button
                className="flex w-full items-center justify-between gap-3 font-semibold text-slate-700"
                onClick={() => setOpen((v) => !v)}
            >
                <span>图例</span>
                <span className="text-slate-400">{open ? '–' : '+'}</span>
            </button>
            {open && (
                <div className="mt-2 space-y-2">
                    <div>
                        <div className="mb-1 text-[10px] uppercase tracking-wide text-slate-400">关系走廊</div>
                        {BUNDLE_LEGEND.map((it) => (
                            <div key={it.label} className="flex items-center gap-2 py-0.5">
                                <span className="h-[3px] w-5 rounded-full" style={{ background: it.color }} />
                                <span>{it.label}</span>
                            </div>
                        ))}
                    </div>
                    <div>
                        <div className="mb-1 text-[10px] uppercase tracking-wide text-slate-400">节点类型</div>
                        {KIND_LEGEND.map((it) => (
                            <div key={it.label} className="flex items-center gap-2 py-0.5">
                                <span className="h-3 w-3 rounded-sm border-2" style={{ borderColor: it.color }} />
                                <span>{it.label}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}

// TopControls：右上角控制簇。"清除高亮"(方案 A，仅有选中态时显，与缩放无关永远够得着)+
// "适应全图"(镜头回默认全景，与清除解耦)。统一清除入口的可见落点，配合 ESC/点背景/再点取消。
function TopControls({ showClear, onClear, onFit }: { showClear: boolean; onClear: () => void; onFit: () => void }) {
    return (
        <div className="pointer-events-none absolute right-4 top-4 z-20 flex flex-col items-end gap-2">
            {showClear && (
                <button
                    onClick={onClear}
                    className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-sm font-medium text-slate-700 shadow-md backdrop-blur-sm hover:bg-slate-50"
                >
                    <span className="text-slate-400">✕</span>
                    清除高亮
                    <span className="ml-1 rounded bg-slate-100 px-1 py-0.5 text-[10px] font-normal text-slate-400">Esc</span>
                </button>
            )}
            <button
                onClick={onFit}
                title="适应全图"
                className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/90 px-3 py-1.5 text-sm font-medium text-slate-600 shadow-sm backdrop-blur-sm hover:bg-slate-50"
            >
                <span className="text-slate-400">⤢</span>
                适应全图
            </button>
        </div>
    )
}

// registerKindIcons：运行时用 canvas 给每类元素画一个"量身 logo"（形状+颜色），map.addImage 注册，
// 供 room-label 的 icon-image 取用。须在 buildLayers 前调用。形状：函数=圆 / 方法=菱形 / 结构体=方 /
// 接口=空心环 / 类型=三角 / 常量=六边形 / 变量=空心方；颜色对齐 kind 配色。
function registerKindIcons(map: MapLibreMap) {
    const S = 36
    const c = S / 2
    const r = S * 0.3
    const add = (name: string, draw: (x: CanvasRenderingContext2D) => void) => {
        if (map.hasImage(name)) return
        const cnv = document.createElement('canvas')
        cnv.width = S
        cnv.height = S
        const x = cnv.getContext('2d')
        if (!x) return
        x.clearRect(0, 0, S, S)
        x.lineWidth = 3.5
        x.lineJoin = 'round'
        draw(x)
        map.addImage(name, x.getImageData(0, 0, S, S), { pixelRatio: 2 })
    }
    const BLUE = '#3b82f6'
    const GREEN = '#22c55e'
    const VIOLET = '#8b5cf6'
    const AMBER = '#f59e0b'
    add('sym-func', (x) => { x.fillStyle = BLUE; x.beginPath(); x.arc(c, c, r, 0, Math.PI * 2); x.fill() })
    add('sym-method', (x) => { x.fillStyle = GREEN; x.beginPath(); x.moveTo(c, c - r); x.lineTo(c + r, c); x.lineTo(c, c + r); x.lineTo(c - r, c); x.closePath(); x.fill() })
    add('sym-struct', (x) => { x.fillStyle = VIOLET; x.fillRect(c - r, c - r, 2 * r, 2 * r) })
    add('sym-interface', (x) => { x.strokeStyle = VIOLET; x.beginPath(); x.arc(c, c, r, 0, Math.PI * 2); x.stroke() })
    add('sym-type', (x) => { x.fillStyle = VIOLET; x.beginPath(); x.moveTo(c, c - r); x.lineTo(c + r, c + r); x.lineTo(c - r, c + r); x.closePath(); x.fill() })
    add('sym-const', (x) => { x.fillStyle = AMBER; x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; const px = c + r * Math.cos(a); const py = c + r * Math.sin(a); if (i) x.lineTo(px, py); else x.moveTo(px, py) } x.closePath(); x.fill() })
    add('sym-var', (x) => { x.strokeStyle = AMBER; x.strokeRect(c - r, c - r, 2 * r, 2 * r) })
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
        feats = map.queryRenderedFeatures(center, { layers: ['container-fill', 'building-fill', 'district-fill'] })
    } catch {
        return
    }
    const crumb: Crumb = {}
    for (const f of feats) {
        const p = f.properties || {}
        if (p.kind === 'container' && !crumb.cls) crumb.cls = String(p.name ?? '')
        else if (p.kind === 'building' && !crumb.file) crumb.file = String(p.name ?? '')
        else if (p.kind === 'district' && !crumb.pkg) crumb.pkg = String(p.label ?? '')
    }
    setCrumb(crumb.pkg || crumb.file || crumb.cls ? crumb : null)
}

// Breadcrumb：左上角常驻"包 / 文件 / 类"路径（深缩进类时类名出屏，靠它知道身处何处）。
function Breadcrumb({ crumb }: { crumb: Crumb }) {
    const parts = [crumb.pkg, crumb.file, crumb.cls].filter(Boolean) as string[]
    if (parts.length === 0) return null
    return (
        <div className="pointer-events-none absolute left-1/2 top-4 z-10 -translate-x-1/2 rounded-lg border border-slate-200 bg-white/90 px-3 py-1 text-xs text-slate-500 shadow-sm backdrop-blur-sm">
            {parts.map((p, i) => (
                <span key={i}>
                    {i > 0 && <span className="mx-1 text-slate-300">/</span>}
                    <span className={i === parts.length - 1 ? 'font-semibold text-slate-700' : ''}>{p}</span>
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

// 点击追踪高亮（round-3）：聚焦层默认 filter（匹配空）。
const NO_FOCUS_EDGE = ['==', ['get', 'kind'], '__nofocus__'] as unknown as ExpressionSpecification
const NO_FOCUS_NODE = ['==', ['get', 'symbolId'], '__nofocus__'] as unknown as ExpressionSpecification

// wireInteractions：hover 指针 + 点击房间 → 地理高亮（背景上下文）+ 弹出紧凑焦点子图覆盖层；
// 点楼弹文件 popup；点空白复位。返回 {focusById, clear} 供覆盖层内点击邻居卡片再聚焦/关闭。
function wireInteractions(
    map: MapLibreMap,
    setFocus: (g: FocusGraph | null) => void,
    index: GraphIndex,
    setSelPkg: (p: SelectedPkg | null) => void,
    setSelKind: (k: 'symbol' | 'package' | null) => void,
) {
    // 统一选中态（互斥）：当前选中的是哪个符号/哪座岛，供"再点取消"(D) 与互斥切换判定。
    let curSel: { kind: 'symbol' | 'package'; id: string } | null = null
    for (const layer of ['room-fill', 'container-fill', 'building-fill', 'district-fill']) {
        map.on('mouseenter', layer, () => {
            map.getCanvas().style.cursor = 'pointer'
        })
        map.on('mouseleave', layer, () => {
            map.getCanvas().style.cursor = ''
        })
    }

    // 焦点态背景压暗（Codex P1：非相关背景 desaturate，让焦点子图浮起）。聚焦时存原 paint、设暗值；
    // 复位时还原。layer 只建一次（fitWhenSized 有 fitted 守卫），故 setPaintProperty 状态稳定。
    const DIM: Array<[string, string, number]> = [
        ['district-fill', 'fill-opacity', 0.03],
        ['room-fill', 'fill-opacity', 0.1],
        ['room-outline', 'line-opacity', 0.12],
        ['container-fill', 'fill-opacity', 0.06],
        ['container-outline', 'line-opacity', 0.12],
        ['container-label', 'text-opacity', 0],
        ['building-fill', 'fill-opacity', 0.45],
        ['room-label', 'text-opacity', 0],
        ['room-label', 'icon-opacity', 0],
        ['road-call', 'line-opacity', 0.05],
        ['road-bundle-intra', 'line-opacity', 0.06],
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
        map.setFilter('road-call-focus', NO_FOCUS_EDGE)
        map.setFilter('road-call-focus-arrow', NO_FOCUS_EDGE)
        map.setFilter('room-focus-outline', NO_FOCUS_NODE)
        map.setFilter('room-focus-source', NO_FOCUS_NODE)
        map.setFilter('room-focus-fill', NO_FOCUS_NODE)
        map.setFilter('room-focus-label', NO_FOCUS_NODE)
        restoreBackground()
    }
    const focusSymbol = (symId: string) => {
        // 点击追踪：亮该节点的全部关系边（CALLS/RETURNS/IMPLEMENTS/EMBEDS），不止调用——叶子函数
        // 没有内部调用，仍可能返回内部类型/实现接口，让"点任一节点都有邻域可看"。
        const edgeFilter = [
            'all',
            ['==', ['get', 'kind'], 'relEdge'],
            ['any', ['==', ['get', 'source'], symId], ['==', ['get', 'target'], symId]],
        ] as unknown as ExpressionSpecification
        // 分色：CALLS 按方向（出边/被调=橙、入边/调用方=蓝）；其余关系类型各一色（对标设计图带标签连线）。
        const relColor = [
            'case',
            ['==', ['get', 'relType'], 'CALLS'],
            ['case', ['==', ['get', 'source'], symId], REL_EDGE_COLORS.CALLS_OUT, REL_EDGE_COLORS.CALLS_IN],
            ['==', ['get', 'relType'], 'RETURNS'],
            REL_EDGE_COLORS.RETURNS,
            ['==', ['get', 'relType'], 'IMPLEMENTS'],
            REL_EDGE_COLORS.IMPLEMENTS,
            ['==', ['get', 'relType'], 'EMBEDS'],
            REL_EDGE_COLORS.EMBEDS,
            REL_EDGE_COLORS.OTHER,
        ] as unknown as ExpressionSpecification
        map.setFilter('road-call-focus', edgeFilter)
        map.setFilter('road-call-focus-arrow', edgeFilter)
        map.setPaintProperty('road-call-focus', 'line-color', relColor)
        map.setPaintProperty('road-call-focus-arrow', 'text-color', relColor)
        // 连通函数（另一端，不含源）描次级边；源函数单独醒目描边。按关系类型 + 方向分别计数
        // （出 = 该节点为 source、入 = 为 target）——接口被点时要数"被实现"，类型被点要数"被返回"。
        const others = new Set<string>()
        const seenEdge = new Set<string>()
        const counts = {
            callers: 0, // 入：谁调它
            callees: 0, // 出：它调谁
            returns: 0, // 出：它返回的类型
            returnedBy: 0, // 入：谁返回它（点到类型时）
            implements: 0, // 出：它实现的接口（点到 struct）
            implementedBy: 0, // 入：谁实现它（点到 interface）
            embeds: 0, // 出：它内嵌的类型
            embeddedBy: 0, // 入：谁内嵌它
        }
        for (const e of map.querySourceFeatures(SOURCE_ID, { filter: edgeFilter })) {
            const s = e.properties?.source ? String(e.properties.source) : ''
            const t = e.properties?.target ? String(e.properties.target) : ''
            const rel = e.properties?.relType ? String(e.properties.relType) : ''
            const key = rel + '|' + s + '|' + t
            if (!seenEdge.has(key)) {
                seenEdge.add(key)
                const isOut = s === symId && !!t
                const isIn = t === symId && !!s
                if (rel === 'CALLS') {
                    if (isOut) counts.callees++
                    if (isIn) counts.callers++
                } else if (rel === 'RETURNS') {
                    if (isOut) counts.returns++
                    if (isIn) counts.returnedBy++
                } else if (rel === 'IMPLEMENTS') {
                    if (isOut) counts.implements++
                    if (isIn) counts.implementedBy++
                } else if (rel === 'EMBEDS') {
                    if (isOut) counts.embeds++
                    if (isIn) counts.embeddedBy++
                }
            }
            if (s && s !== symId) others.add(s)
            if (t && t !== symId) others.add(t)
        }
        map.setFilter('room-focus-source', [
            'all',
            ['==', ['get', 'kind'], 'room'],
            ['==', ['get', 'symbolId'], symId],
        ] as unknown as ExpressionSpecification)
        map.setFilter('room-focus-outline', [
            'all',
            ['==', ['get', 'kind'], 'room'],
            ['in', ['get', 'symbolId'], ['literal', Array.from(others)]],
        ] as unknown as ExpressionSpecification)
        // 焦点子图：源 + 一跳邻居的卡片底 + 名字 at-any-zoom。
        const focusIds = [symId, ...Array.from(others)]
        const focusNodeFilter = [
            'all',
            ['==', ['get', 'kind'], 'room'],
            ['in', ['get', 'symbolId'], ['literal', focusIds]],
        ] as unknown as ExpressionSpecification
        map.setFilter('room-focus-fill', focusNodeFilter)
        // 焦点标签走 roomLabel **点**（与 room-label 同源，避免大卡片多瓦片重复）。
        map.setFilter('room-focus-label', [
            'all',
            ['==', ['get', 'kind'], 'roomLabel'],
            ['in', ['get', 'symbolId'], ['literal', focusIds]],
        ] as unknown as ExpressionSpecification)
        map.setPaintProperty('room-focus-label', 'text-color', [
            'case',
            ['==', ['get', 'symbolId'], symId],
            '#ea580c',
            '#1e293b',
        ] as unknown as ExpressionSpecification)
        // 背景压暗，焦点子图浮起。
        dimBackground()
        return counts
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
        setSelPkg(info)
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
        setSelPkg(null)
    }

    // ── 统一清除入口（A 按钮 / B ESC / C 点背景 / D 再点 都走 clearAll）。清符号 focus + 包高亮 + 选中态。
    // 仅解除高亮/压暗，镜头不动（"适应全图"按钮另管镜头复位，两者解耦）。
    const clearAll = () => {
        clear()
        clearPackage()
        curSel = null
        setSelKind(null)
    }

    // 房间（方法/函数/常量…）与容器楼（类/结构体/接口）：点 → 符号 focus（地理高亮 + 关系边 + 压暗背景）。
    // **焦点子图覆盖层已下线**（用户决定：关系直接画地图上、不跳出遮蔽全局）；focusById 作 dormant 接口保留。
    const selectSymbol = (symId: string) => {
        if (!symId) return
        if (curSel?.kind === 'symbol' && curSel.id === symId) {
            clearAll() // D：再点同一块 = 取消
            return
        }
        clearPackage() // 互斥：先清包高亮（两套选择只存其一）
        focusSymbol(symId)
        curSel = { kind: 'symbol', id: symId }
        setSelKind('symbol')
    }
    map.on('click', 'room-fill', (e) => {
        const f = e.features?.[0]
        if (f) selectSymbol(String(f.properties?.symbolId ?? ''))
    })
    // 容器楼（类/结构体）：点楼的标题条/边墙（成员卡片之外的部分）→ 聚焦该类型。
    map.on('click', 'container-fill', (e) => {
        // 点到楼内方法卡片时让 room-fill 处理（聚焦方法，不抢成楼）。
        if (map.queryRenderedFeatures(e.point, { layers: ['room-fill'] }).length > 0) return
        const f = e.features?.[0]
        if (f) selectSymbol(String(f.properties?.symbolId ?? ''))
    })
    map.on('click', 'building-fill', (e) => {
        // 点到房间/容器楼时不再重复弹楼 popup（消除双 popup）。
        if (map.queryRenderedFeatures(e.point, { layers: ['room-fill', 'container-fill'] }).length > 0) return
        if (curSel?.kind === 'symbol') {
            clearAll() // C：符号焦点态点楼缝 = 退出焦点（不弹 popup）
            return
        }
        const f = e.features?.[0]
        if (!f) return
        const name = String(f.properties?.name ?? '')
        const pkg = String(f.properties?.packageId ?? '')
        const html = `<div style="font:12px/1.4 system-ui,sans-serif;color:#0f172a">
            <div style="font-weight:600">${escapeHtml(name)}</div>
            ${pkg ? `<div style="color:#64748b;margin-top:2px">${escapeHtml(pkg)}</div>` : ''}
        </div>`
        new Popup({ closeButton: true, closeOnClick: true, maxWidth: '280px' })
            .setLngLat(e.lngLat)
            .setHTML(html)
            .addTo(map)
    })
    map.on('click', 'district-fill', (e) => {
        // 深景点房间/容器楼/楼时不抢（territory 在底层）。
        if (map.queryRenderedFeatures(e.point, { layers: ['room-fill', 'container-fill', 'building-fill'] }).length > 0) return
        const f = e.features?.[0]
        if (!f) return
        // C：符号焦点态点色域 = 退出焦点（先清，不顺手选包）；要选包得再点一次。
        if (curSel?.kind === 'symbol') {
            clearAll()
            return
        }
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
        curSel = { kind: 'package', id: islandId }
        setSelKind('package')
    })

    // C：点真空白（未命中房间/容器/楼/色块 = 海洋）→ 统一清除。
    map.on('click', (e) => {
        const hits = map.queryRenderedFeatures(e.point, { layers: ['room-fill', 'container-fill', 'building-fill', 'district-fill'] })
        if (hits.length === 0) clearAll()
    })

    return { focusById, clear, clearPackage, clearAll }
}

// GraphIndex：从完整 geojson 一次性建的"节点名/类型索引 + 出/入边邻接表"。**不用 querySourceFeatures**
// （那只返回当前已加载瓦片内的要素，远邻居拿不到名字 → 退化成显 id）；用全量索引保证任意位置邻居都解析到名。
type GraphIndex = {
    nodeIndex: Map<string, { name: string; kind: string }>
    outAdj: Map<string, Array<{ id: string; rel: string }>>
    inAdj: Map<string, Array<{ id: string; rel: string }>>
}

function buildGraphIndex(data: MapGeoJSON): GraphIndex {
    const nodeIndex = new Map<string, { name: string; kind: string }>()
    const outAdj = new Map<string, Array<{ id: string; rel: string }>>()
    const inAdj = new Map<string, Array<{ id: string; rel: string }>>()
    const seen = new Set<string>()
    for (const f of data.features) {
        const p = (f as { properties?: Record<string, unknown> }).properties
        if (!p) continue
        if (p.kind === 'room') {
            const id = String(p.symbolId ?? '')
            if (id && !nodeIndex.has(id)) nodeIndex.set(id, { name: String(p.name ?? ''), kind: String(p.symbolKind ?? '') })
        } else if (p.kind === 'relEdge') {
            const s = String(p.source ?? '')
            const t = String(p.target ?? '')
            const rel = String(p.relType ?? '')
            if (!s || !t) continue
            const key = rel + '|' + s + '|' + t
            if (seen.has(key)) continue
            seen.add(key)
            if (!outAdj.has(s)) outAdj.set(s, [])
            outAdj.get(s)!.push({ id: t, rel })
            if (!inAdj.has(t)) inAdj.set(t, [])
            inAdj.get(t)!.push({ id: s, rel })
        }
    }
    return { nodeIndex, outAdj, inAdj }
}

// gatherSubgraph：纯索引查找构造"源 + 一跳邻居（带 relType/方向）"。入边(s→源)=谁指向它；出边(源→t)=它指向谁。
function gatherSubgraph(index: GraphIndex, symId: string): FocusGraph | null {
    const src = index.nodeIndex.get(symId)
    if (!src) return null
    const order = (rel: string) => (rel === 'CALLS' ? 0 : rel === 'RETURNS' ? 1 : rel === 'IMPLEMENTS' ? 2 : 3)
    const toN = (x: { id: string; rel: string }): FocusNeighbor => {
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

function escapeHtml(s: string): string {
    return s.replace(/[&<>"']/g, (c) =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
    )
}
