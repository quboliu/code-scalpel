'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useCallback } from 'react'
import type { KGNode, KGEdge, NodeColorMode } from '@/app/(dashboard)/codesets/[id]/graph/_lib/types'
import { getNodeTypeStyle, getEdgeTypeStyle, shortenLabel } from '@/app/(dashboard)/codesets/[id]/graph/_lib/types'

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

function toG6Nodes(nodes: KGNode[], mode: NodeColorMode = 'legacy'): any[] {
    return nodes.map(node => {
        const ts = getNodeTypeStyle(node.type, mode)
        const size = defaultSizeForShape(ts.shape)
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
        className = '', autoFit = true, colorMode = 'legacy',
    } = props

    const containerRef = useRef<HTMLDivElement>(null)
    const graphRef = useRef<any>(null)
    const resizeHandlerRef = useRef<(() => void) | null>(null)
    const nodeMapRef = useRef<Map<string, KGNode>>(new Map())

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
            const cfg = resolveLayout(newLayout)
            try {
                graphRef.current.setLayout(cfg)
                graphRef.current.layout()
            } catch (_) {}
        },
    }))

    // ─── Render data into G6 ───
    const renderData = useCallback(() => {
        if (!graphRef.current) return
        const visibleIds = new Set(nodes.map(n => n.id))
        const g6Nodes = [...toG6Nodes(nodes, colorMode), ...(extraG6Nodes || [])]
        const g6Edges = [...toG6Edges(edges, visibleIds), ...(extraG6Edges || [])]
        graphRef.current.setData({ nodes: g6Nodes, edges: g6Edges })
        graphRef.current.render()
    }, [nodes, edges, extraG6Nodes, extraG6Edges, colorMode])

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
                autoFit: autoFit ? 'view' : undefined,
                autoResize: false,
                behaviors: [
                    'drag-canvas', 'zoom-canvas', 'drag-element',
                    { type: 'brush-select', key: 'brush-select', trigger: ['shift'] },
                ],
                layout: layoutCfg,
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
        }
        initGraph()
        return () => {
            mounted = false
            if (resizeHandlerRef.current) window.removeEventListener('resize', resizeHandlerRef.current)
            if (graphRef.current) { graphRef.current.destroy(); graphRef.current = null }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // ─── Re-render when data changes ───
    useEffect(() => {
        if (graphRef.current && nodes.length > 0) renderData()
    }, [renderData, nodes, edges, extraG6Nodes, extraG6Edges])

    // ─── Apply highlight states ───
    useEffect(() => {
        if (!graphRef.current || !highlightNodes) return
        highlightNodes.forEach(id => {
            try { graphRef.current.setElementState(id, ['selected']) } catch (_) {}
        })
    }, [highlightNodes])

    return <div ref={containerRef} className={`h-full w-full ${className}`} />
})
