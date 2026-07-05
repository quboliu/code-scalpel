'use client'

import { useEffect, useRef } from 'react'
import { Graph } from '@antv/g6'

import { useExplorerStore } from '../lib/explorerStore'

interface ExplorerCanvasProps {
    onNodeDoubleClick?: (id: string) => void
}

// G6 v5 画布封装。数据单向流：store → setData/render；G6 事件 → store action / 回调。
// 组件外不得直接触碰 Graph 实例。
export function ExplorerCanvas({ onNodeDoubleClick }: ExplorerCanvasProps) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const graphRef = useRef<Graph | null>(null)
    const readyRef = useRef(false)
    const dblClickRef = useRef(onNodeDoubleClick)
    dblClickRef.current = onNodeDoubleClick

    const nodes = useExplorerStore((state) => state.nodes)
    const edges = useExplorerStore((state) => state.edges)
    const fitSignal = useExplorerStore((state) => state.fitSignal)
    const select = useExplorerStore((state) => state.select)

    useEffect(() => {
        if (!containerRef.current) return
        const graph = new Graph({
            container: containerRef.current,
            autoResize: true,
            background: '#ffffff',
            node: {
                style: {
                    lineWidth: 1.5,
                    stroke: '#ffffff',
                    labelFill: '#374151',
                    labelFontSize: 10,
                    labelPlacement: 'bottom',
                    labelBackground: true,
                    labelBackgroundFill: '#ffffff',
                    labelBackgroundOpacity: 0.75,
                },
                state: {
                    selected: { lineWidth: 3, stroke: '#111827', labelFontWeight: 700 },
                },
            },
            edge: {
                style: {
                    stroke: '#d1d5db',
                    lineWidth: 1,
                    endArrow: true,
                },
                state: {
                    selected: { stroke: '#111827', lineWidth: 2 },
                },
            },
            behaviors: [
                'drag-canvas',
                'zoom-canvas',
                'drag-element',
                'click-select',
                { type: 'brush-select', trigger: 'shift' },
            ],
            plugins: [{ type: 'minimap', size: [160, 110] }],
        })
        graphRef.current = graph
        readyRef.current = false

        const targetId = (event: unknown): string | undefined =>
            (event as { target?: { id?: string } }).target?.id
        graph.on('node:click', (event) => {
            const id = targetId(event)
            if (id) select(id)
        })
        graph.on('node:dblclick', (event) => {
            const id = targetId(event)
            if (id) dblClickRef.current?.(id)
        })
        graph.on('canvas:click', () => select(null))

        return () => {
            graphRef.current = null
            graph.destroy()
        }
        // select 是 zustand 稳定引用；graph 只建一次。
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        const graph = graphRef.current
        if (!graph || graph.destroyed) return
        const g6Nodes = Object.values(nodes).map((node) => ({
            id: node.id,
            data: { kind: node.kind, type: node.type },
            style: {
                x: node.x ?? 0,
                y: node.y ?? 0,
                size: node.size,
                fill: node.color,
                fillOpacity: node.kind === 'community' ? 0.9 : 1,
                labelText: node.label,
            },
        }))
        const g6Edges = Object.values(edges).map((edge) => ({
            id: edge.id,
            source: edge.source,
            target: edge.target,
            data: { type: edge.type },
            style: { lineWidth: edge.width ?? 1 },
        }))
        graph.setData({ nodes: g6Nodes, edges: g6Edges })
        void graph
            .render()
            .then(() => {
                if (!readyRef.current) {
                    readyRef.current = true
                    graph.fitView()
                }
            })
            .catch(() => {
                // render 竞态（快速卸载）时静默；正常路径不会走到这里。
            })
    }, [nodes, edges])

    useEffect(() => {
        const graph = graphRef.current
        if (!graph || graph.destroyed || fitSignal === 0) return
        // 数据刚 set，等下一帧 render 完成后 fit。
        const timer = window.setTimeout(() => {
            if (graphRef.current && !graphRef.current.destroyed) graphRef.current.fitView()
        }, 120)
        return () => window.clearTimeout(timer)
    }, [fitSignal])

    return <div ref={containerRef} className="h-full w-full" data-testid="explorer-canvas" />
}
