'use client'

// MapLibre 真地图渲染（ADR 0023 修订三 / M2）。只读后端 GeoJSON（固化布局投影 lng/lat），
// 用开源地图引擎 MapLibre GL JS 渲染——缩放/平移/标签碰撞/LOD 全部引擎免费提供，不自研。
// 取代旧 deck.gl + protobuf 瓦片渲染路径。亮色基调（硬性 UI 原则）。

import { useEffect, useRef, useState } from 'react'
import { Map as MapLibreMap, NavigationControl, Popup, type ExpressionSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

import { fetchMapGeoJSON, MapNotReadyError, type MapGeoJSON } from './lib/geojsonApi'
import { baseStyle, buildLayers, SOURCE_ID } from './lib/style'

type Status = 'loading' | 'ready' | 'empty' | 'error'

interface Props {
    projectId: string
}

export default function MapLibreView({ projectId }: Props) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const mapRef = useRef<MapLibreMap | null>(null)
    const [status, setStatus] = useState<Status>('loading')
    const [errMsg, setErrMsg] = useState('')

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
                    wireInteractions(map)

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
                        const cam = map.cameraForBounds(bbox, { padding: 48 })
                        if (!cam) return // 容器仍 0 高，等下次 observe
                        map.jumpTo(cam)
                        for (const layer of buildLayers(Math.round(cam.zoom ?? 4))) {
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

    return (
        <div className="relative flex h-full min-h-0 w-full flex-1 flex-col bg-slate-50">
            <div ref={containerRef} className="min-h-0 w-full flex-1" />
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

// wireInteractions：hover 高亮指针 + 点击楼/房间弹 popup + 点击追踪调用链高亮（click-to-trace）。
// 点函数 → 只亮它的入边/出边（含跨文件）+ 连通函数描边，其余照旧（基底淡）；点空白复位。
function wireInteractions(map: MapLibreMap) {
    for (const layer of ['room-fill', 'building-fill', 'district-fill']) {
        map.on('mouseenter', layer, () => {
            map.getCanvas().style.cursor = 'pointer'
        })
        map.on('mouseleave', layer, () => {
            map.getCanvas().style.cursor = ''
        })
    }

    const clearFocus = () => {
        map.setFilter('road-call-focus', NO_FOCUS_EDGE)
        map.setFilter('road-call-focus-arrow', NO_FOCUS_EDGE)
        map.setFilter('room-focus-outline', NO_FOCUS_NODE)
        map.setFilter('room-focus-source', NO_FOCUS_NODE)
    }
    const focusSymbol = (symId: string) => {
        const edgeFilter = [
            'all',
            ['==', ['get', 'kind'], 'callEdge'],
            ['any', ['==', ['get', 'source'], symId], ['==', ['get', 'target'], symId]],
        ] as unknown as ExpressionSpecification
        // 方向着色：出边(它调谁,source==symId)=橙；入边(谁调它)=蓝。一眼分清 caller/callee。
        const dirColor = [
            'case',
            ['==', ['get', 'source'], symId],
            '#ea580c',
            '#2563eb',
        ] as unknown as ExpressionSpecification
        map.setFilter('road-call-focus', edgeFilter)
        map.setFilter('road-call-focus-arrow', edgeFilter)
        map.setPaintProperty('road-call-focus', 'line-color', dirColor)
        map.setPaintProperty('road-call-focus-arrow', 'text-color', dirColor)
        // 连通函数（另一端，不含源）描次级边；源函数单独醒目描边。统计入边(caller)/出边(callee)数。
        const others = new Set<string>()
        const seenEdge = new Set<string>()
        let callers = 0
        let callees = 0
        for (const e of map.querySourceFeatures(SOURCE_ID, { filter: edgeFilter })) {
            const s = e.properties?.source ? String(e.properties.source) : ''
            const t = e.properties?.target ? String(e.properties.target) : ''
            const key = s + '|' + t
            if (!seenEdge.has(key)) {
                seenEdge.add(key)
                if (s === symId && t) callees++
                if (t === symId && s) callers++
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
        return { callers, callees }
    }

    // 房间（函数）：名 + 类型 + 行数 + 点击追踪高亮调用链 + caller/callee 计数（明示有无可追踪边）。
    map.on('click', 'room-fill', (e) => {
        const f = e.features?.[0]
        if (!f) return
        const symId = String(f.properties?.symbolId ?? '')
        const counts = symId ? focusSymbol(symId) : { callers: 0, callees: 0 }
        const name = String(f.properties?.name ?? '')
        const kind = String(f.properties?.symbolKind ?? '')
        const loc = f.properties?.loc
        const rel =
            counts.callers || counts.callees
                ? `<span style="color:#2563eb">${counts.callers} 调用方</span> · <span style="color:#ea580c">${counts.callees} 被调用</span>`
                : '<span style="color:#94a3b8">无捕获到的内部调用边</span>'
        const html = `<div style="font:12px/1.4 system-ui,sans-serif;color:#0f172a">
            <div style="font-weight:600">${escapeHtml(name)}</div>
            <div style="color:#64748b;margin-top:2px">${escapeHtml(kind)}${loc ? ` · ${loc} 行` : ''}</div>
            <div style="margin-top:4px">${rel}</div>
        </div>`
        new Popup({ closeButton: true, closeOnClick: true, maxWidth: '280px' })
            .setLngLat(e.lngLat)
            .setHTML(html)
            .addTo(map)
    })
    map.on('click', 'building-fill', (e) => {
        // 点到房间时不再重复弹楼 popup（消除双 popup）。
        if (map.queryRenderedFeatures(e.point, { layers: ['room-fill'] }).length > 0) return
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
    // 点空白（未命中房间/楼）→ 清除聚焦。
    map.on('click', (e) => {
        const hits = map.queryRenderedFeatures(e.point, { layers: ['room-fill', 'building-fill'] })
        if (hits.length === 0) clearFocus()
    })
}

function escapeHtml(s: string): string {
    return s.replace(/[&<>"']/g, (c) =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
    )
}
