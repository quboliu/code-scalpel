'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { api, type CFGData, type ProfileHotspotEntry, type PackageGraphData, type PackageStructureData } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { Badge } from '@/components/ui/badge'
import {
    type KGNode, type KGEdge, type GraphPayload, type DrilldownRequest, type GraphState, type GraphStats, type NodeDetail, type EdgeDetailData,
    type ViewLevel, type BreadcrumbItem,
    createGraphState, derivePackage, deriveDisplayLabel, shortenLabel, getNodeTypeStyle, getEdgeTypeStyle, EMPTY_STATS,
} from './_lib/types'
import { GraphModuleNav } from '@/components/graph-module-nav'
import { GraphToolbar } from './_components/GraphToolbar'
import { GraphStatsSidebar } from './_components/GraphStatsSidebar'
import { NodeDetailPanel } from './_components/NodeDetailPanel'
import { EdgeDetailCard } from './_components/EdgeDetailCard'
import { GraphContextMenu } from './_components/GraphContextMenu'
import { GraphLegend } from './_components/GraphLegend'
import { CFGModal } from './_components/CFGModal'
import { GraphBreadcrumb } from './_components/GraphBreadcrumb'

// ─── Package-level helpers ───

function shortPackageName(qualifiedName: string): string {
    if (!qualifiedName) return 'unknown'
    const parts = qualifiedName.split('/')
    return parts[parts.length - 1] || qualifiedName
}

function packageNodeSize(entityCount: number): number {
    return Math.max(36, Math.min(80, Math.sqrt(entityCount) * 10))
}

function packageEdgeWidth(callCount: number): number {
    return Math.max(1, Math.min(6, Math.log2(callCount + 1)))
}

export default function GraphPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const containerRef = useRef<HTMLDivElement>(null)
    const graphRef = useRef<any>(null)
    const resizeHandlerRef = useRef<(() => void) | null>(null)
    const pendingDataRef = useRef<GraphPayload | null>(null)
    const stopLayoutTimerRef = useRef<number | null>(null)
    const lastFocusedNodeRef = useRef<string | null>(null)
    const lastFocusedEdgeRef = useRef<string | null>(null)
    const graphStateRef = useRef<GraphState>(createGraphState())
    const selectedPackageRef = useRef('')
    const maxDepthRef = useRef(2)

    // ─── View-level state ───
    const [viewLevel, setViewLevel] = useState<ViewLevel>('packages')
    const [expandedPackages, setExpandedPackages] = useState<Map<string, PackageStructureData>>(new Map())
    const [packageGraphData, setPackageGraphData] = useState<PackageGraphData | null>(null)
    const [useFallback, setUseFallback] = useState(false)

    const [searchQuery, setSearchQuery] = useState('')
    const [searchResults, setSearchResults] = useState<KGNode[]>([])
    const [dataVersion, setDataVersion] = useState(0)
    const [packageOptions, setPackageOptions] = useState<string[]>([])
    const [selectedPackage, setSelectedPackage] = useState('')
    const [maxDepth, setMaxDepth] = useState(2)
    const [stats, setStats] = useState<GraphStats>(EMPTY_STATS)
    const [detail, setDetail] = useState<NodeDetail | null>(null)
    const [edgeDetail, setEdgeDetail] = useState<EdgeDetailData | null>(null)
    const [activeInsight, setActiveInsight] = useState<DrilldownRequest | null>(null)
    const [graphReady, setGraphReady] = useState(false)
    const [cfgData, setCfgData] = useState<CFGData | null>(null)
    const [cfgLoading, setCfgLoading] = useState(false)
    const [heatMode, setHeatMode] = useState(false)
    const [heatMap, setHeatMap] = useState<Map<string, ProfileHotspotEntry>>(new Map())
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; nodeId: string } | null>(null)
    const [insightsPanelOpen, setInsightsPanelOpen] = useState(false)

    const handleViewCFG = useCallback(async (functionId: string) => {
        setCfgLoading(true)
        try { setCfgData(await api.graph.cfg(projectId, functionId)) } catch { setCfgData(null) } finally { setCfgLoading(false) }
    }, [projectId])

    const { data: project } = useQuery({ queryKey: ['project', projectId], queryFn: () => api.projects.get(projectId) })

    // Try package graph API first, fallback to old API
    const { data: pkgGraphData, isLoading: pkgLoading, error: pkgError } = useQuery({
        queryKey: ['package-graph', projectId],
        queryFn: () => api.graph.packageGraph(projectId),
        retry: false,
    })
    const { data: graphData, isLoading: fallbackLoading, error: fallbackError } = useQuery({
        queryKey: ['graph', projectId],
        queryFn: () => api.graph.get(projectId, 800),
        enabled: useFallback,
    })

    const isLoading = useFallback ? fallbackLoading : pkgLoading
    const error = useFallback ? fallbackError : pkgError

    const { data: insightsData } = useQuery({ queryKey: ['graph-insights', projectId], queryFn: () => api.graph.insights(projectId) })
    const { data: profileList } = useQuery({ queryKey: ['profiles', projectId], queryFn: () => api.profile.list(projectId) })

    const loadHeatMap = useCallback(async () => {
        const profiles = profileList?.profiles
        if (!profiles || profiles.length === 0) return
        try {
            const data = await api.profile.hotspots(projectId, profiles[0].id)
            const map = new Map<string, ProfileHotspotEntry>()
            for (const h of data.hotspots) map.set(h.function, h)
            setHeatMap(map)
        } catch { setHeatMap(new Map()) }
    }, [projectId, profileList])

    const { data: drilldownData, isLoading: drilldownLoading } = useQuery({
        queryKey: ['graph-insight-drilldown', projectId, activeInsight?.kind, activeInsight?.id, activeInsight?.key, activeInsight?.target],
        queryFn: () => api.graph.drilldown(projectId, activeInsight!),
        enabled: !!activeInsight,
    })

    useEffect(() => { selectedPackageRef.current = selectedPackage }, [selectedPackage])
    useEffect(() => { maxDepthRef.current = maxDepth }, [maxDepth])

    // Switch to fallback if package API fails
    useEffect(() => {
        if (pkgError && !useFallback) {
            setUseFallback(true)
        }
    }, [pkgError, useFallback])

    // ─── Search ───
    useEffect(() => {
        if (!searchQuery || searchQuery.length < 2) { setSearchResults([]); return }
        const lq = searchQuery.toLowerCase()
        if (viewLevel === 'packages' && packageGraphData) {
            // Search package names
            const results: KGNode[] = packageGraphData.packages
                .filter(p => p.name.toLowerCase().includes(lq) || p.qualified_name.toLowerCase().includes(lq))
                .slice(0, 20)
                .map(p => ({ id: p.id, label: p.qualified_name, displayLabel: shortPackageName(p.qualified_name), package: p.qualified_name, type: 'Package' }))
            setSearchResults(results)
        } else {
            const sel = selectedPackageRef.current
            setSearchResults(graphStateRef.current.allNodes.filter(n => n.label.toLowerCase().includes(lq)).filter(n => !sel || n.package === sel).slice(0, 20))
        }
    }, [searchQuery, dataVersion, viewLevel, packageGraphData])

    // ─── Graph operations ───
    const updateStats = () => {
        const state = graphStateRef.current
        const visible = state.visibleNodes
        const visibleEdgesList = state.allEdges.filter(e => visible.has(e.source) && visible.has(e.target))
        const nodeTypeCounts = new Map<string, number>()
        visible.forEach(id => { const n = state.nodeMap.get(id); if (n) { const t = n.type || 'Unknown'; nodeTypeCounts.set(t, (nodeTypeCounts.get(t) || 0) + 1) } })
        const edgeTypeCounts = new Map<string, number>()
        visibleEdgesList.forEach(e => { const t = e.label || 'Unknown'; edgeTypeCounts.set(t, (edgeTypeCounts.get(t) || 0) + 1) })
        const pkgCounts = new Map<string, number>()
        visible.forEach(id => { const n = state.nodeMap.get(id); if (n) { const p = n.package || 'unknown'; pkgCounts.set(p, (pkgCounts.get(p) || 0) + 1) } })
        const inDeg = new Map<string, number>(); const outDeg = new Map<string, number>()
        visible.forEach(id => { inDeg.set(id, 0); outDeg.set(id, 0) })
        visibleEdgesList.forEach(e => { outDeg.set(e.source, (outDeg.get(e.source) || 0) + 1); inDeg.set(e.target, (inDeg.get(e.target) || 0) + 1) })
        let maxIn: { label: string; degree: number } | null = null, maxOut: { label: string; degree: number } | null = null, isolatedNodes = 0, totalDeg = 0
        visible.forEach(id => {
            const ind = inDeg.get(id) || 0, outd = outDeg.get(id) || 0; totalDeg += ind + outd
            if (ind === 0 && outd === 0) isolatedNodes++
            const label = state.nodeMap.get(id)?.displayLabel || id
            if (!maxIn || ind > maxIn.degree) maxIn = { label, degree: ind }
            if (!maxOut || outd > maxOut.degree) maxOut = { label, degree: outd }
        })
        const n = visible.size
        setStats({
            totalNodes: state.allNodes.length, totalEdges: state.allEdges.length, visibleNodes: n, visibleEdges: visibleEdgesList.length,
            nodeTypeDist: Array.from(nodeTypeCounts.entries()).map(([type, count]) => ({ type, count, color: getNodeTypeStyle(type).color })).sort((a, b) => b.count - a.count),
            edgeTypeDist: Array.from(edgeTypeCounts.entries()).map(([type, count]) => ({ type, count, color: getEdgeTypeStyle(type).color })).sort((a, b) => b.count - a.count),
            packageDist: Array.from(pkgCounts.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
            avgDegree: n > 0 ? totalDeg / n : 0, maxInDegree: maxIn, maxOutDegree: maxOut, isolatedNodes, density: n > 1 ? visibleEdgesList.length / (n * (n - 1)) : 0,
        })
    }

    const scheduleStopLayout = () => {
        if (stopLayoutTimerRef.current) window.clearTimeout(stopLayoutTimerRef.current)
        stopLayoutTimerRef.current = window.setTimeout(() => {
            const g = graphRef.current; if (!g) return
            if (typeof g.stopLayout === 'function') g.stopLayout()
            const c = g.getLayoutController?.(); if (c && typeof c.stop === 'function') c.stop()
        }, 1200)
    }

    const renderVisibleGraph = () => {
        if (!graphRef.current) return
        const state = graphStateRef.current
        const nodes: any[] = []; const edges: any[] = []
        state.visibleNodes.forEach(nodeId => {
            const node = state.nodeMap.get(nodeId); if (!node) return
            const ts = getNodeTypeStyle(node.type)
            nodes.push({ id: node.id, type: ts.shape, data: { label: node.displayLabel, package: node.package, type: node.type }, style: { fill: ts.color, size: ts.shape === 'rect' ? [40, 28] : ts.shape === 'diamond' ? 36 : 32, radius: ts.shape === 'rect' ? 4 : undefined, labelText: shortenLabel(node.displayLabel) } })
        })
        state.allEdges.forEach(edge => {
            if (state.visibleNodes.has(edge.source) && state.visibleNodes.has(edge.target)) {
                const es = getEdgeTypeStyle(edge.label)
                edges.push({ id: `${edge.source}-${edge.target}-${edge.label}`, source: edge.source, target: edge.target, data: { label: edge.label }, style: { stroke: es.color, lineDash: es.dash } })
            }
        })
        graphRef.current.setData({ nodes, edges }); graphRef.current.render(); scheduleStopLayout(); updateStats(); setGraphReady(true)
    }

    const expandNode = (nodeId: string, depth = 1) => {
        if (depth <= 0) return
        const state = graphStateRef.current; state.expandedNodes.add(nodeId); state.visibleNodes.add(nodeId)
        const sel = selectedPackageRef.current
        ;(state.edgesBySource.get(nodeId) || []).forEach(e => { const tn = state.nodeMap.get(e.target); if (tn && (!sel || tn.package === sel)) { state.visibleNodes.add(e.target); if (depth > 1 && !state.expandedNodes.has(e.target)) expandNode(e.target, depth - 1) } })
        ;(state.edgesByTarget.get(nodeId) || []).forEach(e => { const sn = state.nodeMap.get(e.source); if (sn && (!sel || sn.package === sel)) { state.visibleNodes.add(e.source); if (depth > 1 && !state.expandedNodes.has(e.source)) expandNode(e.source, depth - 1) } })
    }

    const isReachableWithout = (targetId: string, excludeNodeId: string) => (graphStateRef.current.edgesByTarget.get(targetId) || []).some(e => e.source !== excludeNodeId && graphStateRef.current.visibleNodes.has(e.source))

    const collectDescendants = (nodeId: string, result: Set<string>) => {
        (graphStateRef.current.edgesBySource.get(nodeId) || []).forEach(e => { if (!result.has(e.target) && graphStateRef.current.visibleNodes.has(e.target)) { result.add(e.target); collectDescendants(e.target, result) } })
    }

    const collapseNode = (nodeId: string) => {
        const state = graphStateRef.current; state.expandedNodes.delete(nodeId)
        const nodesToRemove = new Set<string>()
        ;(state.edgesBySource.get(nodeId) || []).forEach(e => { if (!isReachableWithout(e.target, nodeId)) { nodesToRemove.add(e.target); collectDescendants(e.target, nodesToRemove) } })
        nodesToRemove.forEach(id => { state.visibleNodes.delete(id); state.expandedNodes.delete(id) })
        renderVisibleGraph()
    }

    const clearEdgeHighlight = () => { if (lastFocusedEdgeRef.current && graphRef.current) { try { graphRef.current.setElementState(lastFocusedEdgeRef.current, []) } catch (_) {}; lastFocusedEdgeRef.current = null } }

    const highlightNode = (nodeId: string) => {
        const g = graphRef.current; if (!g) return; clearEdgeHighlight()
        const prev = lastFocusedNodeRef.current; if (prev && prev !== nodeId) { try { g.setElementState(prev, []) } catch (_) {} }
        try { g.setElementState(nodeId, ['selected']) } catch (_) {}; lastFocusedNodeRef.current = nodeId
    }

    const showNodeDetail = (nodeId: string) => {
        const node = graphStateRef.current.nodeMap.get(nodeId); if (!node) return
        setActiveInsight(null); setEdgeDetail(null)
        setDetail({ node, outEdges: graphStateRef.current.edgesBySource.get(nodeId) || [], inEdges: graphStateRef.current.edgesByTarget.get(nodeId) || [] })
    }

    const showNode = (nodeId: string, expand = true) => {
        const state = graphStateRef.current; if (!state.nodeMap.has(nodeId)) return
        state.visibleNodes.add(nodeId); if (expand) expandNode(nodeId, maxDepthRef.current)
        renderVisibleGraph()
        setTimeout(() => { if (graphRef.current) { graphRef.current.focusElement(nodeId, { animation: true }); highlightNode(nodeId) } }, 100)
    }

    const showTopNodes = (count: number) => {
        const state = graphStateRef.current; const sel = selectedPackageRef.current
        const candidates = sel ? state.allNodes.filter(n => n.package === sel) : state.allNodes
        const degrees = new Map<string, number>()
        candidates.forEach(n => { degrees.set(n.id, (state.edgesBySource.get(n.id) || []).length + (state.edgesByTarget.get(n.id) || []).length) })
        state.visibleNodes.clear()
        Array.from(degrees.entries()).sort((a, b) => b[1] - a[1]).slice(0, count).forEach(([id]) => state.visibleNodes.add(id))
        renderVisibleGraph()
    }

    const hideNodeDetail = () => { setDetail(null); setEdgeDetail(null); setActiveInsight(null) }
    const openInsight = (req: DrilldownRequest) => { setDetail(null); setActiveInsight(req) }
    const getNodeLabel = (nodeId: string) => graphStateRef.current.nodeMap.get(nodeId)?.label || nodeId

    const applyGraphData = (payload: GraphPayload) => {
        const state = graphStateRef.current
        state.allNodes = payload.nodes; state.allEdges = payload.edges
        state.visibleNodes.clear(); state.expandedNodes.clear(); state.nodeMap.clear(); state.edgesBySource.clear(); state.edgesByTarget.clear(); state.packages.clear()
        payload.nodes.forEach(n => { state.nodeMap.set(n.id, n); state.packages.add(n.package) })
        payload.edges.forEach(e => {
            if (!state.edgesBySource.has(e.source)) state.edgesBySource.set(e.source, []); state.edgesBySource.get(e.source)?.push(e)
            if (!state.edgesByTarget.has(e.target)) state.edgesByTarget.set(e.target, []); state.edgesByTarget.get(e.target)?.push(e)
        })
        setPackageOptions(Array.from(state.packages).sort()); setDataVersion(v => v + 1); updateStats(); showTopNodes(20)
    }

    // ─── Focus/Fade interaction ───
    const applyFocusFade = (nodeId: string) => {
        const g = graphRef.current; if (!g) return
        // Collect 1-hop and 2-hop neighbors
        const oneHop = new Set<string>()
        const twoHop = new Set<string>()
        const state = graphStateRef.current

        const addNeighbors = (id: string, target: Set<string>) => {
            ;(state.edgesBySource.get(id) || []).forEach(e => { if (e.target !== nodeId) target.add(e.target) })
            ;(state.edgesByTarget.get(id) || []).forEach(e => { if (e.source !== nodeId) target.add(e.source) })
        }

        addNeighbors(nodeId, oneHop)
        oneHop.forEach(id => addNeighbors(id, twoHop))
        // Remove nodeId and 1-hop from 2-hop
        twoHop.delete(nodeId)
        oneHop.forEach(id => twoHop.delete(id))

        // Apply opacity via element states
        try {
            const allNodeData = g.getNodeData() as any[]
            if (!allNodeData) return
            for (const nd of allNodeData) {
                const id = nd.id
                if (id === nodeId) {
                    g.setElementState(id, ['selected'])
                } else if (oneHop.has(id)) {
                    g.setElementState(id, ['hover'])
                } else {
                    g.setElementState(id, ['inactive'])
                }
            }
        } catch (_) { /* G6 API may vary */ }
    }

    const resetFocusFade = () => {
        const g = graphRef.current; if (!g) return
        try {
            const allNodeData = g.getNodeData() as any[]
            if (!allNodeData) return
            for (const nd of allNodeData) {
                g.setElementState(nd.id, [])
            }
        } catch (_) { /* ignore */ }
    }

    // ─── Package-level graph rendering ───
    const renderPackageGraph = useCallback((pkgData: PackageGraphData) => {
        const g = graphRef.current; if (!g) return
        setPackageGraphData(pkgData)

        const nodes: any[] = pkgData.packages.map(pkg => {
            const size = packageNodeSize(pkg.entity_count)
            return {
                id: pkg.id,
                data: {
                    label: shortPackageName(pkg.qualified_name),
                    qualifiedName: pkg.qualified_name,
                    entityCount: pkg.entity_count,
                    type: 'Package',
                },
                style: {
                    fill: '#7c3aed',
                    size,
                    labelText: shortPackageName(pkg.qualified_name),
                    labelPlacement: 'bottom',
                    labelFontSize: 10,
                    stroke: '#fff',
                    lineWidth: 2,
                },
            }
        })

        const edges: any[] = pkgData.edges.map((e, i) => ({
            id: `pkg-edge-${i}-${e.source}-${e.target}`,
            source: e.source,
            target: e.target,
            data: { label: `${e.call_count}`, callCount: e.call_count },
            style: {
                stroke: '#9ca3af',
                lineWidth: packageEdgeWidth(e.call_count),
                endArrow: true,
                labelText: String(e.call_count),
                labelFontSize: 9,
                labelFill: '#6b7280',
            },
        }))

        // Also populate graphState for stats/search
        const state = graphStateRef.current
        state.allNodes = pkgData.packages.map(p => ({
            id: p.id, label: p.qualified_name, displayLabel: shortPackageName(p.qualified_name), package: p.qualified_name, type: 'Package',
        }))
        state.allEdges = pkgData.edges.map(e => ({ source: e.source, target: e.target, label: 'CALLS' }))
        state.visibleNodes.clear(); state.expandedNodes.clear(); state.nodeMap.clear(); state.edgesBySource.clear(); state.edgesByTarget.clear(); state.packages.clear()
        state.allNodes.forEach(n => { state.nodeMap.set(n.id, n); state.visibleNodes.add(n.id); state.packages.add(n.package) })
        state.allEdges.forEach(e => {
            if (!state.edgesBySource.has(e.source)) state.edgesBySource.set(e.source, []); state.edgesBySource.get(e.source)?.push(e)
            if (!state.edgesByTarget.has(e.target)) state.edgesByTarget.set(e.target, []); state.edgesByTarget.get(e.target)?.push(e)
        })
        setPackageOptions(Array.from(state.packages).sort())

        g.setData({ nodes, edges })
        g.render()
        scheduleStopLayout()
        updateStats()
        setDataVersion(v => v + 1)
        setGraphReady(true)
    }, [])

    // ─── Package expansion (L1) ───
    const expandPackageNode = useCallback(async (packageId: string) => {
        const g = graphRef.current; if (!g || !packageGraphData) return
        const pkg = packageGraphData.packages.find(p => p.id === packageId)
        if (!pkg) return

        try {
            const structure = await api.graph.packageStructure(projectId, pkg.qualified_name)
            setExpandedPackages(prev => new Map(prev).set(packageId, structure))
            setViewLevel('package-detail')

            // Rebuild graph data with combo for expanded package
            const nodes: any[] = []
            const edges: any[] = []
            const combos: any[] = []

            // Add combo for expanded package
            combos.push({
                id: `combo-${packageId}`,
                style: {
                    labelText: shortPackageName(pkg.qualified_name),
                    fill: '#f5f3ff',
                    stroke: '#7c3aed',
                    lineWidth: 2,
                    labelFontSize: 12,
                    labelFill: '#7c3aed',
                    collapsedMarker: false,
                },
            })

            // Add internal entity nodes inside the combo
            for (const entity of structure.entities) {
                const ts = getNodeTypeStyle(entity.type)
                const size = Math.max(24, Math.min(60, Math.sqrt((entity.method_count || 1) + entity.in_calls + entity.out_calls) * 8))
                nodes.push({
                    id: entity.id,
                    combo: `combo-${packageId}`,
                    data: { label: entity.name, type: entity.type, package: pkg.qualified_name },
                    style: {
                        fill: ts.color,
                        size,
                        labelText: shortenLabel(entity.name),
                        labelPlacement: 'bottom',
                        labelFontSize: 9,
                        stroke: '#fff',
                        lineWidth: 1.5,
                    },
                })
                // Also add to graphState
                const kgNode: KGNode = { id: entity.id, label: entity.name, displayLabel: entity.name, package: pkg.qualified_name, type: entity.type }
                graphStateRef.current.nodeMap.set(entity.id, kgNode)
                graphStateRef.current.visibleNodes.add(entity.id)
            }

            // Add non-expanded packages as regular nodes
            for (const p of packageGraphData.packages) {
                if (p.id === packageId) continue
                nodes.push({
                    id: p.id,
                    data: { label: shortPackageName(p.qualified_name), qualifiedName: p.qualified_name, type: 'Package' },
                    style: {
                        fill: '#7c3aed',
                        size: packageNodeSize(p.entity_count),
                        labelText: shortPackageName(p.qualified_name),
                        labelPlacement: 'bottom',
                        labelFontSize: 10,
                        stroke: '#fff',
                        lineWidth: 2,
                    },
                })
            }

            // Internal edges
            for (const e of structure.edges) {
                edges.push({
                    id: `internal-${e.source}-${e.target}-${e.type}`,
                    source: e.source,
                    target: e.target,
                    data: { label: e.type },
                    style: { stroke: getEdgeTypeStyle(e.type).color, lineWidth: 1, endArrow: true, lineDash: getEdgeTypeStyle(e.type).dash },
                })
            }

            // Cross-package edges (keep original package edges for non-expanded packages)
            for (const e of packageGraphData.edges) {
                if (e.source === packageId || e.target === packageId) continue
                edges.push({
                    id: `pkg-edge-${e.source}-${e.target}`,
                    source: e.source,
                    target: e.target,
                    data: { label: `${e.call_count}`, callCount: e.call_count },
                    style: { stroke: '#9ca3af', lineWidth: packageEdgeWidth(e.call_count), endArrow: true, labelText: String(e.call_count), labelFontSize: 9, labelFill: '#6b7280' },
                })
            }

            // Edges from/to expanded package: connect to combo as a whole if entity not specified
            for (const e of packageGraphData.edges) {
                if (e.source === packageId) {
                    edges.push({
                        id: `cross-${packageId}-${e.target}`,
                        source: structure.entities.length > 0 ? structure.entities[0].id : packageId,
                        target: e.target,
                        data: { label: `${e.call_count}` },
                        style: { stroke: '#9ca3af', lineWidth: packageEdgeWidth(e.call_count), endArrow: true, lineDash: [4, 2] },
                    })
                } else if (e.target === packageId) {
                    edges.push({
                        id: `cross-${e.source}-${packageId}`,
                        source: e.source,
                        target: structure.entities.length > 0 ? structure.entities[0].id : packageId,
                        data: { label: `${e.call_count}` },
                        style: { stroke: '#9ca3af', lineWidth: packageEdgeWidth(e.call_count), endArrow: true, lineDash: [4, 2] },
                    })
                }
            }

            g.setData({ nodes, edges, combos })
            g.render()
            scheduleStopLayout()
            updateStats()
            setDataVersion(v => v + 1)
        } catch (err) {
            console.warn('[graph] Failed to expand package:', err)
        }
    }, [packageGraphData, projectId])

    // ─── Collapse back to package view ───
    const collapseToPackageView = useCallback(() => {
        setExpandedPackages(new Map())
        setViewLevel('packages')
        if (packageGraphData && graphRef.current) {
            renderPackageGraph(packageGraphData)
        }
    }, [packageGraphData, renderPackageGraph])

    // ─── Breadcrumb items ───
    const breadcrumbItems: BreadcrumbItem[] = [
        {
            label: locale === 'zh' ? '项目总览' : 'Project Overview',
            level: 'packages',
            onClick: viewLevel !== 'packages' ? collapseToPackageView : undefined,
        },
    ]
    if (viewLevel === 'package-detail') {
        const expandedPkgNames = Array.from(expandedPackages.values()).map(s => shortPackageName(s.package_name))
        if (expandedPkgNames.length > 0) {
            breadcrumbItems.push({
                label: expandedPkgNames.join(', '),
                level: 'package-detail',
            })
        }
    }

    // ─── G6 event handlers ───
    const handleNodeClick = (e: any) => {
        const id = e?.target?.id || e?.item?.id; if (!id) return
        setContextMenu(null)
        highlightNode(id)
        applyFocusFade(id)
        showNodeDetail(id)
    }
    const handleNodeContextMenu = (e: any) => {
        e.preventDefault?.(); e.event?.preventDefault?.(); e.originalEvent?.preventDefault?.()
        const id = e?.target?.id || e?.item?.id; if (!id) return; highlightNode(id); showNodeDetail(id)
        const cx = e.client?.x ?? e.event?.clientX ?? e.originalEvent?.clientX ?? 0
        const cy = e.client?.y ?? e.event?.clientY ?? e.originalEvent?.clientY ?? 0
        const rect = containerRef.current?.getBoundingClientRect()
        setContextMenu({ x: rect ? cx - rect.left : cx, y: rect ? cy - rect.top : cy, nodeId: id })
    }
    const handleNodeDblClick = (e: any) => {
        const id = e?.target?.id || e?.item?.id; if (!id) return

        // In package view, double-click expands package
        if (viewLevel === 'packages' && packageGraphData) {
            const pkg = packageGraphData.packages.find(p => p.id === id)
            if (pkg) {
                expandPackageNode(id)
                return
            }
        }

        // In detail view, double-clicking a combo header collapses back
        if (viewLevel === 'package-detail' && expandedPackages.size > 0) {
            // Check if clicking on a node that is part of an expanded combo
            const isExpandedPkg = Array.from(expandedPackages.keys()).some(pkgId => id === pkgId || id === `combo-${pkgId}`)
            if (isExpandedPkg) {
                collapseToPackageView()
                return
            }
            // Check if double-clicking another package node to expand it
            if (packageGraphData) {
                const pkg = packageGraphData.packages.find(p => p.id === id)
                if (pkg) {
                    expandPackageNode(id)
                    return
                }
            }
        }

        // Fallback behavior (for entity nodes in fallback mode)
        graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); showNode(id, true); showNodeDetail(id)
    }
    const handleEdgeClick = (e: any) => {
        const g = graphRef.current; if (!g) return
        if (lastFocusedNodeRef.current) { try { g.setElementState(lastFocusedNodeRef.current, []) } catch (_) {}; lastFocusedNodeRef.current = null }
        clearEdgeHighlight(); resetFocusFade(); setContextMenu(null)
        const edgeId = e?.target?.id || e?.item?.id; if (!edgeId) return
        try { g.setElementState(edgeId, ['selected']) } catch (_) {}; lastFocusedEdgeRef.current = edgeId
        let source = '', target = '', label = ''
        try { const d = g.getEdgeData(edgeId) as any; source = d?.source || ''; target = d?.target || ''; label = d?.data?.label || '' } catch (_) { try { const all: any[] = g.getEdgeData(); const m = all.find((d: any) => d.id === edgeId); if (m) { source = m.source; target = m.target; label = m.data?.label || '' } } catch (_2) {} }
        if (!source) { for (const edge of graphStateRef.current.allEdges) { if (`${edge.source}-${edge.target}-${edge.label}` === edgeId) { source = edge.source; target = edge.target; label = edge.label; break } } }
        if (source && target) { const sn = graphStateRef.current.nodeMap.get(source) || null; const tn = graphStateRef.current.nodeMap.get(target) || null; setEdgeDetail({ edge: { source, target, label }, sourceNode: sn, targetNode: tn }) }
        else console.warn('[edge:click] Could not resolve edge data. edgeId:', edgeId, 'event:', e)
    }
    const handleCanvasClick = () => {
        if (lastFocusedNodeRef.current && graphRef.current) { try { graphRef.current.setElementState(lastFocusedNodeRef.current, []) } catch (_) {} }
        lastFocusedNodeRef.current = null; clearEdgeHighlight(); resetFocusFade(); setContextMenu(null); hideNodeDetail()
    }

    // ─── G6 initialization ───
    useEffect(() => {
        let mounted = true
        const initGraph = async () => {
            if (!containerRef.current || graphRef.current) return
            const { Graph } = await import('@antv/g6')
            if (!mounted || !containerRef.current) return
            const w = containerRef.current.clientWidth || 800, h = containerRef.current.clientHeight || 600
            const graph = new Graph({
                container: containerRef.current, width: w, height: h, autoFit: 'view', autoResize: false,
                behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
                plugins: [
                    { type: 'minimap', size: [160, 120] },
                ],
                layout: { type: 'antv-dagre', rankdir: 'TB', nodesep: 40, ranksep: 60 },
                node: {
                    style: {
                        size: (d: any) => d.style?.size || 32,
                        fill: (d: any) => d.style?.fill || '#94a3b8',
                        stroke: (d: any) => d.style?.stroke || '#fff',
                        lineWidth: (d: any) => d.style?.lineWidth || 2,
                        radius: (d: any) => d.style?.radius,
                        labelText: (d: any) => d.style?.labelText || shortenLabel(d.data?.label || d.id),
                        labelPlacement: (d: any) => d.style?.labelPlacement || 'bottom',
                        labelFontSize: (d: any) => d.style?.labelFontSize || 10,
                        labelFill: '#374151',
                    },
                    state: {
                        hover: { fill: '#6366f1', shadowColor: '#4f46e5', shadowBlur: 10, opacity: 0.8 },
                        selected: { stroke: '#f59e0b', lineWidth: 4, shadowColor: '#f59e0b', shadowBlur: 16, opacity: 1.0 },
                        expanded: { stroke: '#10b981', lineWidth: 3 },
                        inactive: { opacity: 0.15 },
                    },
                },
                edge: {
                    style: {
                        stroke: (d: any) => d.style?.stroke || '#d1d5db',
                        lineWidth: (d: any) => d.style?.lineWidth || 1,
                        lineDash: (d: any) => d.style?.lineDash,
                        endArrow: (d: any) => d.style?.endArrow !== undefined ? d.style.endArrow : true,
                        labelText: (d: any) => d.style?.labelText || '',
                        labelFontSize: (d: any) => d.style?.labelFontSize || 9,
                        labelFill: (d: any) => d.style?.labelFill || '#6b7280',
                    },
                    state: {
                        highlight: { stroke: '#4f46e5', lineWidth: 2 },
                        selected: { stroke: '#f59e0b', lineWidth: 3 },
                    },
                },
                combo: {
                    style: {
                        fill: (d: any) => d.style?.fill || '#f5f3ff',
                        stroke: (d: any) => d.style?.stroke || '#7c3aed',
                        lineWidth: (d: any) => d.style?.lineWidth || 2,
                        labelText: (d: any) => d.style?.labelText || '',
                        labelFontSize: (d: any) => d.style?.labelFontSize || 12,
                        labelFill: (d: any) => d.style?.labelFill || '#7c3aed',
                    },
                },
            })
            graph.on('node:click', handleNodeClick); graph.on('node:dblclick', handleNodeDblClick); graph.on('node:contextmenu', handleNodeContextMenu)
            graph.on('edge:click', handleEdgeClick); graph.on('canvas:click', handleCanvasClick)
            graphRef.current = graph

            // If package data already available, render it
            if (pendingDataRef.current) { applyGraphData(pendingDataRef.current); pendingDataRef.current = null }

            const handleResize = () => { if (!containerRef.current || !graphRef.current) return; const rw = containerRef.current.clientWidth, rh = containerRef.current.clientHeight; if (rw > 0 && rh > 0) { try { graphRef.current.setSize([rw, rh]) } catch (_) {} } }
            resizeHandlerRef.current = handleResize; window.addEventListener('resize', handleResize)
        }
        initGraph()
        return () => { mounted = false; if (resizeHandlerRef.current) window.removeEventListener('resize', resizeHandlerRef.current); if (stopLayoutTimerRef.current) { window.clearTimeout(stopLayoutTimerRef.current); stopLayoutTimerRef.current = null }; if (graphRef.current) { graphRef.current.destroy(); graphRef.current = null } }
    }, [])

    // ─── Data effects: Package graph (primary) ───
    useEffect(() => {
        if (!pkgGraphData || useFallback) return
        if (pkgGraphData.packages.length === 0) { setGraphReady(false); return }
        if (graphRef.current) {
            renderPackageGraph(pkgGraphData)
        }
    }, [pkgGraphData, useFallback, renderPackageGraph])

    // ─── Data effects: Fallback to old graph data ───
    useEffect(() => {
        if (!useFallback || !graphData || graphData.nodes.length === 0) {
            if (useFallback && graphData && graphData.nodes.length === 0) setGraphReady(false)
            return
        }
        const nodes: KGNode[] = graphData.nodes.map(node => {
            const props = node.properties || {}
            const fullLabel = (typeof props.qualified_name === 'string' && props.qualified_name.trim()) || node.name || node.id
            const pkg = derivePackage(fullLabel, node.type, props)
            const displayLabel = deriveDisplayLabel(fullLabel, node.type, { ...props, name: node.name })
            return { id: node.id, label: fullLabel, displayLabel: displayLabel || fullLabel, package: pkg || 'unknown', type: node.type, raw: props }
        })
        const nodeIds = new Set(nodes.map(n => n.id))
        const edges: KGEdge[] = graphData.edges.filter(e => nodeIds.has(e.source) && nodeIds.has(e.target)).map(e => ({ source: e.source, target: e.target, label: e.type || 'calls' }))
        const payload = { nodes, edges }
        if (graphRef.current) applyGraphData(payload); else pendingDataRef.current = payload
    }, [graphData, useFallback])

    useEffect(() => { if (!graphReady || !useFallback) return; graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); showTopNodes(20) }, [selectedPackage, graphReady, useFallback])
    useEffect(() => { if (!graphReady || !useFallback) return; const id = lastFocusedNodeRef.current; if (!id) return; graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); showNode(id, true) }, [maxDepth, graphReady, useFallback])

    // ─── Handlers ───
    const handleReset = () => {
        if (!useFallback && packageGraphData && graphRef.current) {
            // Reset to package view
            setExpandedPackages(new Map())
            setViewLevel('packages')
            renderPackageGraph(packageGraphData)
            hideNodeDetail()
        } else {
            graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); showTopNodes(20); hideNodeDetail()
        }
    }
    const handleSearch = () => {
        if (!searchQuery || searchQuery.length < 2) { setSearchResults([]); return }
        const lq = searchQuery.toLowerCase()
        if (viewLevel === 'packages' && packageGraphData) {
            const results: KGNode[] = packageGraphData.packages
                .filter(p => p.name.toLowerCase().includes(lq) || p.qualified_name.toLowerCase().includes(lq))
                .slice(0, 20)
                .map(p => ({ id: p.id, label: p.qualified_name, displayLabel: shortPackageName(p.qualified_name), package: p.qualified_name, type: 'Package' }))
            setSearchResults(results)
        } else {
            const sel = selectedPackageRef.current
            setSearchResults(graphStateRef.current.allNodes.filter(n => n.label.toLowerCase().includes(lq)).filter(n => !sel || n.package === sel).slice(0, 20))
        }
    }

    const handleSelectSearchResult = (node: KGNode) => {
        if (viewLevel === 'packages' && packageGraphData) {
            // Focus on package node
            const g = graphRef.current; if (!g) return
            try {
                g.focusElement(node.id, { animation: true })
                highlightNode(node.id)
                applyFocusFade(node.id)
            } catch (_) { /* ignore */ }
            showNodeDetail(node.id)
        } else {
            graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); showNode(node.id, true)
        }
        setSearchQuery(''); setSearchResults([])
    }

    const emptyTitle = isLoading ? t('graph.empty.loadingTitle') : error ? t('graph.empty.errorTitle') : (useFallback ? graphData?.nodes.length === 0 : pkgGraphData?.packages.length === 0) ? t('graph.empty.noDataTitle') : t('graph.empty.preparingTitle')
    const emptyHint = isLoading ? t('graph.empty.loadingHint') : error ? t('graph.empty.errorHint') : (useFallback ? graphData?.nodes.length === 0 : pkgGraphData?.packages.length === 0) ? t('graph.empty.noDataHint') : t('graph.empty.preparingHint')

    return (
        <div className="flex flex-1 flex-col">
            <GraphModuleNav codesetId={projectId} />

            <div className="flex flex-1 flex-col overflow-hidden rounded-lg border bg-card" style={{ height: 'calc(100vh - 160px)', minHeight: '680px' }}>
                <header className="flex items-center justify-between border-b px-5 py-3">
                    <div>
                        <h1 className="text-lg font-semibold tracking-tight text-foreground">{t('graph.title')}</h1>
                        <p className="text-xs text-muted-foreground">{project?.name || projectId}</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="text-xs text-muted-foreground">
                            {viewLevel === 'packages' ? (locale === 'zh' ? '包视图' : 'Package View') : (locale === 'zh' ? '包详情' : 'Package Detail')}
                        </span>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Badge variant="outline">{stats.totalNodes} {t('graph.totalNodes')}</Badge>
                            <Badge variant="outline">{stats.totalEdges} {t('graph.totalEdges')}</Badge>
                            <Badge variant="secondary">{stats.visibleNodes} {locale === 'zh' ? '可见节点' : 'visible nodes'}</Badge>
                            <Badge variant="secondary">{stats.visibleEdges} {locale === 'zh' ? '可见边' : 'visible edges'}</Badge>
                        </div>
                    </div>
                </header>

                <GraphToolbar
                    searchQuery={searchQuery} onSearchQueryChange={setSearchQuery} onSearch={handleSearch} searchResults={searchResults}
                    onSelectSearchResult={handleSelectSearchResult}
                    packageOptions={packageOptions} selectedPackage={selectedPackage} onPackageChange={setSelectedPackage}
                    maxDepth={maxDepth} onMaxDepthChange={setMaxDepth} onReset={handleReset}
                    hasProfiles={(profileList?.profiles?.length ?? 0) > 0} heatMode={heatMode}
                    onToggleHeat={() => { const next = !heatMode; setHeatMode(next); if (next && heatMap.size === 0) loadHeatMap() }}
                    insightsPanelOpen={insightsPanelOpen}
                    onToggleInsights={() => setInsightsPanelOpen(!insightsPanelOpen)}
                    t={t} locale={locale}
                />

                <GraphBreadcrumb items={breadcrumbItems} />

                <div className="relative flex flex-1 overflow-hidden">
                    <main className="graph-container relative flex-1 overflow-hidden bg-background">
                        <div ref={containerRef} className="h-full w-full" />
                        {edgeDetail && (
                            <EdgeDetailCard
                                edgeDetail={edgeDetail}
                                onClose={() => { setEdgeDetail(null); clearEdgeHighlight() }}
                                onClickSource={() => { if (edgeDetail.sourceNode) { setEdgeDetail(null); highlightNode(edgeDetail.sourceNode.id); showNodeDetail(edgeDetail.sourceNode.id) } }}
                                onClickTarget={() => { if (edgeDetail.targetNode) { setEdgeDetail(null); highlightNode(edgeDetail.targetNode.id); showNodeDetail(edgeDetail.targetNode.id) } }}
                                locale={locale}
                            />
                        )}
                        {graphReady && <GraphLegend />}
                        {!graphReady && (
                            <div className="absolute inset-0 flex items-center justify-center">
                                <div className="text-center">
                                    <div className="text-4xl text-muted-foreground/40">&#9676;</div>
                                    <h2 className="mt-2 text-lg font-semibold text-foreground">{emptyTitle}</h2>
                                    <p className="mt-1 text-sm text-muted-foreground">{emptyHint}</p>
                                    {!isLoading && !error && (useFallback ? graphData?.nodes.length === 0 : pkgGraphData?.packages.length === 0) && <p className="mt-2 text-xs text-muted-foreground">{t('graph.empty.generateHint')}</p>}
                                </div>
                            </div>
                        )}
                        {contextMenu && (
                            <GraphContextMenu
                                x={contextMenu.x} y={contextMenu.y} nodeId={contextMenu.nodeId}
                                node={graphStateRef.current.nodeMap.get(contextMenu.nodeId)}
                                isExpanded={graphStateRef.current.expandedNodes.has(contextMenu.nodeId)}
                                onExpand={() => {
                                    if (viewLevel === 'packages' && packageGraphData?.packages.find(p => p.id === contextMenu.nodeId)) {
                                        expandPackageNode(contextMenu.nodeId)
                                    } else {
                                        expandNode(contextMenu.nodeId, maxDepthRef.current); renderVisibleGraph()
                                    }
                                }}
                                onCollapse={() => {
                                    if (viewLevel === 'package-detail' && expandedPackages.has(contextMenu.nodeId)) {
                                        collapseToPackageView()
                                    } else {
                                        collapseNode(contextMenu.nodeId)
                                    }
                                }}
                                onFocus={() => {
                                    if (viewLevel === 'packages') {
                                        const g = graphRef.current; if (g) { try { g.focusElement(contextMenu.nodeId, { animation: true }) } catch (_) {} }
                                    } else {
                                        graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); showNode(contextMenu.nodeId, true)
                                    }
                                }}
                                onViewCFG={() => { const n = graphStateRef.current.nodeMap.get(contextMenu.nodeId); if (n?.raw?.id) handleViewCFG(n.raw.id as string) }}
                                onHide={() => {
                                    graphStateRef.current.visibleNodes.delete(contextMenu.nodeId); graphStateRef.current.expandedNodes.delete(contextMenu.nodeId)
                                    if (useFallback) renderVisibleGraph()
                                    hideNodeDetail()
                                }}
                                onClose={() => setContextMenu(null)}
                                locale={locale}
                            />
                        )}
                    </main>

                    {(detail || activeInsight) && (
                        <NodeDetailPanel
                            detail={detail} activeInsight={activeInsight} drilldownData={drilldownData} drilldownLoading={drilldownLoading}
                            heatMode={heatMode} heatMap={heatMap} cfgLoading={cfgLoading} graphExpandedNodes={graphStateRef.current.expandedNodes}
                            onClose={hideNodeDetail}
                            onExpandNode={() => {
                                if (detail) {
                                    if (viewLevel === 'packages' && packageGraphData?.packages.find(p => p.id === detail.node.id)) {
                                        expandPackageNode(detail.node.id)
                                    } else {
                                        expandNode(detail.node.id, maxDepthRef.current); renderVisibleGraph()
                                    }
                                }
                            }}
                            onCollapseNode={() => {
                                if (detail) {
                                    if (viewLevel === 'package-detail' && expandedPackages.has(detail.node.id)) {
                                        collapseToPackageView()
                                    } else {
                                        collapseNode(detail.node.id)
                                    }
                                }
                            }}
                            onFocusNode={() => {
                                if (detail) {
                                    if (viewLevel === 'packages') {
                                        const g = graphRef.current; if (g) { try { g.focusElement(detail.node.id, { animation: true }) } catch (_) {} }
                                    } else {
                                        graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); showNode(detail.node.id, true)
                                    }
                                }
                            }}
                            onViewCFG={() => { if (detail?.node.raw?.id) handleViewCFG(detail.node.raw.id as string) }}
                            onHideNode={() => { if (detail) { graphStateRef.current.visibleNodes.delete(detail.node.id); graphStateRef.current.expandedNodes.delete(detail.node.id); if (useFallback) renderVisibleGraph(); hideNodeDetail() } }}
                            onShowNode={showNode} onShowNodeDetail={showNodeDetail} onHighlightNode={highlightNode} getNodeLabel={getNodeLabel}
                            t={t} locale={locale}
                        />
                    )}

                    {insightsPanelOpen && !detail && !activeInsight && (
                        <GraphStatsSidebar
                            projectId={projectId} graphReady={graphReady} stats={stats} graphState={graphStateRef.current} insightsData={insightsData}
                            onHighlightNode={highlightNode} onShowNodeDetail={(id) => { setInsightsPanelOpen(false); showNodeDetail(id) }}
                            onFocusNode={(id) => graphRef.current?.focusElement(id, { animation: true })}
                            onOpenInsight={(req) => { setInsightsPanelOpen(false); openInsight(req) }}
                            onSetPackage={setSelectedPackage}
                            onShowAndFocusNode={(id) => { graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); showNode(id, true) }}
                            onClose={() => setInsightsPanelOpen(false)}
                            t={t} locale={locale}
                        />
                    )}
                </div>
            </div>

            {cfgData && <CFGModal cfgData={cfgData} onClose={() => setCfgData(null)} locale={locale} />}
        </div>
    )
}
