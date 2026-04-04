'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useCallback } from 'react'
import type { KGNode, KGEdge } from '@/app/(dashboard)/codesets/[id]/graph/_lib/types'
import { getNodeTypeStyle, getEdgeTypeStyle, shortenLabel } from '@/app/(dashboard)/codesets/[id]/graph/_lib/types'

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface GraphRendererProps {
    /** Nodes to render (already in KGNode format) */
    nodes: KGNode[]
    /** Edges to render (already in KGEdge format) */
    edges: KGEdge[]
    /** Optional extra G6-ready nodes (e.g. overflow virtual nodes) to merge */
    extraG6Nodes?: any[]
    /** Optional extra G6-ready edges (e.g. overflow edges) to merge */
    extraG6Edges?: any[]
    /** Layout configuration – default dagre TB */
    layout?: { type: string; rankdir?: string; nodesep?: number; ranksep?: number; [k: string]: unknown }
    /** Set of node IDs to highlight */
    highlightNodes?: Set<string>
    /** Callbacks */
    onNodeClick?: (nodeId: string, node: KGNode | undefined) => void
    onNodeDblClick?: (nodeId: string, node: KGNode | undefined) => void
    onEdgeClick?: (edgeId: string, source: string, target: string, label: string) => void
    onNodeContextMenu?: (e: { clientX: number; clientY: number; nodeId: string; node: KGNode | undefined }) => void
    onCanvasClick?: () => void
    /** CSS class for the wrapper div */
    className?: string
    /** Whether to auto-fit after render – default true */
    autoFit?: boolean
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
}

/* ------------------------------------------------------------------ */
/*  Helper: build G6 data from KG data                                 */
/* ------------------------------------------------------------------ */

function toG6Nodes(nodes: KGNode[]): any[] {
    return nodes.map(node => {
        const ts = getNodeTypeStyle(node.type)
        return {
            id: node.id,
            type: ts.shape,
            data: { label: node.displayLabel, package: node.package, type: node.type },
            style: {
                fill: ts.color,
                size: ts.shape === 'rect' ? [64, 40] : ts.shape === 'diamond' ? 52 : 48,
                radius: ts.shape === 'rect' ? 6 : undefined,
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
        layout, highlightNodes,
        onNodeClick, onNodeDblClick, onEdgeClick, onNodeContextMenu, onCanvasClick,
        className = '', autoFit = true,
    } = props

    const containerRef = useRef<HTMLDivElement>(null)
    const graphRef = useRef<any>(null)
    const resizeHandlerRef = useRef<(() => void) | null>(null)
    // Keep a ref to the latest node map for callbacks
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
    }))

    // ─── Render data into G6 ───
    const renderData = useCallback(() => {
        if (!graphRef.current) return
        const visibleIds = new Set(nodes.map(n => n.id))
        const g6Nodes = [...toG6Nodes(nodes), ...(extraG6Nodes || [])]
        const g6Edges = [...toG6Edges(edges, visibleIds), ...(extraG6Edges || [])]
        graphRef.current.setData({ nodes: g6Nodes, edges: g6Edges })
        graphRef.current.render()
    }, [nodes, edges, extraG6Nodes, extraG6Edges])

    // ─── G6 Initialization ───
    useEffect(() => {
        let mounted = true
        const initGraph = async () => {
            if (!containerRef.current || graphRef.current) return
            const { Graph } = await import('@antv/g6')
            if (!mounted || !containerRef.current) return

            const w = containerRef.current.clientWidth || 800
            const h = containerRef.current.clientHeight || 600
            const layoutCfg = layout ?? { type: 'dagre', rankdir: 'TB', nodesep: 60, ranksep: 80, align: 'UL' }

            const graph = new Graph({
                container: containerRef.current,
                width: w,
                height: h,
                autoFit: autoFit ? 'view' : undefined,
                autoResize: false,
                behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
                layout: layoutCfg,
                node: {
                    style: {
                        size: (d: any) => d.style?.size || 48,
                        fill: (d: any) => d.style?.fill || '#94a3b8',
                        stroke: (d: any) => d.style?.stroke || '#fff',
                        lineWidth: 2,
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
