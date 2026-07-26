'use client'

import { useEffect, useRef } from 'react'
import { Graph } from '@antv/g6'

import { useReducedMotion } from '@/lib/use-reduced-motion'

import { nodeMatchesPropFilters, useExplorerStore, type ExplorerLayoutMode } from '../lib/explorerStore'

// G6 v5 内建布局注册表；preset = 直接用数据坐标（后端固化布局/抖动），不跑算法。
const LAYOUT_SPECS: Record<Exclude<ExplorerLayoutMode, 'preset'>, Record<string, unknown>> = {
    force: { type: 'force', preventOverlap: true, linkDistance: 120 },
    dagre: { type: 'dagre', rankdir: 'TB', nodesep: 24, ranksep: 48 },
    circular: { type: 'circular' },
    radial: { type: 'radial', unitRadius: 140, preventOverlap: true },
    grid: { type: 'grid' },
}

export interface ExplorerCanvasAPI {
    toDataURL: () => Promise<string>
}

interface ExplorerCanvasProps {
    onNodeDoubleClick?: (id: string) => void
    onNodeContextMenu?: (id: string, clientX: number, clientY: number) => void
    apiRef?: React.MutableRefObject<ExplorerCanvasAPI | null>
}

// 复杂度着色：绿(#16a34a)→红(#dc2626) 线性插值。
function lerpColor(t: number): string {
    const a = [0x16, 0xa3, 0x4a]
    const b = [0xdc, 0x26, 0x26]
    const clamped = Math.max(0, Math.min(1, t))
    const mix = a.map((v, i) => Math.round(v + (b[i] - v) * clamped))
    return `#${mix.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

// G6 v5 画布封装。数据单向流：store → setData/render；G6 事件 → store action / 回调。
// 组件外不得直接触碰 Graph 实例。
export function ExplorerCanvas({ onNodeDoubleClick, onNodeContextMenu, apiRef }: ExplorerCanvasProps) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const graphRef = useRef<Graph | null>(null)
    const readyRef = useRef(false)
    const consumedFitRef = useRef(0)
    const dblClickRef = useRef(onNodeDoubleClick)
    dblClickRef.current = onNodeDoubleClick
    const contextMenuRef = useRef(onNodeContextMenu)
    contextMenuRef.current = onNodeContextMenu
    // prefers-reduced-motion：建图时按当前偏好设置 G6 全局动画；运行时偏好变化
    // 经下方同步 effect 推给既有实例（不重建）。图只建一次，用 ref 取创建时刻的值。
    const reducedMotion = useReducedMotion()
    const reducedMotionRef = useRef(reducedMotion)
    reducedMotionRef.current = reducedMotion
    // 已同步到既有 Graph 实例的偏好值；与创建时取值对齐，避免挂载期重复 setOptions。
    const syncedMotionRef = useRef(reducedMotion)

    const nodes = useExplorerStore((state) => state.nodes)
    const edges = useExplorerStore((state) => state.edges)
    const fitSignal = useExplorerStore((state) => state.fitSignal)
    const select = useExplorerStore((state) => state.select)
    const typeOff = useExplorerStore((state) => state.typeOff)
    const filterMode = useExplorerStore((state) => state.filterMode)
    const overlayKind = useExplorerStore((state) => state.overlayKind)
    const overlayData = useExplorerStore((state) => state.overlayData)
    const layoutMode = useExplorerStore((state) => state.layoutMode)
    const propFilters = useExplorerStore((state) => state.propFilters)
    const prevLayoutRef = useRef<ExplorerLayoutMode>('preset')

    useEffect(() => {
        if (!containerRef.current) return
        const graph = new Graph({
            container: containerRef.current,
            autoResize: true,
            background: '#ffffff',
            animation: !reducedMotionRef.current,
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
            plugins: [{ type: 'minimap', size: [160, 110], position: 'left-bottom' }],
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
        graph.on('node:contextmenu', (event) => {
            const id = targetId(event)
            const client = (event as { client?: { x?: number; y?: number } }).client
            if (id) {
                select(id)
                contextMenuRef.current?.(id, client?.x ?? 0, client?.y ?? 0)
            }
        })

        if (apiRef) {
            apiRef.current = {
                toDataURL: () => graph.toDataURL({ mode: 'overall', type: 'image/png' }),
            }
        }

        return () => {
            if (apiRef) apiRef.current = null
            graphRef.current = null
            graph.destroy()
        }
        // select 是 zustand 稳定引用；graph 只建一次。
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // 运行时切换 prefers-reduced-motion：不销毁重建，直接把最新 animation 配置
    // 同步到既有 Graph 实例，保持 data-reduced-motion 与实际行为一致。
    useEffect(() => {
        const graph = graphRef.current
        if (!graph || graph.destroyed) return
        if (syncedMotionRef.current === reducedMotion) return
        syncedMotionRef.current = reducedMotion
        graph.setOptions({ animation: !reducedMotion })
    }, [reducedMotion])

    useEffect(() => {
        const graph = graphRef.current
        if (!graph || graph.destroyed) return
        const hidden = new Set<string>()
        const g6Nodes = Object.values(nodes)
            .filter((node) => {
                const off = node.kind === 'entity' && (typeOff[node.type] || !nodeMatchesPropFilters(node, propFilters))
                if (off && filterMode === 'hide') {
                    hidden.add(node.id)
                    return false
                }
                return true
            })
            .map((node) => {
                const dimmed = node.kind === 'entity' && filterMode === 'dim' && (typeOff[node.type] || !nodeMatchesPropFilters(node, propFilters))
                const style: Record<string, unknown> = {
                    x: node.x ?? 0,
                    y: node.y ?? 0,
                    size: node.size,
                    fill: node.color,
                    fillOpacity: node.kind === 'community' ? 0.9 : 1,
                    labelText: node.label,
                }
                if (dimmed) {
                    style.fillOpacity = 0.15
                    style.labelText = ''
                }
                // 洞察叠加：着色/描边/尺寸补丁（优先级高于过滤置灰的填充色）。
                const intensity = overlayData[node.id]
                if (overlayKind !== 'none' && intensity !== undefined && !dimmed) {
                    if (overlayKind === 'complexity') style.fill = lerpColor(intensity)
                    if (overlayKind === 'hotspot') style.size = node.size + Math.round(intensity * 34)
                    if (overlayKind === 'deadcode' || overlayKind === 'cycles') {
                        style.stroke = '#dc2626'
                        style.lineWidth = 3
                    }
                } else if (overlayKind !== 'none' && intensity === undefined && !dimmed) {
                    style.fillOpacity = 0.35
                }
                return { id: node.id, data: { kind: node.kind, type: node.type }, style }
            })
        const g6Edges = Object.values(edges)
            .filter((edge) => !hidden.has(edge.source) && !hidden.has(edge.target))
            .map((edge) => ({
                id: edge.id,
                source: edge.source,
                target: edge.target,
                data: { type: edge.type },
                style: { lineWidth: edge.width ?? 1 },
            }))
        // 布局：preset 用数据坐标；其余交给 G6 布局算法（render 时应用）。
        const layoutChanged = prevLayoutRef.current !== layoutMode
        prevLayoutRef.current = layoutMode
        if (layoutMode === 'preset') {
            graph.setLayout(undefined as never)
        } else {
            graph.setLayout(LAYOUT_SPECS[layoutMode] as never)
        }
        graph.setData({ nodes: g6Nodes, edges: g6Edges })
        void graph
            .render()
            .then(() => {
                if (graph.destroyed) return
                if (layoutChanged) {
                    void graph.fitView()
                }
                // fit 必须在异步 render 完成后执行，否则用旧场景视口（种子上图后
                // 画布看似空白的根因）。render 后消费最新的 fitSignal。
                const wanted = useExplorerStore.getState().fitSignal
                if (!readyRef.current || consumedFitRef.current !== wanted) {
                    readyRef.current = true
                    consumedFitRef.current = wanted
                    void graph.fitView()
                }
            })
            .catch(() => {
                // render 竞态（快速卸载）时静默；正常路径不会走到这里。
            })
    }, [nodes, edges, typeOff, filterMode, overlayKind, overlayData, layoutMode, propFilters])

    useEffect(() => {
        const graph = graphRef.current
        if (!graph || graph.destroyed || fitSignal === 0) return
        if (consumedFitRef.current === fitSignal) return
        // 纯 fit 请求（无数据变更同帧发生，如工具栏「适应」）：直接 fit。
        // 若同帧有数据变更，上面 render().then 会再 fit 一次到正确视口。
        consumedFitRef.current = fitSignal
        void graph.fitView()
    }, [fitSignal])

    return (
        <div
            ref={containerRef}
            className="h-full w-full"
            data-testid="explorer-canvas"
            data-reduced-motion={reducedMotion ? 'true' : 'false'}
            onContextMenu={(event) => event.preventDefault()}
        />
    )
}
