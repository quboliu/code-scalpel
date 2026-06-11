'use client'

// Day 2-3 升级：在 Day 1 PoC 基础上加入 Layer 切换 / Container 折叠 / 嵌套 ELK 布局。
//
// 三档视图：
//   1. overview (activeLayerId === null)：把节点按 Layer 分组，每个 Layer 渲染一个
//      LayerClusterNode 大盒子。点击 cluster 切到该 layer。
//   2. layer-detail (activeLayerId 设置)：进入某个 Layer 内部，节点按
//      文件夹路径 / Louvain 社区聚合成 ContainerNode。默认折叠。
//   3. container-expanded：用户展开 container 后，container 大盒子里浮着
//      内部 CustomNode 卡片（嵌套 ELK 布局，子节点位置在父框内）。
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
    ReactFlow,
    ReactFlowProvider,
    Background,
    BackgroundVariant,
    Controls,
    MiniMap,
    MarkerType,
    type Node,
    type Edge,
    useNodesState,
    useEdgesState,
    useReactFlow,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import type { LayoutCommunity, LayoutCommunityEdge } from '@/lib/api'
import type { KGNode, KGEdge } from '../lib/types'
import { kgNodeToCustomNodeData } from '../lib/kgNodeAdapter'
import { applyElkLayout, NODE_WIDTH, NODE_HEIGHT, type ElkInput, type ElkInputNode } from '../lib/elkLayout'
import { deriveGroups, type GraphGroup, type GraphViewMode, type GroupDerivation } from '../lib/graphGroup'
import { deriveContainers, type DerivedContainer } from '../lib/containers'
import { deterministicLane, semanticClass, type EdgeSpan } from '../lib/mapEdges'
import CustomNode from './nodes/CustomNode'
import ContainerNode from './nodes/ContainerNode'
import LayerClusterNode from './nodes/LayerClusterNode'
import DeterministicEdge from './edges/DeterministicEdge'

const nodeTypes = {
    custom: CustomNode,
    container: ContainerNode,
    'layer-cluster': LayerClusterNode,
}

const edgeTypes = {
    deterministic: DeterministicEdge,
}

const LAYER_CLUSTER_WIDTH = 320
const LAYER_CLUSTER_HEIGHT = 140
const CONTAINER_FOLDED_W = 260
const CONTAINER_FOLDED_H = 70
const MAX_RENDERED_EDGES = 1000

export type V2ViewMode = 'overview' | 'layer-detail'

interface V2GraphViewProps {
    nodes: KGNode[]
    edges: KGEdge[]
    selectedNodeId: string | null
    /** 'package'（默认）或 'layer'（启发式）；决定 deriveGroups 走哪条路径 */
    viewMode: GraphViewMode
    activeLayerId: string | null
    expandedContainers: Set<string>
    onLayerSelect: (layerId: string | null) => void
    onContainerToggle: (containerId: string) => void
    onNodeClick?: (nodeId: string) => void
    onCanvasClick?: () => void
    /** B5: 节点右键回调，给 page 拿屏幕坐标 + nodeId 用于渲染 NodeContextMenu */
    onNodeContextMenu?: (e: { clientX: number; clientY: number; nodeId: string }) => void
    /** 派生的 group 列表给 LayerTabs 用 */
    onGroupsDerived?: (groups: GraphGroup[]) => void
    graphVersion?: string
    layoutVersion?: string
    layoutCommunities?: LayoutCommunity[]
    layoutCommunityEdges?: LayoutCommunityEdge[]
    layoutFallback?: boolean
}

export function V2GraphView(props: V2GraphViewProps) {
    return (
        <ReactFlowProvider>
            <V2GraphInner {...props} />
        </ReactFlowProvider>
    )
}

function V2GraphInner({
    nodes: kgNodes,
    edges: kgEdges,
    selectedNodeId,
    viewMode,
    activeLayerId,
    expandedContainers,
    onLayerSelect,
    onContainerToggle,
    onNodeClick,
    onCanvasClick,
    onNodeContextMenu,
    onGroupsDerived,
    graphVersion,
    layoutVersion,
    layoutCommunities,
    layoutCommunityEdges,
    layoutFallback,
}: V2GraphViewProps) {
    const [flowNodes, setFlowNodes, onNodesChange] = useNodesState<Node>([])
    const [flowEdges, setFlowEdges, onEdgesChange] = useEdgesState<Edge>([])
    const [layoutPending, setLayoutPending] = useState(true)
    const { fitView } = useReactFlow()
    const hasPrecomputedLayout = useMemo(() => {
        if (!graphVersion || !layoutVersion || graphVersion !== layoutVersion) return false
        return kgNodes.some((n) => typeof n.layoutX === 'number' && typeof n.layoutY === 'number')
    }, [graphVersion, layoutVersion, kgNodes])
    const shouldUsePrecomputed = hasPrecomputedLayout && !layoutFallback

    /** 步骤 1：按 viewMode 派生顶层分组（package or layer）—— 喂 overview 模式 + LayerTabs */
    const groupDerivation = useMemo<GroupDerivation>(() => deriveGroups(kgNodes, viewMode), [kgNodes, viewMode])
    useEffect(() => {
        if (!onGroupsDerived) return
        if (shouldUsePrecomputed && layoutCommunities && layoutCommunities.length > 0) {
            onGroupsDerived(layoutCommunities.map((c) => ({
                id: c.id,
                name: c.id,
                description: `${c.node_count} nodes`,
                accent: 'var(--color-accent, #d4a574)',
                nodeIds: kgNodes.filter((n) => n.communityId === c.id).map((n) => n.id),
            })))
            return
        }
        onGroupsDerived(groupDerivation.groups)
    }, [groupDerivation, kgNodes, layoutCommunities, onGroupsDerived, shouldUsePrecomputed])

    /** 选中节点对应的邻居集合（含自身），用于"选中态高亮入出边 + dim 不相关节点" */
    const neighborhood = useMemo(() => {
        if (!selectedNodeId) return { neighbors: new Set<string>(), incidentEdgeKeys: new Set<string>() }
        const neighbors = new Set<string>([selectedNodeId])
        const incidentEdgeKeys = new Set<string>()
        for (const e of kgEdges) {
            if (e.source === selectedNodeId) {
                neighbors.add(e.target)
                incidentEdgeKeys.add(`${e.source}|${e.target}|${e.label}`)
            } else if (e.target === selectedNodeId) {
                neighbors.add(e.source)
                incidentEdgeKeys.add(`${e.source}|${e.target}|${e.label}`)
            }
        }
        return { neighbors, incidentEdgeKeys }
    }, [selectedNodeId, kgEdges])

    /** 步骤 2：根据 viewMode 算出本帧要渲染的 (RF nodes, RF edges) */
    const buildResult = useMemo(() => {
        if (kgNodes.length === 0) return { rfNodes: [] as Node[], rfEdges: [] as Edge[], elkInput: null as ElkInput | null }

        if (shouldUsePrecomputed && activeLayerId === null && layoutCommunities && layoutCommunities.length > 0) {
            return buildL1Communities(layoutCommunities, layoutCommunityEdges ?? [], onLayerSelect)
        }
        if (shouldUsePrecomputed && activeLayerId !== null) {
            return buildPrecomputedCommunityDetail(
                activeLayerId,
                kgNodes,
                kgEdges,
                expandedContainers,
                selectedNodeId,
                neighborhood,
                onContainerToggle,
                onNodeClick,
            )
        }

        if (activeLayerId === null) {
            // ── Overview 模式：每个 group 一个大盒子 ──
            return buildOverview(groupDerivation.groups, kgEdges, onLayerSelect)
        }

        // ── Group detail 模式 ──
        const inGroup = groupDerivation.groups.find((g) => g.id === activeLayerId)
        if (!inGroup) return { rfNodes: [], rfEdges: [], elkInput: null }
        const groupNodeIdSet = new Set(inGroup.nodeIds)
        const groupNodes = kgNodes.filter((n) => groupNodeIdSet.has(n.id))
        const groupEdges = kgEdges.filter((e) => groupNodeIdSet.has(e.source) && groupNodeIdSet.has(e.target))

        return buildLayerDetail(groupNodes, groupEdges, expandedContainers, selectedNodeId, neighborhood, onContainerToggle, onNodeClick)
    }, [kgNodes, kgEdges, shouldUsePrecomputed, layoutCommunities, layoutCommunityEdges, groupDerivation, activeLayerId, expandedContainers, selectedNodeId, neighborhood, onLayerSelect, onContainerToggle, onNodeClick])

    /** 步骤 3：ELK 异步布局 → 回填位置 */
    useEffect(() => {
        let cancelled = false
        if (buildResult.rfNodes.length === 0) {
            setFlowNodes([])
            setFlowEdges([])
            setLayoutPending(false)
            return
        }
        if (!buildResult.elkInput) {
            setFlowNodes(buildResult.rfNodes)
            setFlowEdges(buildResult.rfEdges)
            setLayoutPending(false)
            requestAnimationFrame(() => fitView({ padding: 0.18, maxZoom: 1.4, duration: 320 }))
            return
        }
        setLayoutPending(true)

        ;(async () => {
            try {
                const elkStart = performance.now()
                const positions = await applyElkLayout(buildResult.elkInput!)
                const elkMs = Math.round(performance.now() - elkStart)
                console.log(`[V2GraphView] ELK layout: ${buildResult.rfNodes.length} nodes / ${buildResult.rfEdges.length} edges in ${elkMs}ms`)
                if (cancelled) return
                const positioned = buildResult.rfNodes.map((n) => {
                    const p = positions.get(n.id)
                    if (!p) return n
                    return {
                        ...n,
                        position: { x: p.x, y: p.y },
                        ...(p.width != null && p.height != null ? { width: p.width, height: p.height, style: { ...(n.style || {}), width: p.width, height: p.height } } : {}),
                    }
                })
                setFlowNodes(positioned)
                setFlowEdges(buildResult.rfEdges)
                setLayoutPending(false)
                // 切换视图时 fitView
                requestAnimationFrame(() => fitView({ padding: 0.18, maxZoom: 1.4, duration: 320 }))
            } catch (err) {
                console.error('[V2GraphView] ELK layout failed:', err)
                // 兜底网格
                const cols = Math.ceil(Math.sqrt(buildResult.rfNodes.length))
                const fallback = buildResult.rfNodes.map((n, i) => ({
                    ...n,
                    position: { x: (i % cols) * (NODE_WIDTH + 40), y: Math.floor(i / cols) * (NODE_HEIGHT + 40) },
                }))
                setFlowNodes(fallback)
                setFlowEdges(buildResult.rfEdges)
                setLayoutPending(false)
            }
        })()

        return () => { cancelled = true }
    }, [buildResult, setFlowNodes, setFlowEdges, fitView])

    const handlePaneClick = useCallback(() => {
        onCanvasClick?.()
    }, [onCanvasClick])

    /** ReactFlow 在节点上挂的 wrap div 会拦截 click——必须通过 onNodeClick 分发，
     *  否则节点内部的 onClick 不可靠（特别是 container 折叠展开按钮）。 */
    const handleNodeClickRF = useCallback((_: React.MouseEvent, node: Node) => {
        if (node.type === 'container') {
            onContainerToggle((node.data as any).containerId)
            return
        }
        if (node.type === 'layer-cluster') {
            if (String(node.id).startsWith('overflow:')) return
            onLayerSelect((node.data as any).layerId)
            return
        }
        if (node.type === 'custom') {
            onNodeClick?.(node.id)
        }
    }, [onContainerToggle, onLayerSelect, onNodeClick])

    /** B5: 右键节点 → 上抛屏幕坐标给 page 渲染 NodeContextMenu。
     *  React Flow 默认会触发浏览器右键菜单，必须 preventDefault。
     *  仅对 custom 节点弹菜单——LayerCluster / Container 没有节点操作。*/
    const handleNodeContextMenuRF = useCallback((event: React.MouseEvent, node: Node) => {
        if (node.type !== 'custom') return
        event.preventDefault()
        onNodeContextMenu?.({
            clientX: event.clientX,
            clientY: event.clientY,
            nodeId: node.id,
        })
    }, [onNodeContextMenu])

    return (
        <div className="relative h-full w-full">
            {(layoutPending || !shouldUsePrecomputed) && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                    <div className="rounded-lg border border-border/40 bg-card/80 px-4 py-2 text-xs text-muted-foreground backdrop-blur">
                        {shouldUsePrecomputed ? '正在布局…' : '布局生成中，正在使用临时布局'}
                    </div>
                </div>
            )}
            <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onPaneClick={handlePaneClick}
                onNodeClick={handleNodeClickRF}
                onNodeContextMenu={handleNodeContextMenuRF}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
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

function buildL1Communities(
    communities: LayoutCommunity[],
    communityEdges: LayoutCommunityEdge[],
    onLayerSelect: (id: string | null) => void,
): { rfNodes: Node[]; rfEdges: Edge[]; elkInput: ElkInput | null } {
    const rfNodes: Node[] = communities.map((c) => ({
        id: c.id,
        type: 'layer-cluster',
        position: { x: c.x, y: c.y },
        style: { width: LAYER_CLUSTER_WIDTH, height: LAYER_CLUSTER_HEIGHT },
        data: {
            layerId: c.id,
            name: c.id,
            description: `${c.node_count} nodes`,
            accent: 'var(--color-accent, #d4a574)',
            childCount: c.node_count,
            isActive: false,
            onClick: onLayerSelect,
        },
    }))
    const edges = capEdges(communityEdges, MAX_RENDERED_EDGES)
    const rfEdges: Edge[] = edges.visible.map((e, i) => {
        const semantic = semanticClass(e.semantic_class)
        const weight = Math.min(8, Math.max(1.5, Math.log(e.edge_count + 1)))
        return {
            id: `l1-${e.community_a}-${e.community_b}-${e.semantic_class}-${i}`,
            source: e.community_a,
            target: e.community_b,
            type: 'deterministic',
            data: {
                span: 'l1' satisfies EdgeSpan,
                semantic,
                lane: deterministicLane(e.community_a, e.community_b, e.semantic_class, i),
                weight,
                sourceId: e.community_a,
                targetId: e.community_b,
            },
            label: e.edge_count > 1 ? `${e.edge_count}` : undefined,
        }
    })
    if (edges.hidden > 0) {
        rfNodes.push(overflowNode(`+${edges.hidden}`, communities))
    }
    return { rfNodes, rfEdges, elkInput: null }
}

function buildPrecomputedCommunityDetail(
    communityId: string,
    kgNodes: KGNode[],
    kgEdges: KGEdge[],
    expandedContainers: Set<string>,
    selectedNodeId: string | null,
    neighborhood: { neighbors: Set<string>; incidentEdgeKeys: Set<string> },
    onContainerToggle: (id: string) => void,
    onNodeClick?: (id: string) => void,
): { rfNodes: Node[]; rfEdges: Edge[]; elkInput: ElkInput | null } {
    const communityNodes = kgNodes.filter((n) => n.communityId === communityId && typeof n.layoutX === 'number' && typeof n.layoutY === 'number')
    const nodeMap = new Map(communityNodes.map((n) => [n.id, n]))
    const communityNodeIds = new Set(nodeMap.keys())
    const communityEdges = kgEdges.filter((e) => communityNodeIds.has(e.source) && communityNodeIds.has(e.target))
    const files = groupNodesByFile(communityNodes)

    const rfNodes: Node[] = []
    const fileNodeIds = new Set<string>()
    files.forEach((file, idx) => {
        fileNodeIds.add(file.id)
        rfNodes.push({
            id: file.id,
            type: 'container',
            position: { x: file.x, y: file.y },
            style: { width: CONTAINER_FOLDED_W, height: CONTAINER_FOLDED_H },
            data: {
                containerId: file.id,
                name: file.name,
                childCount: file.nodes.length,
                strategy: 'folder',
                colorIndex: idx,
                isExpanded: expandedContainers.has(file.id),
                hasSearchHits: false,
                isDiffAffected: false,
                onToggle: onContainerToggle,
            },
        })
        if (!expandedContainers.has(file.id)) return
        for (const n of file.nodes) {
            if (n.type === 'File') continue
            const isSelected = n.id === selectedNodeId
            const isNeighbor = !isSelected && neighborhood.neighbors.has(n.id)
            const isSelectionFaded = !!selectedNodeId && !isSelected && !isNeighbor
            rfNodes.push({
                id: n.id,
                type: 'custom',
                position: { x: n.layoutX ?? file.x, y: n.layoutY ?? file.y },
                data: kgNodeToCustomNodeData(n, communityEdges, {
                    isSelected,
                    isNeighbor,
                    isSelectionFaded,
                    onNodeClick,
                }),
            })
        }
    })

    const expandedNodeIds = new Set(rfNodes.filter((n) => n.type === 'custom').map((n) => n.id))
    const fileByNodeId = new Map<string, string>()
    files.forEach((file) => file.nodes.forEach((n) => fileByNodeId.set(n.id, file.id)))
    const rawEdges: Edge[] = []
    const aggregate = new Map<string, { source: string; target: string; label: string; count: number; semantic: ReturnType<typeof semanticClass> }>()

    communityEdges.forEach((e, i) => {
        const sourceFile = fileByNodeId.get(e.source)
        const targetFile = fileByNodeId.get(e.target)
        if (!sourceFile || !targetFile) return
        if (expandedNodeIds.has(e.source) && expandedNodeIds.has(e.target) && sourceFile === targetFile) {
            const semantic = semanticClass(e.label)
            rawEdges.push({
                id: `l3-${e.source}-${e.target}-${e.label}-${i}`,
                source: e.source,
                target: e.target,
                type: 'deterministic',
                data: {
                    span: 'l3' satisfies EdgeSpan,
                    semantic,
                    lane: deterministicLane(e.source, e.target, e.label, i),
                    sourceId: e.source,
                    targetId: e.target,
                },
            })
            return
        }
        if (sourceFile === targetFile || !fileNodeIds.has(sourceFile) || !fileNodeIds.has(targetFile)) return
        const semantic = semanticClass(e.label)
        const key = `${sourceFile}|${targetFile}|${semantic}`
        const existing = aggregate.get(key)
        if (existing) {
            existing.count++
        } else {
            aggregate.set(key, { source: sourceFile, target: targetFile, label: e.label, count: 1, semantic })
        }
    })

    Array.from(aggregate.values()).forEach((e, i) => {
        rawEdges.push({
            id: `l2-${e.source}-${e.target}-${e.semantic}-${i}`,
            source: e.source,
            target: e.target,
            type: 'deterministic',
            data: {
                span: 'l2' satisfies EdgeSpan,
                semantic: e.semantic,
                lane: deterministicLane(e.source, e.target, e.label, i),
                weight: Math.min(5, Math.max(1, Math.log(e.count + 1))),
                sourceId: e.source,
                targetId: e.target,
            },
            label: e.count > 1 ? `${e.count}` : undefined,
        })
    })

    const capped = capEdges(rawEdges, MAX_RENDERED_EDGES)
    if (capped.hidden > 0) {
        rfNodes.push(overflowNode(`+${capped.hidden}`, files))
    }
    return { rfNodes, rfEdges: capped.visible, elkInput: null }
}

function groupNodesByFile(nodes: KGNode[]) {
    const groups = new Map<string, KGNode[]>()
    for (const n of nodes) {
        const raw = n.raw || {}
        const file = typeof raw.file === 'string' && raw.file.trim() ? raw.file.trim() : (n.type === 'File' ? n.label : `nofile:${n.package || 'unknown'}`)
        const arr = groups.get(file) ?? []
        arr.push(n)
        groups.set(file, arr)
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0])).map(([file, group]) => {
        const positioned = group.filter((n) => typeof n.layoutX === 'number' && typeof n.layoutY === 'number')
        const fileNode = positioned.find((n) => n.type === 'File')
        const x = fileNode?.layoutX ?? average(positioned.map((n) => n.layoutX ?? 0))
        const y = fileNode?.layoutY ?? average(positioned.map((n) => n.layoutY ?? 0))
        return {
            id: `file:${file}`,
            name: file.split('/').pop() || file,
            x,
            y,
            nodes: group.sort((a, b) => a.id.localeCompare(b.id)),
        }
    })
}

function average(values: number[]) {
    if (values.length === 0) return 0
    return values.reduce((sum, v) => sum + v, 0) / values.length
}

function capEdges<T>(edges: T[], maxEdges: number): { visible: T[]; hidden: number } {
    if (edges.length <= maxEdges) return { visible: edges, hidden: 0 }
    return { visible: edges.slice(0, maxEdges), hidden: edges.length - maxEdges }
}

function overflowNode(label: string, anchors: Array<{ x?: number; y?: number; X?: number; Y?: number }>): Node {
    const last = anchors[anchors.length - 1]
    const x = Number(last?.x ?? last?.X ?? 0) + 380
    const y = Number(last?.y ?? last?.Y ?? 0)
    return {
        id: `overflow:${label}`,
        type: 'layer-cluster',
        position: { x, y },
        style: { width: 180, height: 90 },
        data: {
            layerId: `overflow:${label}`,
            name: label,
            description: 'hidden edges',
            accent: 'var(--color-muted-foreground, #94a3b8)',
            childCount: 0,
            isActive: false,
            onClick: () => {},
        },
    }
}

/** Overview：N 个 LayerClusterNode 大盒子 + 跨组聚合边 */
function buildOverview(
    groups: GraphGroup[],
    kgEdges: KGEdge[],
    onLayerSelect: (id: string | null) => void,
): { rfNodes: Node[]; rfEdges: Edge[]; elkInput: ElkInput } {
    const nodeIdToLayer = new Map<string, string>()
    for (const g of groups) {
        for (const id of g.nodeIds) nodeIdToLayer.set(id, g.id)
    }
    const rfNodes: Node[] = groups.map((g) => ({
        id: g.id,
        type: 'layer-cluster',
        position: { x: 0, y: 0 },
        style: { width: LAYER_CLUSTER_WIDTH, height: LAYER_CLUSTER_HEIGHT },
        data: {
            layerId: g.id,
            name: g.name,
            description: g.description,
            accent: g.accent,
            childCount: g.nodeIds.length,
            isActive: false,
            onClick: onLayerSelect,
        },
    }))

    // 聚合跨 Layer 边：把节点级边累加到 layer 级（source layer, target layer）
    const aggregated = new Map<string, number>()
    for (const e of kgEdges) {
        const s = nodeIdToLayer.get(e.source)
        const t = nodeIdToLayer.get(e.target)
        if (!s || !t || s === t) continue
        const key = `${s}→${t}`
        aggregated.set(key, (aggregated.get(key) ?? 0) + 1)
    }
    const rfEdges: Edge[] = Array.from(aggregated.entries()).map(([key, count]) => {
        const [src, tgt] = key.split('→')
        const stroke = 'var(--color-edge, rgba(212,165,116,0.30))'
        const w = Math.min(1 + Math.log2(count + 1), 5)
        return {
            id: `agg-${key}`,
            source: src,
            target: tgt,
            type: 'smoothstep',
            data: { label: String(count) },
            style: { stroke, strokeWidth: w },
            markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 16, height: 16 },
            label: count > 1 ? `${count}` : undefined,
            labelStyle: { fill: 'var(--color-text-muted, #6b5f53)', fontSize: 10 },
            labelBgStyle: { fill: 'var(--color-panel, #141414)' },
            labelBgPadding: [4, 2] as [number, number],
            labelBgBorderRadius: 4,
        }
    })

    const elkInput: ElkInput = {
        id: 'root',
        children: rfNodes.map((n) => ({ id: n.id, width: LAYER_CLUSTER_WIDTH, height: LAYER_CLUSTER_HEIGHT })),
        edges: rfEdges.map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
        layoutOptions: {
            'elk.algorithm': 'layered',
            'elk.direction': 'DOWN',
            'elk.spacing.nodeNode': '80',
            'elk.layered.spacing.nodeNodeBetweenLayers': '120',
        },
    }

    return { rfNodes, rfEdges, elkInput }
}

/** Layer detail：本层内的节点按 container 聚合，container 默认折叠，展开后嵌套子节点 */
function buildLayerDetail(
    layerNodes: KGNode[],
    layerEdges: KGEdge[],
    expandedContainers: Set<string>,
    selectedNodeId: string | null,
    neighborhood: { neighbors: Set<string>; incidentEdgeKeys: Set<string> },
    onContainerToggle: (id: string) => void,
    onNodeClick?: (id: string) => void,
): { rfNodes: Node[]; rfEdges: Edge[]; elkInput: ElkInput } {
    const { containers, ungrouped } = deriveContainers(layerNodes, layerEdges)
    const nodeMap = new Map(layerNodes.map((n) => [n.id, n]))

    // 给每个 container 分配 colorIndex（稳定）
    const orderedContainers = [...containers].sort((a, b) => a.id.localeCompare(b.id))

    const rfNodes: Node[] = []
    const elkChildren: ElkInputNode[] = []

    orderedContainers.forEach((c, idx) => {
        const isExpanded = expandedContainers.has(c.id)
        const childCount = c.nodeIds.length

        if (!isExpanded) {
            // 折叠态：container 是一个 CONTAINER_FOLDED_W × CONTAINER_FOLDED_H 大盒子，没有 children
            rfNodes.push({
                id: c.id,
                type: 'container',
                position: { x: 0, y: 0 },
                style: { width: CONTAINER_FOLDED_W, height: CONTAINER_FOLDED_H },
                data: {
                    containerId: c.id,
                    name: c.name,
                    childCount,
                    strategy: c.strategy,
                    colorIndex: idx,
                    isExpanded: false,
                    hasSearchHits: false,
                    isDiffAffected: false,
                    onToggle: onContainerToggle,
                },
            })
            elkChildren.push({ id: c.id, width: CONTAINER_FOLDED_W, height: CONTAINER_FOLDED_H })
        } else {
            // 展开态：container 是一个嵌套 ELK 节点，children 是子节点
            const containerHeaderH = 44   // 头部高度
            const padding = 16            // 内边距
            const innerChildren: ElkInputNode[] = c.nodeIds.map((nid) => ({
                id: nid,
                width: NODE_WIDTH,
                height: NODE_HEIGHT,
            }))
            elkChildren.push({
                id: c.id,
                children: innerChildren,
                // ELK 会根据 children 自动算出 width/height，但给一个 minimum 让 padding 合理
            })

            // RF 容器节点（位置先 0,0，ELK 算完回填）
            rfNodes.push({
                id: c.id,
                type: 'container',
                position: { x: 0, y: 0 },
                data: {
                    containerId: c.id,
                    name: c.name,
                    childCount,
                    strategy: c.strategy,
                    colorIndex: idx,
                    isExpanded: true,
                    hasSearchHits: false,
                    isDiffAffected: false,
                    onToggle: onContainerToggle,
                },
            })

            // RF 子节点
            for (const nid of c.nodeIds) {
                const n = nodeMap.get(nid)
                if (!n) continue
                const isSelected = nid === selectedNodeId
                const isNeighbor = !isSelected && neighborhood.neighbors.has(nid)
                // selectionFaded：有选中节点但本节点既不是选中也不是邻居
                const isSelectionFaded = !!selectedNodeId && !isSelected && !isNeighbor
                rfNodes.push({
                    id: nid,
                    type: 'custom',
                    position: { x: 0, y: 0 },
                    data: kgNodeToCustomNodeData(n, layerEdges, {
                        isSelected,
                        isNeighbor,
                        isSelectionFaded,
                        onNodeClick,
                    }),
                })
            }
        }
    })

    // ungrouped 节点直接平铺
    for (const nid of ungrouped) {
        const n = nodeMap.get(nid)
        if (!n) continue
        const isSelected = nid === selectedNodeId
        const isNeighbor = !isSelected && neighborhood.neighbors.has(nid)
        const isSelectionFaded = !!selectedNodeId && !isSelected && !isNeighbor
        rfNodes.push({
            id: nid,
            type: 'custom',
            position: { x: 0, y: 0 },
            data: kgNodeToCustomNodeData(n, layerEdges, {
                isSelected, isNeighbor, isSelectionFaded,
                onNodeClick,
            }),
        })
        elkChildren.push({ id: nid, width: NODE_WIDTH, height: NODE_HEIGHT })
    }

    // 边（只渲染同层内边）。selected 状态下相关边金棕高亮，其余 dim
    const rfEdges: Edge[] = layerEdges.map((e, i) => {
        const key = `${e.source}|${e.target}|${e.label}`
        const isIncident = neighborhood.incidentEdgeKeys.has(key)
        const hasSelection = !!selectedNodeId
        const stroke = hasSelection
            ? (isIncident ? 'var(--color-accent, #d4a574)' : 'var(--color-edge-dim, rgba(212,165,116,0.08))')
            : 'var(--color-edge, rgba(212,165,116,0.30))'
        const strokeWidth = hasSelection && isIncident ? 2 : 1
        return {
            id: `${e.source}-${e.target}-${e.label}-${i}`,
            source: e.source,
            target: e.target,
            type: 'smoothstep',
            data: { label: e.label },
            style: { stroke, strokeWidth },
            markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 14, height: 14 },
            animated: hasSelection && isIncident,
        }
    })

    const elkInput: ElkInput = {
        id: 'root',
        children: elkChildren,
        edges: rfEdges
            // ELK 顶层 edges 只能引用顶层 / 嵌套 children 的 id（都是有效的）
            .map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
        layoutOptions: {
            'elk.algorithm': 'layered',
            'elk.direction': 'DOWN',
            'elk.spacing.nodeNode': '40',
            'elk.layered.spacing.nodeNodeBetweenLayers': '60',
            'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
            'elk.padding': '[top=44,left=16,bottom=16,right=16]', // container 内边距 (留出 header 高度)
        },
    }

    return { rfNodes, rfEdges, elkInput }
}
