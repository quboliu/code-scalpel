'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useCallback } from 'react'
import type { KGNode, KGEdge, NodeColorMode } from '@/app/(dashboard)/codesets/[id]/graph/_lib/types'
import { getNodeTypeStyle, getEdgeTypeStyle, shortenLabel } from '@/app/(dashboard)/codesets/[id]/graph/_lib/types'
import type { WorldRect } from '@/app/(dashboard)/codesets/[id]/graph/_lib/worldLayout'

/** 视觉主题。canvas 内部无法响应 CSS var，所以由父组件显式注入。
 *  与 ThemePicker 的 GraphTheme 一致；本类型在 GraphRenderer 内独立维护，避免循环依赖。 */
export type GraphRendererTheme = 'light' | 'dark-luxury'

/** dark-luxury 主题下 G6 canvas 节点的默认配色（与 globals.css 的 --color-node-* token 同源）。
 *  覆盖 NodeTypeStyle.color。形状不变；颜色更柔和、与黑底协调。*/
const LUXURY_NODE_FILL: Record<string, string> = {
    File: '#4a7c9b', Function: '#5a9e6f', Method: '#5a9e6f',
    Class: '#8b6fb0', Struct: '#8b6fb0', Interface: '#a78bfa',
    Package: '#c9a06c', Module: '#c9a06c',
    Variable: '#fdba74', Constant: '#fdba74', Field: '#fcd34d',
    Enum: '#fda4af', TypeAlias: '#5eead4', Parameter: '#a39787',
    BasicBlock: '#fda4af',
}

const LUXURY_ACCENT = '#d4a574'
const LUXURY_ACCENT_DIM = 'rgba(212, 165, 116, 0.30)'
const LUXURY_ACCENT_GLOW = 'rgba(212, 165, 116, 0.40)'
const LUXURY_EDGE_DEFAULT = 'rgba(212, 165, 116, 0.30)'
const LUXURY_DIFF_CHANGED = '#e05252'
const LUXURY_DIFF_AFFECTED = '#d4a030'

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
    /**
     * 视觉主题：light（默认）/ dark-luxury。
     * 进入 dark-luxury 时：节点 fill 走 13 种语义色 token，stroke 走金棕半透明，
     * 选中态走金棕强光晕，边走半透明金棕。
     * theme 是 init-time 选项；切换主题需要重新 mount KGGraphRenderer。
     */
    theme?: GraphRendererTheme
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
    theme: GraphRendererTheme = 'light',
): any[] {
    return nodes.map(node => {
        const ts = getNodeTypeStyle(node.type, mode)
        const size = defaultSizeForShape(ts.shape)
        // 空间恒常性：有固定坐标就喂给 G6 的 style.x/y，G6 不跑 layout 直接渲染在此处
        const fixed = fixedPositions?.get(node.id)
        // dark-luxury 下覆盖 fill 为节点语义色 token；保留 city-map 已设的 fill（视觉冲突时优先 city）
        const fill = theme === 'dark-luxury' && mode !== 'city'
            ? (LUXURY_NODE_FILL[node.type || ''] || ts.color)
            : ts.color
        return {
            id: node.id,
            type: ts.shape,
            data: { label: node.displayLabel, package: node.package, type: node.type },
            style: {
                fill,
                size,
                radius: ts.radius ?? (ts.shape === 'rect' ? 6 : undefined),
                lineWidth: ts.lineWidth,
                // dark-luxury 下加一道微弱的金棕外描边，让节点在深底上更突出
                ...(theme === 'dark-luxury' ? { stroke: LUXURY_ACCENT_DIM, lineWidth: ts.lineWidth ?? 1.5 } : {}),
                labelText: shortenLabel(node.displayLabel),
                ...(theme === 'dark-luxury' ? { labelFill: '#f5f0eb' } : {}),
                ...(fixed ? { x: fixed.x, y: fixed.y } : {}),
            },
        }
    })
}

function toG6Edges(edges: KGEdge[], visibleNodeIds: Set<string>, theme: GraphRendererTheme = 'light'): any[] {
    return edges
        .filter(e => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target))
        .map(e => {
            const es = getEdgeTypeStyle(e.label)
            return {
                id: `${e.source}-${e.target}-${e.label}`,
                source: e.source,
                target: e.target,
                data: { label: e.label },
                // dark-luxury 下边走半透明金棕，统一基调；保留 lineDash（区分边类型仍有效）
                style: theme === 'dark-luxury'
                    ? { stroke: LUXURY_EDGE_DEFAULT, lineDash: es.dash }
                    : { stroke: es.color, lineDash: es.dash },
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
        theme = 'light',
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
    const latestDataRef = useRef({ nodes, edges, extraG6Nodes, extraG6Edges, colorMode, fixedPositions, theme })
    useEffect(() => {
        latestDataRef.current = { nodes, edges, extraG6Nodes, extraG6Edges, colorMode, fixedPositions, theme }
    }, [nodes, edges, extraG6Nodes, extraG6Edges, colorMode, fixedPositions, theme])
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
                const g6Nodes = [...toG6Nodes(d.nodes, d.colorMode, d.fixedPositions, d.theme), ...(d.extraG6Nodes || [])]
                const g6Edges = [...toG6Edges(d.edges, visibleIds, d.theme), ...(d.extraG6Edges || [])]
                graphRef.current.setData({ nodes: g6Nodes, edges: g6Edges })
                await graphRef.current.render()
                // 固定坐标模式：仅首屏 fitView 一次，之后视口交给用户（视口恒常）。
                if (d.fixedPositions && !hasFittedRef.current) {
                    try { await graphRef.current.fitView() } catch (_) { /* noop */ }
                    hasFittedRef.current = true
                }
                // 每次成功渲染后吐一次视口，保证缩放控件条 / LOD 拿到最新 zoom（两种模式通用）
                emitViewport()
            }
        } catch (err) {
            // render 失败会让 camera 不初始化；保留 error 级别日志便于排查，但不再静默吞。
            // eslint-disable-next-line no-console
            console.error('[kg-graph] renderData failed:', err)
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
                        fill: (d: any) => d.style?.fill || (theme === 'dark-luxury' ? '#1a1a1a' : '#94a3b8'),
                        stroke: (d: any) => d.style?.stroke || (theme === 'dark-luxury' ? LUXURY_ACCENT_DIM : '#fff'),
                        lineWidth: (d: any) => d.style?.lineWidth ?? (theme === 'dark-luxury' ? 1.5 : 2),
                        radius: (d: any) => d.style?.radius,
                        labelText: (d: any) => d.style?.labelText || shortenLabel(d.data?.label || d.id),
                        labelPlacement: 'bottom',
                        labelFontSize: 13,
                        labelFill: theme === 'dark-luxury' ? '#f5f0eb' : '#374151',
                        cursor: (d: any) => d.data?.type === '_overflow' ? 'pointer' : 'default',
                    },
                    state: theme === 'dark-luxury'
                        ? {
                            hover: { stroke: LUXURY_ACCENT, lineWidth: 2, shadowColor: LUXURY_ACCENT, shadowBlur: 12 },
                            selected: { stroke: LUXURY_ACCENT, lineWidth: 2.5, shadowColor: LUXURY_ACCENT, shadowBlur: 24 },
                            expanded: { stroke: '#5a9e6f', lineWidth: 2 },
                            'diff-changed': { stroke: LUXURY_DIFF_CHANGED, shadowColor: LUXURY_DIFF_CHANGED, shadowBlur: 18 },
                            'diff-affected': { stroke: LUXURY_DIFF_AFFECTED, shadowColor: LUXURY_DIFF_AFFECTED, shadowBlur: 14 },
                            dimmed: { opacity: 0.25 },
                        }
                        : {
                            hover: { fill: '#6366f1', shadowColor: '#4f46e5', shadowBlur: 10 },
                            selected: { stroke: '#f59e0b', lineWidth: 4, shadowColor: '#f59e0b', shadowBlur: 16 },
                            expanded: { stroke: '#10b981', lineWidth: 3 },
                        },
                },
                edge: {
                    style: {
                        stroke: (d: any) => d.style?.stroke || (theme === 'dark-luxury' ? LUXURY_EDGE_DEFAULT : '#d1d5db'),
                        lineWidth: 1,
                        lineDash: (d: any) => d.style?.lineDash,
                        endArrow: true,
                    },
                    state: theme === 'dark-luxury'
                        ? {
                            highlight: { stroke: LUXURY_ACCENT, lineWidth: 2 },
                            selected: { stroke: LUXURY_ACCENT, lineWidth: 2.5, shadowColor: LUXURY_ACCENT, shadowBlur: 12 },
                        }
                        : {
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
    // useFixedLayout 与 theme 纳入依赖：layout 是 init-time 选项，theme 影响 init-time 的 node.state
    // 配色（dark-luxury 走金棕；light 走旧调），所以也需要重建 G6 instance。
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [useFixedLayout, theme])

    // ─── Re-render when data changes ───
    // colorMode / theme 都纳入依赖：切换地图模式或主题时节点 fill / stroke / labelFill 变化，需重渲染。
    // renderData 是稳定引用（useCallback []），靠 latestDataRef 读最新数据。
    useEffect(() => {
        if (graphRef.current && nodes.length > 0) renderData()
    }, [renderData, nodes, edges, extraG6Nodes, extraG6Edges, colorMode, theme])

    // ─── Apply highlight states ───
    useEffect(() => {
        if (!graphRef.current || !highlightNodes) return
        highlightNodes.forEach(id => {
            try { graphRef.current.setElementState(id, ['selected']) } catch (_) {}
        })
    }, [highlightNodes])

    return <div ref={containerRef} className={`h-full w-full ${className}`} />
})
