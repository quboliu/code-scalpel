'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useCallback } from 'react'
import type { KGNode, KGEdge, NodeColorMode } from '@/app/(dashboard)/codesets/[id]/graph/_lib/types'
import { getNodeTypeStyle, getEdgeTypeStyle, shortenLabel } from '@/app/(dashboard)/codesets/[id]/graph/_lib/types'
import type { WorldRect } from '@/app/(dashboard)/codesets/[id]/graph/_lib/worldLayout'

/** 视口变化回调载荷：当前 zoom + 视口对应的世界矩形 */
export type ViewportInfo = { zoom: number; viewport: WorldRect }

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type LayoutType = 'dagre-TB' | 'dagre-LR' | 'force' | 'circular' | 'radial' | 'grid'

export interface GraphRendererProps {
    /** Nodes to render (already in KGNode format) */
    nodes: KGNode[]
    /** Edges to render (already in KGEdge format) */
    edges: KGEdge[]
    /** Optional extra G6-ready nodes (e.g. overflow virtual nodes) to merge */
    extraG6Nodes?: any[]
    /** Optional extra G6-ready edges (e.g. overflow edges) to merge */
    extraG6Edges?: any[]
    /** Layout configuration – default dagre TB. Can be a preset name or custom config. */
    layout?: LayoutType | { type: string; [k: string]: unknown }
    /** Set of node IDs to highlight */
    highlightNodes?: Set<string>
    /** Whether to show minimap – default false */
    minimap?: boolean
    /** Callbacks */
    onNodeClick?: (nodeId: string, node: KGNode | undefined) => void
    onNodeDblClick?: (nodeId: string, node: KGNode | undefined) => void
    onEdgeClick?: (edgeId: string, source: string, target: string, label: string) => void
    onNodeContextMenu?: (e: { clientX: number; clientY: number; nodeId: string; node: KGNode | undefined }) => void
    onCanvasClick?: () => void
    /** Called when brush-select completes with selected node IDs */
    onBrushSelect?: (nodeIds: string[]) => void
    /** CSS class for the wrapper div */
    className?: string
    /** Whether to auto-fit after render – default true */
    autoFit?: boolean
    /**
     * Color & shape encoding mode.
     * - 'legacy' (default): 既有调色板 + 3 种几何形状，保持向后兼容
     * - 'city': "代码城市地图" 模式，9 种形状 + 原型调色板，色盲友好
     */
    colorMode?: NodeColorMode
    /**
     * 固定世界坐标（空间恒常性）。一旦提供：
     * - G6 内置 layout 被**彻底禁用**，节点直接渲染在 fixedPositions 给的 x/y
     * - 缩放/平移/展开/折叠都不再重排，节点位置恒定
     * 不提供时走旧的 "每次跑 layout" 路径。
     */
    fixedPositions?: Map<string, { x: number; y: number }>
    /**
     * 视口变化回调（M1 连续缩放 + LOD）。仅固定坐标模式下触发；
     * rAF 节流后给出当前 zoom + 视口世界矩形，调用方据此做 LOD + viewport culling。
     */
    onViewportChange?: (info: ViewportInfo) => void
}

export interface GraphRendererHandle {
    /** Focus on a node with animation */
    focusElement: (nodeId: string, opts?: { animation?: boolean }) => void
    /** Set G6 element state (e.g. 'selected', 'hover') */
    setElementState: (elementId: string, states: string[]) => void
    /** Get underlying G6 graph instance (escape hatch) */
    getGraph: () => any | null
    /** Force re-render with current data */
    rerender: () => void
    /** Export graph as data URL (PNG or SVG) */
    exportAsDataURL: (type?: 'image/png' | 'image/svg+xml') => Promise<string | null>
    /** Change layout dynamically */
    setLayout: (layout: LayoutType) => void
    /** Zoom the viewport to an absolute zoom ratio (M1 "fly to" 三档预设) */
    zoomTo: (zoom: number, animate?: boolean) => void
}

/* ------------------------------------------------------------------ */
/*  Layout presets                                                     */
/* ------------------------------------------------------------------ */

function resolveLayout(layout: LayoutType | { type: string; [k: string]: unknown } | undefined): Record<string, unknown> {
    if (!layout) return { type: 'dagre', rankdir: 'TB', nodesep: 60, ranksep: 80, align: 'UL' }
    if (typeof layout === 'object') return layout

    switch (layout) {
        case 'dagre-TB': return { type: 'dagre', rankdir: 'TB', nodesep: 60, ranksep: 80, align: 'UL' }
        case 'dagre-LR': return { type: 'dagre', rankdir: 'LR', nodesep: 40, ranksep: 80 }
        case 'force': return { type: 'd3-force', preventOverlap: true, nodeSpacing: 60, linkDistance: 120, forceSimulation: { alphaDecay: 0.05 } }
        case 'circular': return { type: 'circular', radius: 250, divisions: 5, ordering: 'degree' }
        case 'radial': return { type: 'radial', unitRadius: 100, linkDistance: 150, preventOverlap: true, nodeSpacing: 30 }
        case 'grid': return { type: 'grid', sortBy: 'degree', cols: 6 }
        default: return { type: 'dagre', rankdir: 'TB', nodesep: 60, ranksep: 80 }
    }
}

/* ------------------------------------------------------------------ */
/*  Helper: build G6 data from KG data                                 */
/* ------------------------------------------------------------------ */

/**
 * Default size per G6 v5 built-in shape used by the graph module.
 * Keep `rect` / `diamond` / `circle` identical to legacy values for backwards compatibility.
 */
function defaultSizeForShape(shape: string): number | [number, number] {
    switch (shape) {
        case 'rect':     return [64, 40]
        case 'ellipse':  return [64, 40]
        case 'diamond':  return 52
        case 'triangle': return 52
        case 'hexagon':  return 48
        case 'star':     return 56
        case 'circle':
        default:         return 48
    }
}

function toG6Nodes(
    nodes: KGNode[],
    mode: NodeColorMode = 'legacy',
    fixedPositions?: Map<string, { x: number; y: number }>,
): any[] {
    // [zoom-debug] 固定坐标模式下，统计有多少节点缺坐标 / 坐标 NaN —— 这类节点会让
    // fitView 算出 NaN 包围盒，进而把 G6 camera 矩阵搞坏（mat4.multiply null 崩溃）。
    if (fixedPositions) {
        let missing = 0, nan = 0
        for (const n of nodes) {
            const p = fixedPositions.get(n.id)
            if (!p) { missing++; continue }
            if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) nan++
        }
        if (missing > 0 || nan > 0) {
            // eslint-disable-next-line no-console
            console.error('[zoom-debug] BAD COORDS', { total: nodes.length, missing, nan })
        } else {
            // eslint-disable-next-line no-console
            console.log('[zoom-debug] toG6Nodes coords OK', { total: nodes.length })
        }
    }
    return nodes.map(node => {
        const ts = getNodeTypeStyle(node.type, mode)
        const size = defaultSizeForShape(ts.shape)
        // 空间恒常性：有固定坐标就喂给 G6 的 style.x/y，G6 不跑 layout 直接渲染在此处
        const fixed = fixedPositions?.get(node.id)
        return {
            id: node.id,
            type: ts.shape,
            data: { label: node.displayLabel, package: node.package, type: node.type },
            style: {
                fill: ts.color,
                size,
                radius: ts.radius ?? (ts.shape === 'rect' ? 6 : undefined),
                lineWidth: ts.lineWidth,
                labelText: shortenLabel(node.displayLabel),
                ...(fixed ? { x: fixed.x, y: fixed.y } : {}),
            },
        }
    })
}

function toG6Edges(edges: KGEdge[], visibleNodeIds: Set<string>): any[] {
    return edges
        .filter(e => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target))
        .map(e => {
            const es = getEdgeTypeStyle(e.label)
            return {
                id: `${e.source}-${e.target}-${e.label}`,
                source: e.source,
                target: e.target,
                data: { label: e.label },
                style: { stroke: es.color, lineDash: es.dash },
            }
        })
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export const KGGraphRenderer = forwardRef<GraphRendererHandle, GraphRendererProps>(function KGGraphRenderer(props, ref) {
    const {
        nodes, edges, extraG6Nodes, extraG6Edges,
        layout, highlightNodes, minimap = false,
        onNodeClick, onNodeDblClick, onEdgeClick, onNodeContextMenu, onCanvasClick, onBrushSelect,
        className = '', autoFit = true, colorMode = 'legacy', fixedPositions, onViewportChange,
    } = props

    // 是否启用"固定坐标空间"渲染：有 fixedPositions 即启用，G6 layout 被禁用。
    const useFixedLayout = !!fixedPositions
    // onViewportChange 用 ref 持有，避免把它放进 init effect 依赖导致 G6 重建
    const onViewportChangeRef = useRef(onViewportChange)
    useEffect(() => { onViewportChangeRef.current = onViewportChange }, [onViewportChange])

    const containerRef = useRef<HTMLDivElement>(null)
    const graphRef = useRef<any>(null)
    const resizeHandlerRef = useRef<(() => void) | null>(null)
    const nodeMapRef = useRef<Map<string, KGNode>>(new Map())

    // 始终持有"最新一帧"的渲染输入。renderData 的串行 drain 循环只读这个 ref，
    // 避免闭包捕获过期的 nodes/edges。
    const latestDataRef = useRef({ nodes, edges, extraG6Nodes, extraG6Edges, colorMode, fixedPositions })
    useEffect(() => {
        latestDataRef.current = { nodes, edges, extraG6Nodes, extraG6Edges, colorMode, fixedPositions }
    }, [nodes, edges, extraG6Nodes, extraG6Edges, colorMode, fixedPositions])
    // 固定坐标模式：首屏 fitView 一次后就不再自动 fit，保证视口恒常（用户平移/缩放后视口不被夺走）
    const hasFittedRef = useRef(false)
    // 渲染串行化：generation 计数 + in-flight 标志，防止 G6 异步 layout 与
    // 下一次 setData 竞态（症状：Node not found for id ... LayoutController.updateElementPosition）。
    const renderGenRef = useRef(0)
    const renderingRef = useRef(false)

    // Build node map
    useEffect(() => {
        const m = new Map<string, KGNode>()
        nodes.forEach(n => m.set(n.id, n))
        nodeMapRef.current = m
    }, [nodes])

    // Expose imperative handle
    useImperativeHandle(ref, () => ({
        focusElement(nodeId, opts) {
            graphRef.current?.focusElement(nodeId, opts ?? { animation: true })
        },
        setElementState(elementId, states) {
            try { graphRef.current?.setElementState(elementId, states) } catch (_) {}
        },
        getGraph() {
            return graphRef.current
        },
        rerender() {
            renderData()
        },
        async exportAsDataURL(type = 'image/png') {
            if (!graphRef.current) return null
            try {
                return await graphRef.current.toDataURL(type)
            } catch (_) {
                return null
            }
        },
        setLayout(newLayout: LayoutType) {
            if (!graphRef.current) return
            // 固定坐标模式下 layout 被禁用，切换布局是无意义的（会破坏空间恒常性）—— 直接忽略。
            if (useFixedLayout) return
            const cfg = resolveLayout(newLayout)
            try {
                graphRef.current.setLayout(cfg)
                graphRef.current.layout()
            } catch (_) {}
        },
        zoomTo(zoom, animate = true) {
            if (!graphRef.current) return
            try {
                // eslint-disable-next-line no-console
                console.log('[zoom-debug] zoomTo() called', { zoom, animate, before: (() => { try { return graphRef.current.getZoom() } catch { return 'n/a' } })() })
                graphRef.current.zoomTo(zoom, animate ? { duration: 320, easing: 'ease' } : false)
            } catch (_) {}
        },
    }))

    // ─── 视口变化 → 回调（M1 连续缩放 + LOD） ───
    // rAF 节流：缩放/平移手势期间 aftertransform 高频触发，合并到下一帧
    const viewportRafRef = useRef<number | null>(null)
    const emitViewport = useCallback(() => {
        const g = graphRef.current
        if (!g || !onViewportChangeRef.current) return
        if (viewportRafRef.current != null) return
        viewportRafRef.current = requestAnimationFrame(() => {
            viewportRafRef.current = null
            const cb = onViewportChangeRef.current
            const graph = graphRef.current
            if (!cb || !graph) return
            try {
                const zoom = graph.getZoom()
                const [w, h] = graph.getSize()
                // 屏幕四角 → 世界坐标，得到视口对应的世界矩形
                const tl = graph.getCanvasByViewport({ x: 0, y: 0 })
                const br = graph.getCanvasByViewport({ x: w, y: h })
                const x = Math.min(tl.x, br.x)
                const y = Math.min(tl.y, br.y)
                cb({
                    zoom,
                    viewport: { x, y, w: Math.abs(br.x - tl.x), h: Math.abs(br.y - tl.y) },
                })
            } catch (_) { /* G6 坐标 API 在极端时机可能抛，忽略 */ }
        })
    }, [])

    // ─── Render data into G6 ───
    //
    // 串行 drain：每次调用 bump generation。若已有 render 在跑，新调用只 bump 计数后返回；
    // 正在跑的 drain 循环检测到 generation 变化会用 latestDataRef 的最新数据再渲染一轮，
    // 直到 generation 稳定。这样 G6 的 setData + 异步 layout 永远一次只跑一帧，
    // 杜绝 "Node not found for id" 这类 stale-layout 竞态。
    const renderData = useCallback(async () => {
        if (!graphRef.current) return
        renderGenRef.current += 1
        if (renderingRef.current) return // 已有 drain 循环在跑，会自动追上最新数据
        renderingRef.current = true
        try {
            let appliedGen = -1
            while (appliedGen !== renderGenRef.current) {
                appliedGen = renderGenRef.current
                const d = latestDataRef.current
                if (d.nodes.length === 0) break
                const visibleIds = new Set(d.nodes.map(n => n.id))
                const g6Nodes = [...toG6Nodes(d.nodes, d.colorMode, d.fixedPositions), ...(d.extraG6Nodes || [])]
                const g6Edges = [...toG6Edges(d.edges, visibleIds), ...(d.extraG6Edges || [])]
                // [zoom-debug] 记录 setData/render 前后的 zoom，定位谁把 zoom 拉回去
                let zoomBefore: number | string = 'n/a'
                try { zoomBefore = graphRef.current.getZoom() } catch { /* noop */ }
                graphRef.current.setData({ nodes: g6Nodes, edges: g6Edges })
                await graphRef.current.render()
                // eslint-disable-next-line no-console
                try { console.log('[zoom-debug] renderData: zoom before/after', { nodes: g6Nodes.length, before: zoomBefore, after: graphRef.current.getZoom(), fitted: hasFittedRef.current }) }
                catch (e) { /* eslint-disable-next-line no-console */ console.error('[zoom-debug] getZoom() after render threw', e) }
                // 固定坐标模式：仅首屏 fitView 一次，之后视口交给用户（视口恒常）。
                if (d.fixedPositions && !hasFittedRef.current) {
                    try {
                        await graphRef.current.fitView()
                        // eslint-disable-next-line no-console
                        console.log('[zoom-debug] fitView() ok', { zoom: graphRef.current.getZoom() })
                    } catch (e) {
                        // eslint-disable-next-line no-console
                        console.error('[zoom-debug] fitView() THREW', e)
                    }
                    hasFittedRef.current = true
                }
                // 每次成功渲染后吐一次视口，保证缩放控件条 / LOD 拿到最新 zoom（两种模式通用）
                emitViewport()
            }
        } catch (err) {
            // [zoom-debug] 改成 error 级别 + 不再静默：render 失败会让 camera 不初始化，
            // 进而 zoom 崩 mat4.multiply null。必须看到这条。
            // eslint-disable-next-line no-console
            console.error('[zoom-debug] renderData FAILED (was silently swallowed before):', err)
        } finally {
            renderingRef.current = false
        }
    }, [])

    // ─── G6 Initialization ───
    useEffect(() => {
        let mounted = true
        const initGraph = async () => {
            if (!containerRef.current || graphRef.current) return
            const { Graph } = await import('@antv/g6')
            if (!mounted || !containerRef.current) return

            const w = containerRef.current.clientWidth || 800
            const h = containerRef.current.clientHeight || 600
            const layoutCfg = resolveLayout(layout) as any

            // Build plugins list
            const plugins: any[] = []
            if (minimap) {
                plugins.push({
                    type: 'minimap',
                    key: 'minimap',
                    size: [160, 100],
                    position: 'bottom-left' as const,
                })
            }

            const graph = new Graph({
                container: containerRef.current,
                width: w,
                height: h,
                // 固定坐标模式：不让 G6 自动 fit（renderData 里只首屏 fit 一次），保证视口恒常
                autoFit: useFixedLayout ? undefined : (autoFit ? 'view' : undefined),
                autoResize: false,
                behaviors: [
                    'drag-canvas',
                    // 滚轮缩放（G6 默认 trigger 只绑裸 wheel）
                    { type: 'zoom-canvas', key: 'zoom-wheel' },
                    // Mac 触控板双指捏合：浏览器合成的是 ctrl+wheel，不匹配裸 wheel 快捷键，
                    // 必须额外挂一个 trigger:['pinch'] 的 zoom-canvas 才能响应触控板缩放手势。
                    { type: 'zoom-canvas', key: 'zoom-pinch', trigger: ['pinch'] },
                    'drag-element',
                    { type: 'brush-select', key: 'brush-select', trigger: ['shift'] },
                ],
                // 固定坐标模式：彻底禁用 G6 内置 layout —— 节点直接渲染在 style.x/y（空间恒常性的核心）
                layout: useFixedLayout ? undefined : layoutCfg,
                plugins: plugins.length > 0 ? plugins : undefined,
                node: {
                    style: {
                        size: (d: any) => d.style?.size || 48,
                        fill: (d: any) => d.style?.fill || '#94a3b8',
                        stroke: (d: any) => d.style?.stroke || '#fff',
                        lineWidth: (d: any) => d.style?.lineWidth ?? 2,
                        radius: (d: any) => d.style?.radius,
                        labelText: (d: any) => d.style?.labelText || shortenLabel(d.data?.label || d.id),
                        labelPlacement: 'bottom',
                        labelFontSize: 13,
                        labelFill: '#374151',
                        cursor: (d: any) => d.data?.type === '_overflow' ? 'pointer' : 'default',
                    },
                    state: {
                        hover: { fill: '#6366f1', shadowColor: '#4f46e5', shadowBlur: 10 },
                        selected: { stroke: '#f59e0b', lineWidth: 4, shadowColor: '#f59e0b', shadowBlur: 16 },
                        expanded: { stroke: '#10b981', lineWidth: 3 },
                    },
                },
                edge: {
                    style: {
                        stroke: (d: any) => d.style?.stroke || '#d1d5db',
                        lineWidth: 1,
                        lineDash: (d: any) => d.style?.lineDash,
                        endArrow: true,
                    },
                    state: {
                        highlight: { stroke: '#4f46e5', lineWidth: 2 },
                        selected: { stroke: '#f59e0b', lineWidth: 3 },
                    },
                },
            })

            // ─── Event delegation ───
            graph.on('node:click', (e: any) => {
                const id = e?.target?.id || e?.item?.id
                if (id) onNodeClick?.(id, nodeMapRef.current.get(id))
            })
            graph.on('node:dblclick', (e: any) => {
                const id = e?.target?.id || e?.item?.id
                if (id) onNodeDblClick?.(id, nodeMapRef.current.get(id))
            })
            graph.on('node:contextmenu', (e: any) => {
                e.preventDefault?.(); e.event?.preventDefault?.(); e.originalEvent?.preventDefault?.()
                const id = e?.target?.id || e?.item?.id
                if (!id) return
                const cx = e.client?.x ?? e.event?.clientX ?? e.originalEvent?.clientX ?? 0
                const cy = e.client?.y ?? e.event?.clientY ?? e.originalEvent?.clientY ?? 0
                onNodeContextMenu?.({ clientX: cx, clientY: cy, nodeId: id, node: nodeMapRef.current.get(id) })
            })
            graph.on('edge:click', (e: any) => {
                const edgeId = e?.target?.id || e?.item?.id
                if (!edgeId) return
                let source = '', target = '', label = ''
                try {
                    const d = graph.getEdgeData(edgeId) as any
                    source = d?.source || ''; target = d?.target || ''; label = d?.data?.label || ''
                } catch (_) {
                    try {
                        const all: any[] = graph.getEdgeData()
                        const m = all.find((d: any) => d.id === edgeId)
                        if (m) { source = m.source; target = m.target; label = m.data?.label || '' }
                    } catch (_2) {}
                }
                onEdgeClick?.(edgeId, source, target, label)
            })
            graph.on('canvas:click', () => onCanvasClick?.())

            // Brush select
            graph.on('afterbrushselect', (e: any) => {
                const selectedIds: string[] = []
                const nodes = e?.data?.nodes || e?.nodes || []
                for (const n of nodes) {
                    const id = typeof n === 'string' ? n : n?.id
                    if (id) selectedIds.push(id)
                }
                if (selectedIds.length > 0) onBrushSelect?.(selectedIds)
            })

            // 视口变换（缩放/平移）→ 通知调用方。两种模式都吐出：
            // - city-map：驱动 LOD + viewport culling
            // - 两种模式通用：驱动头部的缩放控件条同步显示当前 zoom
            graph.on('aftertransform', () => emitViewport())

            // [zoom-debug] 临时探针：诊断 Mac 触控板/滚轮缩放无响应
            // 上线前需删除（task 202605131408 / 202605140158）
            try {
                // eslint-disable-next-line no-console
                console.log('[zoom-debug] graph created', {
                    useFixedLayout,
                    containerW: containerRef.current?.clientWidth,
                    containerH: containerRef.current?.clientHeight,
                    zoom: (() => { try { return graph.getZoom() } catch { return 'n/a' } })(),
                })
                const dbgEl = containerRef.current
                if (dbgEl) {
                    dbgEl.addEventListener('wheel', (ev: WheelEvent) => {
                        // eslint-disable-next-line no-console
                        console.log('[zoom-debug] DOM wheel on container', {
                            ctrlKey: ev.ctrlKey, deltaY: Math.round(ev.deltaY), deltaMode: ev.deltaMode,
                            defaultPrevented: ev.defaultPrevented,
                            targetTag: (ev.target as HTMLElement)?.tagName,
                        })
                    }, { passive: true, capture: true })
                }
                graph.on('wheel', () => { /* eslint-disable-next-line no-console */ console.log('[zoom-debug] G6 emitted wheel') })
                graph.on('aftertransform', () => {
                    // eslint-disable-next-line no-console
                    try { console.log('[zoom-debug] aftertransform → zoom =', graph.getZoom()) } catch { /* noop */ }
                })
            } catch (_) { /* noop */ }

            graphRef.current = graph

            // Resize handler
            const handleResize = () => {
                if (!containerRef.current || !graphRef.current) return
                const rw = containerRef.current.clientWidth
                const rh = containerRef.current.clientHeight
                if (rw > 0 && rh > 0) {
                    try { graphRef.current.setSize([rw, rh]) } catch (_) {}
                }
            }
            resizeHandlerRef.current = handleResize
            window.addEventListener('resize', handleResize)

            // 初始化完成后，若已有数据立即渲染一次。
            // 关键：useFixedLayout 翻转触发重新 init 时，data effect 可能在 initGraph 的
            // async import 完成前就跑过了（那时 graphRef 还是 null，renderData 直接 return），
            // 所以必须在这里补一次 render，否则重新 init 后是空图。
            if (latestDataRef.current.nodes.length > 0) renderData()
        }
        initGraph()
        return () => {
            mounted = false
            if (resizeHandlerRef.current) window.removeEventListener('resize', resizeHandlerRef.current)
            if (viewportRafRef.current != null) { cancelAnimationFrame(viewportRafRef.current); viewportRafRef.current = null }
            if (graphRef.current) { graphRef.current.destroy(); graphRef.current = null }
            hasFittedRef.current = false
        }
    // useFixedLayout 纳入依赖：colorMode 在挂载后从 legacy 翻到 city 时，
    // 需要销毁并以"禁用 layout"重新初始化 G6（layout 是 init-time 选项，无法热切换）。
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [useFixedLayout])

    // ─── Re-render when data changes ───
    // colorMode 也纳入依赖：切换地图/旧色板时节点 type/fill 变化需重渲染。
    // renderData 现在是稳定引用（useCallback []），靠 latestDataRef 读最新数据。
    useEffect(() => {
        if (graphRef.current && nodes.length > 0) renderData()
    }, [renderData, nodes, edges, extraG6Nodes, extraG6Edges, colorMode])

    // ─── Apply highlight states ───
    useEffect(() => {
        if (!graphRef.current || !highlightNodes) return
        highlightNodes.forEach(id => {
            try { graphRef.current.setElementState(id, ['selected']) } catch (_) {}
        })
    }, [highlightNodes])

    return <div ref={containerRef} className={`h-full w-full ${className}`} />
})
