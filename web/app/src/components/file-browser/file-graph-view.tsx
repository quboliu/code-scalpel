'use client'

import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import { NODE_STYLES, DEFAULT_NODE_STYLE, EDGE_STYLES } from './constants'
import type { FGNode, FGEdge } from './types'

interface FileGraphViewProps {
    allNodes: FGNode[]
    allEdges: FGEdge[]
    visibleNodeIds: Set<string>
    locale: string
    onNodeClick?: (node: FGNode | null) => void
    onEdgeClick?: (edge: { type: string; source: string; target: string } | null) => void
}

export const FileGraphView = React.memo(function FileGraphView({
    allNodes,
    allEdges,
    visibleNodeIds,
    locale,
    onNodeClick,
    onEdgeClick,
}: FileGraphViewProps) {
    const containerRef = useRef<HTMLDivElement>(null)
    const graphRef = useRef<any>(null)
    const onNodeClickRef = useRef(onNodeClick)
    onNodeClickRef.current = onNodeClick
    const onEdgeClickRef = useRef(onEdgeClick)
    onEdgeClickRef.current = onEdgeClick
    const prevSelectedRef = useRef<string | null>(null)
    const prevSelectedEdgeRef = useRef<string | null>(null)
    const nodeMapRef = useRef(new Map<string, FGNode>())
    const renderEdgesRef = useRef<FGEdge[]>([])

    const nodeMap = useMemo(() => {
        const m = new Map<string, FGNode>()
        allNodes.forEach(n => m.set(n.id, n))
        nodeMapRef.current = m
        return m
    }, [allNodes])

    const renderNodes = useMemo(() => allNodes.filter(n => visibleNodeIds.has(n.id)), [allNodes, visibleNodeIds])
    const renderEdges = useMemo(() => allEdges.filter(e => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)), [allEdges, visibleNodeIds])

    useEffect(() => {
        if (!containerRef.current || !renderNodes.length) return
        let mounted = true

        if (graphRef.current) {
            try { graphRef.current.destroy() } catch (_) {}
            graphRef.current = null
        }

        const init = async () => {
            const { Graph } = await import('@antv/g6')
            if (!mounted || !containerRef.current) return

            const width = containerRef.current.clientWidth || 800
            const height = containerRef.current.clientHeight || 400

            const nodes = renderNodes.map((n) => {
                const style = NODE_STYLES[n.type] || DEFAULT_NODE_STYLE
                return {
                    id: n.id,
                    data: { ...n },
                    style: {
                        fill: style.color,
                        fillOpacity: n.internal ? 1 : 0.4,
                        stroke: n.internal ? '#fff' : style.color,
                        lineWidth: n.internal ? 2 : 1.5,
                        lineDash: n.internal ? undefined : [4, 3],
                        size: n.internal ? 28 : 22,
                        labelText: n.name.length > 18 ? n.name.slice(0, 16) + '\u2026' : n.name,
                    },
                }
            })

            renderEdgesRef.current = renderEdges
            const edges = renderEdges.map((e, i) => {
                const edgeStyle = EDGE_STYLES[e.type] || { color: '#d1d5db' }
                const srcNode = nodeMap.get(e.source)
                const tgtNode = nodeMap.get(e.target)
                const isCross = srcNode?.internal !== tgtNode?.internal
                return {
                    id: `e-${i}`,
                    source: e.source,
                    target: e.target,
                    data: { type: e.type },
                    style: {
                        stroke: edgeStyle.color,
                        lineDash: isCross ? [6, 4] : edgeStyle.dash,
                        lineWidth: isCross ? 1.5 : 1,
                    },
                }
            })

            const graph = new Graph({
                container: containerRef.current,
                width,
                height,
                autoFit: 'view',
                padding: 30,
                behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
                layout: {
                    type: 'antv-dagre',
                    rankdir: 'TB',
                    nodesep: 35,
                    ranksep: 55,
                    preventOverlap: true,
                },
                node: {
                    style: {
                        size: (d: any) => d.style?.size || 28,
                        fill: (d: any) => d.style?.fill || '#94a3b8',
                        fillOpacity: (d: any) => d.style?.fillOpacity ?? 1,
                        stroke: (d: any) => d.style?.stroke || '#fff',
                        lineWidth: (d: any) => d.style?.lineWidth || 2,
                        lineDash: (d: any) => d.style?.lineDash,
                        labelText: (d: any) => d.style?.labelText || '',
                        labelPlacement: 'bottom',
                        labelFontSize: 9,
                        labelFill: '#374151',
                    },
                    state: {
                        selected: { stroke: '#f59e0b', lineWidth: 3, shadowColor: '#f59e0b', shadowBlur: 12 },
                    },
                },
                edge: {
                    style: {
                        stroke: (d: any) => d.style?.stroke || '#d1d5db',
                        lineWidth: (d: any) => d.style?.lineWidth || 1,
                        lineDash: (d: any) => d.style?.lineDash,
                        endArrow: true,
                    },
                    state: {
                        selected: { stroke: '#f59e0b', lineWidth: 3 },
                    },
                },
            })

            graph.on('edge:click', (e: any) => {
                const edgeId = e?.target?.id
                if (!edgeId) return
                if (prevSelectedRef.current) {
                    try { graph.setElementState(prevSelectedRef.current, []) } catch (_) {}
                    prevSelectedRef.current = null
                }
                if (prevSelectedEdgeRef.current && prevSelectedEdgeRef.current !== edgeId) {
                    try { graph.setElementState(prevSelectedEdgeRef.current, []) } catch (_) {}
                }
                try { graph.setElementState(edgeId, ['selected']) } catch (_) {}
                prevSelectedEdgeRef.current = edgeId

                let edgeInfo: { type: string; source: string; target: string } | null = null
                const indexMatch = edgeId.match(/^e-(\d+)$/)
                if (indexMatch) {
                    const idx = parseInt(indexMatch[1], 10)
                    const edge = renderEdgesRef.current[idx]
                    if (edge) edgeInfo = { type: edge.type, source: edge.source, target: edge.target }
                }
                if (!edgeInfo) {
                    try {
                        const d = graph.getEdgeData(edgeId)
                        if (d) edgeInfo = { type: (d.data as any)?.type || '', source: d.source as string, target: d.target as string }
                    } catch (_) {}
                }
                if (!edgeInfo) {
                    try {
                        const all: any[] = graph.getEdgeData()
                        const m = all.find((d: any) => d.id === edgeId)
                        if (m) edgeInfo = { type: m.data?.type || '', source: m.source, target: m.target }
                    } catch (_) {}
                }
                if (edgeInfo) onEdgeClickRef.current?.(edgeInfo)
            })

            graph.on('node:click', (e: any) => {
                const nodeId = e?.target?.id
                if (!nodeId) return
                const found = nodeMapRef.current.get(nodeId)
                if (found) onNodeClickRef.current?.(found)
                if (prevSelectedRef.current && prevSelectedRef.current !== nodeId) {
                    try { graph.setElementState(prevSelectedRef.current, []) } catch (_) {}
                }
                if (prevSelectedEdgeRef.current) {
                    try { graph.setElementState(prevSelectedEdgeRef.current, []) } catch (_) {}
                    prevSelectedEdgeRef.current = null
                }
                try { graph.setElementState(nodeId, ['selected']) } catch (_) {}
                prevSelectedRef.current = nodeId
                onEdgeClickRef.current?.(null)
            })

            graph.on('canvas:click', () => {
                onNodeClickRef.current?.(null)
                onEdgeClickRef.current?.(null)
                if (prevSelectedRef.current) {
                    try { graph.setElementState(prevSelectedRef.current, []) } catch (_) {}
                    prevSelectedRef.current = null
                }
                if (prevSelectedEdgeRef.current) {
                    try { graph.setElementState(prevSelectedEdgeRef.current, []) } catch (_) {}
                    prevSelectedEdgeRef.current = null
                }
            })

            graph.setData({ nodes, edges })
            graph.render()
            graphRef.current = graph

            setTimeout(() => {
                try { if (graph.stopLayout) graph.stopLayout() } catch (_) {}
            }, 2500)
        }

        init()

        return () => {
            mounted = false
            if (graphRef.current) {
                try { graphRef.current.destroy() } catch (_) {}
                graphRef.current = null
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [renderNodes, renderEdges, nodeMap])

    useEffect(() => {
        const handleResize = () => {
            const container = containerRef.current
            const graph = graphRef.current
            if (!container || !graph) return
            const width = container.clientWidth
            const height = container.clientHeight
            if (width <= 0 || height <= 0) return
            try { graph.setSize([width, height]) } catch (_) {}
        }
        window.addEventListener('resize', handleResize)
        return () => window.removeEventListener('resize', handleResize)
    }, [])

    const visibleTypes = useMemo(() => {
        const types = new Set<string>()
        renderNodes.forEach(n => types.add(n.type))
        return Array.from(types).sort()
    }, [renderNodes])

    if (!renderNodes.length) {
        return (
            <div className="flex h-full items-center justify-center text-sm text-[var(--fb-text-muted)]">
                {locale === 'zh' ? '没有选中任何节点。请在下方表格中勾选。' : 'No nodes selected. Check nodes in the table below.'}
            </div>
        )
    }

    return (
        <div className="flex h-full flex-col">
            <div className="shrink-0 flex flex-wrap items-center gap-2 border-b border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] px-3 py-1.5">
                <span className="text-[10px] font-medium text-[var(--fb-text-muted)]">
                    {locale === 'zh' ? '图例' : 'Legend'}:
                </span>
                {visibleTypes.map(type => {
                    const s = NODE_STYLES[type] || DEFAULT_NODE_STYLE
                    return (
                        <span key={type} className="inline-flex items-center gap-1 text-[10px] text-[var(--fb-text-muted)]">
                            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                            {s.label}
                        </span>
                    )
                })}
                <span className="mx-0.5 text-[var(--fb-text-divider)]">|</span>
                <span className="inline-flex items-center gap-1 text-[10px] text-[var(--fb-text-muted)]">
                    <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-blue-500 bg-blue-500" />
                    {locale === 'zh' ? '内部' : 'Internal'}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-[var(--fb-text-muted)]">
                    <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-dashed border-slate-400 bg-slate-400/40" />
                    {locale === 'zh' ? '外部' : 'External'}
                </span>
                <span className="ml-auto text-[10px] text-[var(--fb-text-muted)]">
                    {renderNodes.length} / {allNodes.length} {locale === 'zh' ? '节点' : 'nodes'} · {renderEdges.length} {locale === 'zh' ? '边' : 'edges'}
                </span>
            </div>
            <div className="relative min-h-0 flex-1">
                <div ref={containerRef} className="h-full w-full" />
            </div>
        </div>
    )
})
