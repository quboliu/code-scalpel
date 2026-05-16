'use client'

// Day 1 PoC：React Flow + ELK 跑通信息卡片节点平铺。
// Day 2-3 再加 Container 嵌套 / Layer 切换。
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
    ReactFlow,
    ReactFlowProvider,
    Background,
    BackgroundVariant,
    Controls,
    MiniMap,
    type Node,
    type Edge,
    useNodesState,
    useEdgesState,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import type { KGNode, KGEdge } from '../../_lib/types'
import { kgNodeToCustomNodeData } from '../../_lib/v2/kgNodeAdapter'
import { applyElkLayout, NODE_WIDTH, NODE_HEIGHT, type ElkInput } from '../../_lib/v2/elkLayout'
import CustomNode from './nodes/CustomNode'
import ContainerNode from './nodes/ContainerNode'
import LayerClusterNode from './nodes/LayerClusterNode'

const nodeTypes = {
    custom: CustomNode,
    container: ContainerNode,
    'layer-cluster': LayerClusterNode,
}

interface V2GraphViewProps {
    nodes: KGNode[]
    edges: KGEdge[]
    selectedNodeId: string | null
    onNodeClick?: (nodeId: string) => void
    onCanvasClick?: () => void
}

/**
 * 主组件出口。必须用 ReactFlowProvider 包一层，让内部能用 useReactFlow 等 hook。
 * 包外做数据 / 状态准备；包内只渲染 ReactFlow。
 */
export function V2GraphView(props: V2GraphViewProps) {
    return (
        <ReactFlowProvider>
            <V2GraphInner {...props} />
        </ReactFlowProvider>
    )
}

function V2GraphInner({ nodes: kgNodes, edges: kgEdges, selectedNodeId, onNodeClick, onCanvasClick }: V2GraphViewProps) {
    const [flowNodes, setFlowNodes, onNodesChange] = useNodesState<Node>([])
    const [flowEdges, setFlowEdges, onEdgesChange] = useEdgesState<Edge>([])
    const [layoutPending, setLayoutPending] = useState(true)

    // 构建未布局的 React Flow 节点（位置先空着，ELK 跑完再回填）
    const rawNodes = useMemo<Node[]>(() => {
        return kgNodes.map((n) => ({
            id: n.id,
            type: 'custom',
            position: { x: 0, y: 0 },
            data: kgNodeToCustomNodeData(n, kgEdges, {
                isSelected: n.id === selectedNodeId,
                onNodeClick,
            }),
        }))
    }, [kgNodes, kgEdges, selectedNodeId, onNodeClick])

    const rawEdges = useMemo<Edge[]>(() => {
        return kgEdges.map((e, i) => ({
            id: `${e.source}-${e.target}-${e.label}-${i}`,
            source: e.source,
            target: e.target,
            type: 'default',
            data: { label: e.label },
            style: {
                stroke: 'var(--color-edge, rgba(212,165,116,0.30))',
                strokeWidth: 1,
            },
        }))
    }, [kgEdges])

    // ELK 异步布局：节点 / 边变化都重新跑一次
    useEffect(() => {
        let cancelled = false
        if (rawNodes.length === 0) {
            setFlowNodes([])
            setFlowEdges([])
            setLayoutPending(false)
            return
        }
        setLayoutPending(true)

        const elkInput: ElkInput = {
            id: 'root',
            children: rawNodes.map((n) => ({ id: n.id, width: NODE_WIDTH, height: NODE_HEIGHT })),
            edges: rawEdges.map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
        }

        ; (async () => {
            try {
                const positions = await applyElkLayout(elkInput)
                if (cancelled) return
                const positioned = rawNodes.map((n) => {
                    const p = positions.get(n.id)
                    return p ? { ...n, position: { x: p.x, y: p.y } } : n
                })
                setFlowNodes(positioned)
                setFlowEdges(rawEdges)
                setLayoutPending(false)
            } catch (err) {
                console.error('[V2GraphView] ELK layout failed:', err)
                // 兜底：用网格布局
                const cols = Math.ceil(Math.sqrt(rawNodes.length))
                const fallback = rawNodes.map((n, i) => ({
                    ...n,
                    position: { x: (i % cols) * (NODE_WIDTH + 40), y: Math.floor(i / cols) * (NODE_HEIGHT + 40) },
                }))
                setFlowNodes(fallback)
                setFlowEdges(rawEdges)
                setLayoutPending(false)
            }
        })()

        return () => { cancelled = true }
    }, [rawNodes, rawEdges, setFlowNodes, setFlowEdges])

    const handlePaneClick = useCallback(() => {
        onCanvasClick?.()
    }, [onCanvasClick])

    return (
        <div className="relative h-full w-full">
            {layoutPending && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                    <div className="rounded-lg border border-border/40 bg-card/80 px-4 py-2 text-xs text-muted-foreground backdrop-blur">
                        正在布局…
                    </div>
                </div>
            )}
            <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onPaneClick={handlePaneClick}
                nodeTypes={nodeTypes}
                fitView
                fitViewOptions={{ padding: 0.18, maxZoom: 1.4 }}
                minZoom={0.1}
                maxZoom={2.5}
                proOptions={{ hideAttribution: true }}
            >
                <Background
                    variant={BackgroundVariant.Dots}
                    gap={28}
                    size={1}
                    color="var(--color-edge-dot, rgba(212,165,116,0.15))"
                />
                <Controls position="bottom-left" />
                <MiniMap
                    position="bottom-right"
                    nodeStrokeColor="var(--color-accent, #d4a574)"
                    nodeColor="var(--color-panel, #141414)"
                    maskColor="rgba(0,0,0,0.6)"
                    pannable
                    zoomable
                />
            </ReactFlow>
        </div>
    )
}
