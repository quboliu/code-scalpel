'use client'

// MapGraphView —— deck.gl 地图渲染器（S3：D2/D7/D8）。
// 与旧 graph 页面物理隔离：仅挂在新路由 /codesets/[id]/graph/map，旧页面零改动。
//
// 架构：
//   - manifest 永驻（低清社区色块 + 干道任何档常画 → 平移兜底永不空白）。
//   - 全局 LOD：相机 zoom → 文件街区屏幕像素宽 → 全视口统一档位（15% 滞回），换档 150ms 淡入。
//   - z2 瓦片：按视口可见 cell 批量取（≤256/请求），LRU 缓存，浏览器 HTTP 缓存吃 ETag，
//     按平移速度预取一圈。
//   - 渲染数据全走 typed array；层在 useMemo 内按数据版本构建，相机变化不重建层。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import DeckGL from '@deck.gl/react'
import { OrthographicView, LinearInterpolator, type OrthographicViewState } from '@deck.gl/core'
import type { Layer, PickingInfo } from '@deck.gl/core'

import { useFpsMeter } from './hooks/useFpsMeter'
import { fetchManifest, fetchTiles, MapNotReadyError } from './lib/mapApi'
import { TileCache } from './lib/tileCache'
import { visibleCells, prefetchRing, batchCells, type Cell } from './lib/cells'
import {
    LOD_Z1, LOD_Z2, pickLod, blockScreenPx, worldToScreenScale, estimateFileWorldWidth,
} from './lib/lod'
import { aggregateCards, aggregateEdges, edgesFromColumns, aggregateEdgeLabels } from './lib/aggregate'
import { buildContainerLayers, buildEdgeLayers, buildCardLayers, buildEdgeLabelLayers } from './lib/layers'
import type { MapManifest, DecodedTile, WorldBounds } from './lib/types'
import { LEVEL_FILE } from './lib/types'

// 从扁平多边形 [x0,y0,...] 算包围框（fly-to fit 用）。
function polyBounds(poly: Float64Array): WorldBounds {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (let i = 0; i < poly.length; i += 2) {
        if (poly[i] < minX) minX = poly[i]
        if (poly[i] > maxX) maxX = poly[i]
        if (poly[i + 1] < minY) minY = poly[i + 1]
        if (poly[i + 1] > maxY) maxY = poly[i + 1]
    }
    return { minX, minY, maxX, maxY }
}

const FADE_MS = 150
const FLYTO_MS = 600
const UPDATE_THROTTLE_MS = 90
const orthoView = new OrthographicView({ id: 'ortho', flipY: true })
const flyToInterpolator = new LinearInterpolator(['target', 'zoom'])

interface Props {
    projectId: string
}

type LoadStatus = 'loading' | 'ready' | 'not-ready' | 'error'

// 由 viewState + 视口尺寸算可见世界框（y 向下，flipY 视图）。
function viewWorldBounds(vs: OrthographicViewState, width: number, height: number): WorldBounds {
    const scale = worldToScreenScale(vs.zoom as number)
    const [cx, cy] = vs.target as number[]
    const halfW = width / 2 / scale
    const halfH = height / 2 / scale
    return { minX: cx - halfW, minY: cy - halfH, maxX: cx + halfW, maxY: cy + halfH }
}

// 把世界框 fit 进视口算 zoom（取宽高较紧约束，留 padding）。
function fitZoom(bounds: WorldBounds, width: number, height: number, pad = 0.9): number {
    const w = Math.max(1e-6, bounds.maxX - bounds.minX)
    const h = Math.max(1e-6, bounds.maxY - bounds.minY)
    const scale = Math.min((width * pad) / w, (height * pad) / h)
    return Math.log2(Math.max(1e-9, scale))
}

export default function MapGraphView({ projectId }: Props) {
    const containerRef = useRef<HTMLDivElement>(null)
    const [size, setSize] = useState({ width: 0, height: 0 })
    const [status, setStatus] = useState<LoadStatus>('loading')
    const [errMsg, setErrMsg] = useState('')
    const [manifest, setManifest] = useState<MapManifest | null>(null)
    const [viewState, setViewState] = useState<OrthographicViewState>({ target: [0, 0, 0], zoom: 0 })
    const [lod, setLod] = useState<number>(LOD_Z1)
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [visibleTiles, setVisibleTiles] = useState<DecodedTile[]>([])
    const [fadeOpacity, setFadeOpacity] = useState(0)
    const [fpsEnabled, setFpsEnabled] = useState(false)

    const cacheRef = useRef(new TileCache(2048))
    const lodRef = useRef(LOD_Z1)
    const refFileWidthRef = useRef(1)
    const lastTargetRef = useRef<[number, number]>([0, 0])
    const lastUpdateRef = useRef(0)
    const lastClickRef = useRef(0)
    const abortRef = useRef<AbortController | null>(null)

    const fps = useFpsMeter(fpsEnabled)

    // ?fps=1 初始 + Shift+F 切换。
    useEffect(() => {
        if (typeof window === 'undefined') return
        const params = new URLSearchParams(window.location.search)
        if (params.get('fps') === '1') setFpsEnabled(true)
        const onKey = (e: KeyboardEvent) => {
            if (e.shiftKey && (e.key === 'F' || e.key === 'f')) {
                e.preventDefault()
                setFpsEnabled((v) => !v)
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    // 容器尺寸跟踪。
    useEffect(() => {
        const el = containerRef.current
        if (!el) return
        const ro = new ResizeObserver(() => {
            setSize({ width: el.clientWidth, height: el.clientHeight })
        })
        ro.observe(el)
        setSize({ width: el.clientWidth, height: el.clientHeight })
        return () => ro.disconnect()
    }, [])

    // 拉 manifest。
    useEffect(() => {
        let cancelled = false
        setStatus('loading')
        fetchManifest(projectId)
            .then((m) => {
                if (cancelled) return
                refFileWidthRef.current = estimateFileWorldWidth(m)
                setManifest(m)
                setStatus('ready')
            })
            .catch((e) => {
                if (cancelled) return
                if (e instanceof MapNotReadyError) {
                    setStatus('not-ready')
                } else {
                    setErrMsg(String(e?.message ?? e))
                    setStatus('error')
                }
            })
        return () => {
            cancelled = true
        }
    }, [projectId])

    // manifest + size 就绪后设初始 fit 视图（仅一次，避免 resize 重置相机）。
    const fittedRef = useRef(false)
    useEffect(() => {
        if (fittedRef.current || !manifest || size.width === 0 || size.height === 0) return
        const b = manifest.bounds
        const zoom = fitZoom(b, size.width, size.height)
        const target: [number, number, number] = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, 0]
        lastTargetRef.current = [target[0], target[1]]
        fittedRef.current = true
        setViewState({ target, zoom, minZoom: zoom - 4, maxZoom: zoom + 18 } as OrthographicViewState)
    }, [manifest, size.width, size.height])

    // 换档淡入淡出动画（150ms）。
    useEffect(() => {
        let raf = 0
        const start = performance.now()
        const from = fadeOpacity
        const to = lod >= LOD_Z2 ? 1 : 0
        if (from === to) return
        const tick = (now: number) => {
            const t = Math.min(1, (now - start) / FADE_MS)
            setFadeOpacity(from + (to - from) * t)
            if (t < 1) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(raf)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lod])

    // 按当前视口取瓦片（节流），并刷新 visibleTiles。
    const refreshTiles = useCallback(
        async (vs: OrthographicViewState) => {
            if (!manifest || size.width === 0) return
            const grid = manifest.grids.get(LOD_Z2)
            if (!grid) return
            const vb = viewWorldBounds(vs, size.width, size.height)
            const vis = visibleCells(vb, grid)
            if (lodRef.current < LOD_Z2) {
                setVisibleTiles([])
                return
            }
            // 速度向量（世界坐标/次）。
            const [px, py] = lastTargetRef.current
            const [cx, cy] = vs.target as number[]
            const velocity = { x: cx - px, y: cy - py }
            const ring = prefetchRing(vis, grid, velocity)
            const wanted = [...vis, ...ring]

            // 收集需请求的缺失 cell。
            const missing: Cell[] = []
            for (const c of wanted) {
                if (cacheRef.current.markInflight(LOD_Z2, c.x, c.y)) missing.push(c)
            }
            // 立即用已缓存的可见 cell 刷新（未到的画低清兜底）。
            const present: DecodedTile[] = []
            for (const c of vis) {
                const t = cacheRef.current.get(LOD_Z2, c.x, c.y)
                if (t) present.push(t)
            }
            setVisibleTiles(present)

            if (missing.length === 0) return
            abortRef.current?.abort()
            const ac = new AbortController()
            abortRef.current = ac
            const batches = batchCells(missing, 256)
            try {
                await Promise.all(
                    batches.map(async (batch) => {
                        const res = await fetchTiles(projectId, LOD_Z2, batch, ac.signal)
                        for (const t of res.tiles) cacheRef.current.set(t)
                        // 请求里有但响应没回的 cell（空瓦片）也要清 inflight，避免反复请求。
                        for (const c of batch) cacheRef.current.clearInflight(LOD_Z2, c.x, c.y)
                    }),
                )
            } catch {
                for (const c of missing) cacheRef.current.clearInflight(LOD_Z2, c.x, c.y)
                return
            }
            // 刷新可见 tile。
            const next: DecodedTile[] = []
            for (const c of vis) {
                const t = cacheRef.current.get(LOD_Z2, c.x, c.y)
                if (t) next.push(t)
            }
            calibrateRefWidth(next)
            setVisibleTiles(next)
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [manifest, size.width, size.height, projectId],
    )

    // 用文件街区宽度中位数校准 refFileWidth（首屏估算 → 实测，让换档判定更准）。
    const calibrateRefWidth = useCallback((tiles: DecodedTile[]) => {
        const widths: number[] = []
        for (const t of tiles) {
            const lv = t.cards.level
            for (let i = 0; i < t.cards.w.length && widths.length < 200; i++) {
                if (lv[i] === LEVEL_FILE && t.cards.w[i] > 0) widths.push(t.cards.w[i])
            }
        }
        if (widths.length >= 8) {
            widths.sort((a, b) => a - b)
            const med = widths[Math.floor(widths.length / 2)]
            if (med > 0 && Number.isFinite(med)) refFileWidthRef.current = med
        }
    }, [])

    // 相机变化：更新 viewState、算 LOD（滞回）、节流取瓦片。
    const onViewStateChange = useCallback(
        ({ viewState: vs }: { viewState: OrthographicViewState }) => {
            setViewState(vs)
            const blockPx = blockScreenPx(refFileWidthRef.current, vs.zoom as number)
            const nextLod = pickLod(lodRef.current, blockPx, manifest?.thresholds ?? { z1MaxPx: 8, z2MinPx: 8, z2MaxPx: 40 })
            if (nextLod !== lodRef.current) {
                lodRef.current = nextLod
                setLod(nextLod)
            }
            const now = performance.now()
            if (now - lastUpdateRef.current >= UPDATE_THROTTLE_MS) {
                lastUpdateRef.current = now
                void refreshTiles(vs)
                lastTargetRef.current = [(vs.target as number[])[0], (vs.target as number[])[1]]
            }
        },
        [manifest, refreshTiles],
    )

    // lod 升到 z2 或 manifest 就绪时主动取一次。
    useEffect(() => {
        if (status !== 'ready') return
        void refreshTiles(viewState)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lod, status])

    // 点击：选中文件地块；空白取消；双击地块 fly-to fit。
    const onClick = useCallback(
        (info: PickingInfo) => {
            const now = performance.now()
            const isDouble = now - lastClickRef.current < 300
            lastClickRef.current = now

            const idx = info.index
            if (info.layer?.id === 'card-fill' && idx >= 0) {
                const cards = aggregateCards(visibleTiles)
                const id = cards.id[idx]
                if (isDouble && id) {
                    // fly-to fit 该卡片（纯相机动画 600ms）。
                    const b = polyBounds(cards.fillPoly[idx])
                    const zoom = fitZoom(b, size.width, size.height, 0.7)
                    setViewState((prev) => ({
                        ...prev,
                        target: [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, 0],
                        zoom,
                        transitionDuration: FLYTO_MS,
                        transitionInterpolator: flyToInterpolator,
                        transitionEasing: (t: number) => t * (2 - t),
                    } as OrthographicViewState))
                    return
                }
                setSelectedId(id ?? null)
                return
            }
            // 空白：取消选中。
            if (!info.object && idx < 0) setSelectedId(null)
        },
        [visibleTiles, size.width, size.height],
    )

    // 跨区干道（低清层）几何只随 manifest 变，单独 memo 避免平移时重算。
    const trunkEdges = useMemo(
        () => (manifest?.lowClarity ? edgesFromColumns(manifest.lowClarity.edgeColumns) : null),
        [manifest],
    )

    // 层构建：相机变化不进 deps，仅数据/档/选中/淡入变化时重建（三高）。
    // z 序（数组序，后者在上）：容器底块 → 干道 → 区内边 → 卡片阴影/白卡/文字 → 容器 tab → 边文案。
    const layers = useMemo<Layer[]>(() => {
        if (!manifest) return []
        const out: Layer[] = []
        out.push(...buildContainerLayers(manifest.lowClarity)) // 容器块 + tab（永驻）
        if (trunkEdges) out.push(...buildEdgeLayers({ edges: trunkEdges, fadeOpacity: 1, idPrefix: 'trunk' }))
        if (lod >= LOD_Z2 && fadeOpacity > 0) {
            const cards = aggregateCards(visibleTiles)
            const edges = aggregateEdges(visibleTiles)
            const edgeLabels = aggregateEdgeLabels(visibleTiles, lod)
            out.push(...buildEdgeLayers({ edges, fadeOpacity, idPrefix: 'z2' }))
            out.push(...buildCardLayers({ cards, selectedId, fadeOpacity }))
            out.push(...buildEdgeLabelLayers({ labels: edgeLabels, fadeOpacity }))
        }
        return out
    }, [manifest, trunkEdges, lod, visibleTiles, selectedId, fadeOpacity])

    return (
        <div ref={containerRef} className="relative h-full min-h-0 flex-1 bg-background">
            {status === 'loading' && <CenterNote text="地图加载中…" />}
            {status === 'not-ready' && <CenterNote text="该代码集尚未生成地图（请先完成分析与布局）。" />}
            {status === 'error' && <CenterNote text={`地图加载失败：${errMsg}`} />}

            {status === 'ready' && manifest && size.width > 0 && (
                <DeckGL
                    views={orthoView}
                    viewState={viewState}
                    controller={{ scrollZoom: true, dragPan: true, doubleClickZoom: false, inertia: true }}
                    onViewStateChange={onViewStateChange as any}
                    onClick={onClick}
                    layers={layers}
                    getCursor={({ isDragging }) => (isDragging ? 'grabbing' : 'default')}
                    style={{ position: 'absolute', top: '0', left: '0', right: '0', bottom: '0' }}
                />
            )}

            {fpsEnabled && status === 'ready' && manifest && (
                <FpsOverlay
                    fps={fps}
                    nodeCount={manifest.nodeCount}
                    fileCount={manifest.fileCount}
                    lod={lod}
                    tiles={cacheRef.current.size}
                />
            )}
        </div>
    )
}

function CenterNote({ text }: { text: string }) {
    return (
        <div className="flex h-full min-h-0 flex-1 items-center justify-center bg-background">
            <p className="text-sm text-muted-foreground">{text}</p>
        </div>
    )
}

function FpsOverlay({
    fps, nodeCount, fileCount, lod, tiles,
}: { fps: number; nodeCount: number; fileCount: number; lod: number; tiles: number }) {
    return (
        <div className="pointer-events-none absolute left-3 top-3 z-20 min-w-[140px] rounded border border-border/50 bg-card/90 px-3 py-2 font-mono text-[11px] leading-5 text-foreground shadow-sm backdrop-blur">
            <div className="flex justify-between gap-4"><span className="text-muted-foreground">FPS</span><span>{fps}</span></div>
            <div className="flex justify-between gap-4"><span className="text-muted-foreground">Nodes</span><span>{nodeCount}</span></div>
            <div className="flex justify-between gap-4"><span className="text-muted-foreground">Files</span><span>{fileCount}</span></div>
            <div className="flex justify-between gap-4"><span className="text-muted-foreground">LOD</span><span>z{lod}</span></div>
            <div className="flex justify-between gap-4"><span className="text-muted-foreground">Tiles</span><span>{tiles}</span></div>
        </div>
    )
}
