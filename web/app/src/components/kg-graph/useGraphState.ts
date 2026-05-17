'use client'

import { useCallback, useRef, useState } from 'react'
import type { KGNode, KGEdge, GraphState, GraphStats, OverflowNode } from '@/app/(dashboard)/codesets/[id]/graph/_legacy/lib/types'
import { createGraphState, getNodeTypeStyle, getEdgeTypeStyle, EMPTY_STATS, MAX_HORIZONTAL } from '@/app/(dashboard)/codesets/[id]/graph/_legacy/lib/types'
import { type ZoomLevel, DEFAULT_ZOOM_LEVEL, ZOOM_LEVEL_TYPES, ZOOM_LEVEL_LIMITS, isTypeVisibleAt } from '@/app/(dashboard)/codesets/[id]/graph/_legacy/lib/zoomLevels'
import { computeWorldLayout, type WorldLayout } from '@/app/(dashboard)/codesets/[id]/graph/_legacy/lib/worldLayout'

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface GraphStateActions {
    /** Internal state ref – read-only access for rendering */
    stateRef: React.MutableRefObject<GraphState>
    /** Currently visible nodes as KGNode[] (for passing to GraphRenderer) */
    visibleNodes: KGNode[]
    /** Currently visible edges as KGEdge[] (filtered to visible nodes) */
    visibleEdges: KGEdge[]
    /** Extra G6-ready overflow nodes */
    overflowG6Nodes: any[]
    /** Extra G6-ready overflow edges */
    overflowG6Edges: any[]
    /** Computed stats */
    stats: GraphStats
    /** Available packages */
    packageOptions: string[]
    /** Whether data has been loaded */
    hasData: boolean
    /** Bump counter – changes when graph needs re-render */
    version: number

    /* ── Mutations ── */
    /** Load raw data (from API response) into state */
    loadData: (nodes: KGNode[], edges: KGEdge[]) => void
    /** Expand a node's neighbors */
    expandNode: (nodeId: string, depth?: number) => void
    /** Collapse a node */
    collapseNode: (nodeId: string) => void
    /** Show a node (make visible + optionally expand) */
    showNode: (nodeId: string, expand?: boolean) => void
    /**
     * Show hierarchical view (packages → children).
     * @param level 可选的缩放档位（city/district/building）。缺省 'district'，等同旧行为。
     */
    showHierarchicalView: (level?: ZoomLevel) => void
    /** Handle overflow node click (reveal next batch) */
    handleOverflowClick: (overflowNodeId: string) => void
    /** Clear all visible nodes and expanded state */
    clearVisible: () => void
    /** Hide a single node */
    hideNode: (nodeId: string) => void
    /** Check if a node is expanded */
    isExpanded: (nodeId: string) => boolean
    /** Check if a node is an overflow virtual node */
    isOverflowNode: (nodeId: string) => boolean
    /** Get node by ID */
    getNode: (nodeId: string) => KGNode | undefined
    /** Get node label by ID */
    getNodeLabel: (nodeId: string) => string
    /** Get outgoing edges for a node */
    getOutEdges: (nodeId: string) => KGEdge[]
    /** Get incoming edges for a node */
    getInEdges: (nodeId: string) => KGEdge[]
    /** Set package filter */
    setPackageFilter: (pkg: string) => void
    /** Current package filter */
    packageFilter: string
    /** Search nodes by query */
    searchNodes: (query: string) => KGNode[]
    /** Undo last graph operation */
    undo: () => void
    /** Redo last undone operation */
    redo: () => void
    /** Whether undo is available */
    canUndo: boolean
    /** Whether redo is available */
    canRedo: boolean
    /**
     * 固定世界坐标布局（空间恒常性）。loadData 时对全量图算一次，之后永不重算。
     * city-map 模式下 GraphRenderer 用它做"禁用 G6 layout + 节点读固定 x/y"。
     * 数据未加载时为 null。
     */
    worldLayout: WorldLayout | null
}

/* ------------------------------------------------------------------ */
/*  Hook                                                               */
/* ------------------------------------------------------------------ */

type Snapshot = {
    visibleNodes: Set<string>
    expandedNodes: Set<string>
    overflowNodes: Map<string, OverflowNode>
}

const MAX_HISTORY = 30

export function useGraphState(): GraphStateActions {
    const stateRef = useRef<GraphState>(createGraphState())
    const packageFilterRef = useRef('')
    const [version, setVersion] = useState(0)
    const [stats, setStats] = useState<GraphStats>(EMPTY_STATS)
    const [packageOptions, setPackageOptions] = useState<string[]>([])
    const [packageFilter, setPackageFilterState] = useState('')

    // ─── Undo/Redo history ───
    const historyRef = useRef<Snapshot[]>([])
    const historyIndexRef = useRef(-1)
    const [canUndo, setCanUndo] = useState(false)
    const [canRedo, setCanRedo] = useState(false)
    const [hasData, setHasData] = useState(false)
    // 固定世界坐标：loadData 时算一次，存 ref；version bump 后随 return 对象透出
    const worldLayoutRef = useRef<WorldLayout | null>(null)

    const bump = useCallback(() => setVersion(v => v + 1), [])

    const takeSnapshot = useCallback((): Snapshot => {
        const state = stateRef.current
        return {
            visibleNodes: new Set(state.visibleNodes),
            expandedNodes: new Set(state.expandedNodes),
            overflowNodes: new Map(state.overflowNodes),
        }
    }, [])

    const pushHistory = useCallback(() => {
        const snap = takeSnapshot()
        const idx = historyIndexRef.current
        // Truncate any future redo history
        historyRef.current = historyRef.current.slice(0, idx + 1)
        historyRef.current.push(snap)
        // Limit history size
        if (historyRef.current.length > MAX_HISTORY) {
            historyRef.current = historyRef.current.slice(historyRef.current.length - MAX_HISTORY)
        }
        historyIndexRef.current = historyRef.current.length - 1
        setCanUndo(historyIndexRef.current > 0)
        setCanRedo(false)
    }, [takeSnapshot])

    // restoreSnapshot is defined after computeStats (used in undo/redo below)

    // Wrap bump to also push history
    const bumpWithHistory = useCallback(() => {
        pushHistory()
        bump()
    }, [pushHistory, bump])

    /* ── Stats ── */
    const computeStats = useCallback(() => {
        const state = stateRef.current
        const visible = state.visibleNodes
        const visibleEdgesList = state.allEdges.filter(e => visible.has(e.source) && visible.has(e.target))

        const nodeTypeCounts = new Map<string, number>()
        visible.forEach(id => {
            const n = state.nodeMap.get(id)
            if (n) { const t = n.type || 'Unknown'; nodeTypeCounts.set(t, (nodeTypeCounts.get(t) || 0) + 1) }
        })

        const edgeTypeCounts = new Map<string, number>()
        visibleEdgesList.forEach(e => { const t = e.label || 'Unknown'; edgeTypeCounts.set(t, (edgeTypeCounts.get(t) || 0) + 1) })

        const pkgCounts = new Map<string, number>()
        visible.forEach(id => {
            const n = state.nodeMap.get(id)
            if (n) { const p = n.package || 'unknown'; pkgCounts.set(p, (pkgCounts.get(p) || 0) + 1) }
        })

        const inDeg = new Map<string, number>()
        const outDeg = new Map<string, number>()
        visible.forEach(id => { inDeg.set(id, 0); outDeg.set(id, 0) })
        visibleEdgesList.forEach(e => {
            outDeg.set(e.source, (outDeg.get(e.source) || 0) + 1)
            inDeg.set(e.target, (inDeg.get(e.target) || 0) + 1)
        })

        let maxIn: { label: string; degree: number } | null = null
        let maxOut: { label: string; degree: number } | null = null
        let isolatedNodes = 0
        let totalDeg = 0
        visible.forEach(id => {
            const ind = inDeg.get(id) || 0
            const outd = outDeg.get(id) || 0
            totalDeg += ind + outd
            if (ind === 0 && outd === 0) isolatedNodes++
            const label = state.nodeMap.get(id)?.displayLabel || id
            if (!maxIn || ind > maxIn.degree) maxIn = { label, degree: ind }
            if (!maxOut || outd > maxOut.degree) maxOut = { label, degree: outd }
        })

        const n = visible.size
        setStats({
            totalNodes: state.allNodes.length,
            totalEdges: state.allEdges.length,
            visibleNodes: n,
            visibleEdges: visibleEdgesList.length,
            nodeTypeDist: Array.from(nodeTypeCounts.entries()).map(([type, count]) => ({ type, count, color: getNodeTypeStyle(type).color })).sort((a, b) => b.count - a.count),
            edgeTypeDist: Array.from(edgeTypeCounts.entries()).map(([type, count]) => ({ type, count, color: getEdgeTypeStyle(type).color })).sort((a, b) => b.count - a.count),
            packageDist: Array.from(pkgCounts.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
            avgDegree: n > 0 ? totalDeg / n : 0,
            maxInDegree: maxIn,
            maxOutDegree: maxOut,
            isolatedNodes,
            density: n > 1 ? visibleEdgesList.length / (n * (n - 1)) : 0,
        })
    }, [])

    /* ── Helpers ── */
    const pickTopByDegree = useCallback((nodes: KGNode[], limit: number): KGNode[] => {
        const state = stateRef.current
        return nodes
            .map(n => ({ node: n, degree: (state.edgesBySource.get(n.id) || []).length + (state.edgesByTarget.get(n.id) || []).length }))
            .sort((a, b) => b.degree - a.degree)
            .slice(0, limit)
            .map(x => x.node)
    }, [])

    const isReachableWithout = useCallback((targetId: string, excludeNodeId: string): boolean => {
        return (stateRef.current.edgesByTarget.get(targetId) || []).some(
            e => e.source !== excludeNodeId && stateRef.current.visibleNodes.has(e.source)
        )
    }, [])

    const collectDescendants = useCallback((nodeId: string, result: Set<string>) => {
        (stateRef.current.edgesBySource.get(nodeId) || []).forEach(e => {
            if (!result.has(e.target) && stateRef.current.visibleNodes.has(e.target)) {
                result.add(e.target)
                collectDescendants(e.target, result)
            }
        })
    }, [])

    /* ── Mutations ── */
    const expandNode = useCallback((nodeId: string, depth = 1) => {
        if (depth <= 0) return
        const state = stateRef.current
        state.expandedNodes.add(nodeId)
        state.visibleNodes.add(nodeId)
        const sel = packageFilterRef.current

        const candidates: string[] = []
        ;(state.edgesBySource.get(nodeId) || []).forEach(e => {
            const tn = state.nodeMap.get(e.target)
            if (tn && (!sel || tn.package === sel) && !state.visibleNodes.has(e.target)) candidates.push(e.target)
        })
        ;(state.edgesByTarget.get(nodeId) || []).forEach(e => {
            const sn = state.nodeMap.get(e.source)
            if (sn && (!sel || sn.package === sel) && !state.visibleNodes.has(e.source)) candidates.push(e.source)
        })
        const unique = Array.from(new Set(candidates))

        const visible = unique.slice(0, MAX_HORIZONTAL)
        visible.forEach(id => {
            state.visibleNodes.add(id)
            if (depth > 1 && !state.expandedNodes.has(id)) expandNode(id, depth - 1)
        })

        const overflowId = `${nodeId}-overflow`
        if (unique.length > MAX_HORIZONTAL) {
            state.overflowNodes.set(overflowId, { id: overflowId, parentId: nodeId, hiddenCount: unique.length - MAX_HORIZONTAL, hiddenNodeIds: unique.slice(MAX_HORIZONTAL) })
        } else {
            state.overflowNodes.delete(overflowId)
        }
    }, [])

    const collapseNode = useCallback((nodeId: string) => {
        const state = stateRef.current
        state.expandedNodes.delete(nodeId)
        const nodesToRemove = new Set<string>()
        ;(state.edgesBySource.get(nodeId) || []).forEach(e => {
            if (!isReachableWithout(e.target, nodeId)) {
                nodesToRemove.add(e.target)
                collectDescendants(e.target, nodesToRemove)
            }
        })
        nodesToRemove.forEach(id => {
            state.visibleNodes.delete(id)
            state.expandedNodes.delete(id)
            state.overflowNodes.delete(`${id}-overflow`)
        })
        state.overflowNodes.delete(`${nodeId}-overflow`)
        computeStats()
        bump()
    }, [isReachableWithout, collectDescendants, computeStats, bumpWithHistory])

    const showNode = useCallback((nodeId: string, expand = true) => {
        const state = stateRef.current
        if (!state.nodeMap.has(nodeId)) return
        state.visibleNodes.add(nodeId)
        if (expand) expandNode(nodeId, 1)
        computeStats()
        bump()
    }, [expandNode, computeStats, bumpWithHistory])

    const showHierarchicalView = useCallback((level: ZoomLevel = DEFAULT_ZOOM_LEVEL) => {
        const state = stateRef.current
        state.visibleNodes.clear()
        state.expandedNodes.clear()
        state.overflowNodes.clear()
        const sel = packageFilterRef.current
        const allowedChildTypes = ZOOM_LEVEL_TYPES[level]
        const cityCap = ZOOM_LEVEL_LIMITS[level]

        // Layer 1: Package nodes（所有档位都需要）
        const packages = state.allNodes.filter(n => n.type === 'Package' && (!sel || n.package === sel || n.label === sel))

        if (level === 'city') {
            // 城市级：只画 Package + 它们之间的依赖；不展开任何子节点。
            // 上限按 ZOOM_LEVEL_LIMITS.city；超出走顶层 overflow。
            const topPackages = pickTopByDegree(packages, cityCap)
            topPackages.forEach(pkg => state.visibleNodes.add(pkg.id))
            if (packages.length > cityCap) {
                const hidden = packages.filter(p => !topPackages.some(tp => tp.id === p.id))
                state.overflowNodes.set('packages-overflow', {
                    id: 'packages-overflow', parentId: topPackages[0]?.id || '',
                    hiddenCount: hidden.length, hiddenNodeIds: hidden.map(n => n.id),
                })
            }
            // Fallback：项目里完全没有 Package 节点（罕见，但发生时退化为 top-degree）
            if (topPackages.length === 0) {
                const candidates = sel ? state.allNodes.filter(n => n.package === sel) : state.allNodes
                pickTopByDegree(candidates, cityCap).forEach(n => state.visibleNodes.add(n.id))
            }
            computeStats()
            bump()
            return
        }

        // district / building：Package 顶层 + 按 CONTAINS 展开一层子，子节点类型受 allowedChildTypes 限制。
        // district 沿用旧 MAX_HORIZONTAL；building 用 ZOOM_LEVEL_LIMITS.building 让用户在每个 Package 看到更多内部节点。
        const perLayerLimit = level === 'building' ? cityCap : MAX_HORIZONTAL
        const topPackages = pickTopByDegree(packages, MAX_HORIZONTAL)
        topPackages.forEach(pkg => { state.visibleNodes.add(pkg.id); state.expandedNodes.add(pkg.id) })

        if (packages.length > MAX_HORIZONTAL) {
            const hidden = packages.filter(p => !topPackages.some(tp => tp.id === p.id))
            state.overflowNodes.set('packages-overflow', {
                id: 'packages-overflow', parentId: topPackages[0]?.id || '',
                hiddenCount: hidden.length, hiddenNodeIds: hidden.map(n => n.id),
            })
        }

        topPackages.forEach(pkg => {
            const childIds = (state.edgesBySource.get(pkg.id) || [])
                .filter(e => e.label === 'CONTAINS')
                .map(e => e.target)
                .filter(id => {
                    const n = state.nodeMap.get(id)
                    return n && isTypeVisibleAt(level, n.type)
                })
            const childNodes = childIds.map(id => state.nodeMap.get(id)!).filter(Boolean)
            const topChildren = pickTopByDegree(childNodes, perLayerLimit)
            topChildren.forEach(c => state.visibleNodes.add(c.id))

            if (childNodes.length > perLayerLimit) {
                const overflowId = `${pkg.id}-overflow`
                const hidden = childNodes.filter(c => !topChildren.some(tc => tc.id === c.id))
                state.overflowNodes.set(overflowId, {
                    id: overflowId, parentId: pkg.id,
                    hiddenCount: hidden.length, hiddenNodeIds: hidden.map(n => n.id),
                })
            }
        })

        // Fallback：项目里没有 Package（罕见），按 type 白名单 + degree 取 top
        if (topPackages.length === 0) {
            const candidates = (sel ? state.allNodes.filter(n => n.package === sel) : state.allNodes)
                .filter(n => isTypeVisibleAt(level, n.type))
            pickTopByDegree(candidates, perLayerLimit * 3).forEach(n => state.visibleNodes.add(n.id))
        }

        computeStats()
        bump()
    }, [pickTopByDegree, computeStats, bumpWithHistory])

    const handleOverflowClick = useCallback((overflowNodeId: string) => {
        const state = stateRef.current
        const overflow = state.overflowNodes.get(overflowNodeId)
        if (!overflow) return

        const nextBatch = overflow.hiddenNodeIds.slice(0, MAX_HORIZONTAL)
        const remaining = overflow.hiddenNodeIds.slice(MAX_HORIZONTAL)

        nextBatch.forEach(id => state.visibleNodes.add(id))

        if (remaining.length > 0) {
            state.overflowNodes.set(overflowNodeId, { ...overflow, hiddenNodeIds: remaining, hiddenCount: remaining.length })
        } else {
            state.overflowNodes.delete(overflowNodeId)
        }

        computeStats()
        bumpWithHistory()
    }, [computeStats, bumpWithHistory])

    const loadData = useCallback((nodes: KGNode[], edges: KGEdge[]) => {
        const state = stateRef.current
        state.allNodes = nodes
        state.allEdges = edges
        state.visibleNodes.clear()
        state.expandedNodes.clear()
        state.overflowNodes.clear()
        state.nodeMap.clear()
        state.edgesBySource.clear()
        state.edgesByTarget.clear()
        state.packages.clear()

        nodes.forEach(n => { state.nodeMap.set(n.id, n); state.packages.add(n.package) })
        edges.forEach(e => {
            if (!state.edgesBySource.has(e.source)) state.edgesBySource.set(e.source, [])
            state.edgesBySource.get(e.source)?.push(e)
            if (!state.edgesByTarget.has(e.target)) state.edgesByTarget.set(e.target, [])
            state.edgesByTarget.get(e.target)?.push(e)
        })

        // 空间恒常性：对全量图算一次固定世界坐标，之后任何操作都不重算。
        worldLayoutRef.current = computeWorldLayout(nodes, edges)

        setPackageOptions(Array.from(state.packages).sort())
        setHasData(true)
        showHierarchicalView()
    }, [showHierarchicalView])

    const clearVisible = useCallback(() => {
        const state = stateRef.current
        state.visibleNodes.clear()
        state.expandedNodes.clear()
        state.overflowNodes.clear()
    }, [])

    const hideNode = useCallback((nodeId: string) => {
        stateRef.current.visibleNodes.delete(nodeId)
        stateRef.current.expandedNodes.delete(nodeId)
        computeStats()
        bumpWithHistory()
    }, [computeStats, bumpWithHistory])

    const setPackageFilter = useCallback((pkg: string) => {
        packageFilterRef.current = pkg
        setPackageFilterState(pkg)
    }, [])

    const searchNodes = useCallback((query: string): KGNode[] => {
        if (!query || query.length < 2) return []
        const lq = query.toLowerCase()
        const sel = packageFilterRef.current
        return stateRef.current.allNodes
            .filter(n => n.label.toLowerCase().includes(lq))
            .filter(n => !sel || n.package === sel)
            .slice(0, 20)
    }, [])

    /* ── Undo / Redo ── */
    const restoreSnapshot = useCallback((snap: Snapshot) => {
        const s = stateRef.current
        s.visibleNodes = new Set(snap.visibleNodes)
        s.expandedNodes = new Set(snap.expandedNodes)
        s.overflowNodes = new Map(snap.overflowNodes)
        computeStats()
        bump()
    }, [computeStats, bump])

    const undo = useCallback(() => {
        const idx = historyIndexRef.current
        if (idx <= 0) return
        historyIndexRef.current = idx - 1
        restoreSnapshot(historyRef.current[historyIndexRef.current])
        setCanUndo(historyIndexRef.current > 0)
        setCanRedo(true)
    }, [restoreSnapshot])

    const redo = useCallback(() => {
        const idx = historyIndexRef.current
        if (idx >= historyRef.current.length - 1) return
        historyIndexRef.current = idx + 1
        restoreSnapshot(historyRef.current[historyIndexRef.current])
        setCanUndo(true)
        setCanRedo(historyIndexRef.current < historyRef.current.length - 1)
    }, [restoreSnapshot])

    /* ── Derived render data ── */
    // Build visible nodes/edges arrays for GraphRenderer
    // Uses version as dependency to recalculate when state mutates
    const state = stateRef.current
    const visibleNodes = version >= 0
        ? Array.from(state.visibleNodes).map(id => state.nodeMap.get(id)!).filter(Boolean)
        : []
    const visibleEdges = version >= 0
        ? state.allEdges.filter(e => state.visibleNodes.has(e.source) && state.visibleNodes.has(e.target))
        : []

    // Build overflow G6 nodes/edges
    const overflowG6Nodes: any[] = []
    const overflowG6Edges: any[] = []
    state.overflowNodes.forEach((overflow: OverflowNode) => {
        overflowG6Nodes.push({
            id: overflow.id, type: 'rect',
            data: { label: `+${overflow.hiddenCount}`, type: '_overflow', parentId: overflow.parentId },
            style: { fill: '#e2e8f0', stroke: '#94a3b8', size: [56, 32], radius: 16, labelText: `+${overflow.hiddenCount} more`, labelFontSize: 11, cursor: 'pointer' },
        })
        overflowG6Edges.push({
            id: `${overflow.parentId}-${overflow.id}`, source: overflow.parentId, target: overflow.id,
            data: { label: 'overflow' }, style: { stroke: '#cbd5e1', lineDash: [4, 4] },
        })
    })

    return {
        stateRef,
        visibleNodes,
        visibleEdges,
        overflowG6Nodes,
        overflowG6Edges,
        stats,
        packageOptions,
        hasData,
        version,
        loadData,
        expandNode,
        collapseNode,
        showNode,
        showHierarchicalView,
        handleOverflowClick,
        clearVisible,
        hideNode,
        isExpanded: (id: string) => stateRef.current.expandedNodes.has(id),
        isOverflowNode: (id: string) => stateRef.current.overflowNodes.has(id),
        getNode: (id: string) => stateRef.current.nodeMap.get(id),
        getNodeLabel: (id: string) => stateRef.current.nodeMap.get(id)?.label || id,
        getOutEdges: (id: string) => stateRef.current.edgesBySource.get(id) || [],
        getInEdges: (id: string) => stateRef.current.edgesByTarget.get(id) || [],
        setPackageFilter,
        packageFilter,
        searchNodes,
        undo,
        redo,
        canUndo,
        canRedo,
        worldLayout: worldLayoutRef.current,
    }
}
