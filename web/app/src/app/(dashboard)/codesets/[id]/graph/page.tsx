'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronRight, Maximize2, Minimize2 } from 'lucide-react'
import { api, type CFGData, type ProfileHotspotEntry } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { Badge } from '@/components/ui/badge'
import {
    type KGNode, type KGEdge, type GraphPayload, type DrilldownRequest, type GraphState, type GraphStats, type NodeDetail, type EdgeDetailData, type OverflowNode,
    createGraphState, derivePackage, deriveDisplayLabel, shortenLabel, getNodeTypeStyle, getEdgeTypeStyle, EMPTY_STATS, MAX_HORIZONTAL,
} from './_lib/types'
import { GraphModuleNav } from '@/components/graph-module-nav'
import { useImmersive } from '@/components/layout/immersive-mode'
import { GraphToolbar } from './_components/GraphToolbar'
import { GraphStatsSidebar } from './_components/GraphStatsSidebar'
import { NodeDetailPanel } from './_components/NodeDetailPanel'
import { EdgeDetailCard } from './_components/EdgeDetailCard'
import { GraphContextMenu } from './_components/GraphContextMenu'
import { GraphLegend } from './_components/GraphLegend'
import { CFGModal } from './_components/CFGModal'

export default function GraphPage() {
    const { t, locale } = useI18n()
    const { immersive, toggleImmersive } = useImmersive()
    const params = useParams()
    const projectId = params.id as string
    const containerRef = useRef<HTMLDivElement>(null)
    const graphRef = useRef<any>(null)
    const resizeHandlerRef = useRef<(() => void) | null>(null)
    const pendingDataRef = useRef<GraphPayload | null>(null)
    const lastFocusedNodeRef = useRef<string | null>(null)
    const lastFocusedEdgeRef = useRef<string | null>(null)
    const graphStateRef = useRef<GraphState>(createGraphState())
    const selectedPackageRef = useRef('')

    const [searchQuery, setSearchQuery] = useState('')
    const [searchResults, setSearchResults] = useState<KGNode[]>([])
    const [dataVersion, setDataVersion] = useState(0)
    const [packageOptions, setPackageOptions] = useState<string[]>([])
    const [selectedPackage, setSelectedPackage] = useState('')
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
    const { data: graphData, isLoading, error } = useQuery({ queryKey: ['graph', projectId], queryFn: () => api.graph.get(projectId, 800) })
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

    useEffect(() => {
        if (!searchQuery || searchQuery.length < 2) { setSearchResults([]); return }
        const lq = searchQuery.toLowerCase()
        const sel = selectedPackageRef.current
        setSearchResults(graphStateRef.current.allNodes.filter(n => n.label.toLowerCase().includes(lq)).filter(n => !sel || n.package === sel).slice(0, 20))
    }, [searchQuery, dataVersion])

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

    const renderVisibleGraph = () => {
        if (!graphRef.current) return
        const state = graphStateRef.current
        const nodes: any[] = []; const edges: any[] = []
        state.visibleNodes.forEach(nodeId => {
            const node = state.nodeMap.get(nodeId); if (!node) return
            const ts = getNodeTypeStyle(node.type)
            nodes.push({ id: node.id, type: ts.shape, data: { label: node.displayLabel, package: node.package, type: node.type }, style: { fill: ts.color, size: ts.shape === 'rect' ? [64, 40] : ts.shape === 'diamond' ? 52 : 48, radius: ts.shape === 'rect' ? 6 : undefined, labelText: shortenLabel(node.displayLabel) } })
        })
        // Render overflow ("+N more") virtual nodes
        state.overflowNodes.forEach((overflow) => {
            nodes.push({ id: overflow.id, type: 'rect', data: { label: `+${overflow.hiddenCount}`, type: '_overflow', parentId: overflow.parentId }, style: { fill: '#e2e8f0', stroke: '#94a3b8', size: [56, 32], radius: 16, labelText: `+${overflow.hiddenCount} more`, labelFontSize: 11, cursor: 'pointer' } })
            // Edge from parent to overflow node
            edges.push({ id: `${overflow.parentId}-${overflow.id}`, source: overflow.parentId, target: overflow.id, data: { label: 'overflow' }, style: { stroke: '#cbd5e1', lineDash: [4, 4] } })
        })
        state.allEdges.forEach(edge => {
            if (state.visibleNodes.has(edge.source) && state.visibleNodes.has(edge.target)) {
                const es = getEdgeTypeStyle(edge.label)
                edges.push({ id: `${edge.source}-${edge.target}-${edge.label}`, source: edge.source, target: edge.target, data: { label: edge.label }, style: { stroke: es.color, lineDash: es.dash } })
            }
        })
        graphRef.current.setData({ nodes, edges }); graphRef.current.render(); updateStats(); setGraphReady(true)
    }

    const expandNode = (nodeId: string, depth = 1) => {
        if (depth <= 0) return
        const state = graphStateRef.current; state.expandedNodes.add(nodeId); state.visibleNodes.add(nodeId)
        const sel = selectedPackageRef.current

        // Collect all candidate children (outgoing + incoming, excluding already visible)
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

        // Apply fan-out limit
        const visible = unique.slice(0, MAX_HORIZONTAL)
        visible.forEach(id => {
            state.visibleNodes.add(id)
            if (depth > 1 && !state.expandedNodes.has(id)) expandNode(id, depth - 1)
        })

        // Create overflow node for the rest
        const overflowId = `${nodeId}-overflow`
        if (unique.length > MAX_HORIZONTAL) {
            state.overflowNodes.set(overflowId, { id: overflowId, parentId: nodeId, hiddenCount: unique.length - MAX_HORIZONTAL, hiddenNodeIds: unique.slice(MAX_HORIZONTAL) })
        } else {
            state.overflowNodes.delete(overflowId)
        }
    }

    const isReachableWithout = (targetId: string, excludeNodeId: string) => (graphStateRef.current.edgesByTarget.get(targetId) || []).some(e => e.source !== excludeNodeId && graphStateRef.current.visibleNodes.has(e.source))

    const collectDescendants = (nodeId: string, result: Set<string>) => {
        (graphStateRef.current.edgesBySource.get(nodeId) || []).forEach(e => { if (!result.has(e.target) && graphStateRef.current.visibleNodes.has(e.target)) { result.add(e.target); collectDescendants(e.target, result) } })
    }

    const collapseNode = (nodeId: string) => {
        const state = graphStateRef.current; state.expandedNodes.delete(nodeId)
        const nodesToRemove = new Set<string>()
        ;(state.edgesBySource.get(nodeId) || []).forEach(e => { if (!isReachableWithout(e.target, nodeId)) { nodesToRemove.add(e.target); collectDescendants(e.target, nodesToRemove) } })
        nodesToRemove.forEach(id => { state.visibleNodes.delete(id); state.expandedNodes.delete(id); state.overflowNodes.delete(`${id}-overflow`) })
        state.overflowNodes.delete(`${nodeId}-overflow`)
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
        state.visibleNodes.add(nodeId); if (expand) expandNode(nodeId, 1)
        renderVisibleGraph()
        setTimeout(() => { if (graphRef.current) { graphRef.current.focusElement(nodeId, { animation: true }); highlightNode(nodeId) } }, 100)
    }

    const pickTopByDegree = (nodes: KGNode[], limit: number) => {
        const state = graphStateRef.current
        return nodes
            .map(n => ({ node: n, degree: (state.edgesBySource.get(n.id) || []).length + (state.edgesByTarget.get(n.id) || []).length }))
            .sort((a, b) => b.degree - a.degree)
            .slice(0, limit)
            .map(x => x.node)
    }

    const showHierarchicalView = () => {
        const state = graphStateRef.current
        state.visibleNodes.clear(); state.expandedNodes.clear(); state.overflowNodes.clear()
        const sel = selectedPackageRef.current

        // Layer 1: Package nodes
        const packages = state.allNodes.filter(n => n.type === 'Package' && (!sel || n.package === sel || n.label === sel))
        const topPackages = pickTopByDegree(packages, MAX_HORIZONTAL)
        topPackages.forEach(pkg => { state.visibleNodes.add(pkg.id); state.expandedNodes.add(pkg.id) })

        if (packages.length > MAX_HORIZONTAL) {
            const hidden = packages.filter(p => !topPackages.some(tp => tp.id === p.id))
            state.overflowNodes.set('packages-overflow', { id: 'packages-overflow', parentId: topPackages[0]?.id || '', hiddenCount: hidden.length, hiddenNodeIds: hidden.map(n => n.id) })
        }

        // Layer 2: For each package, find direct children via CONTAINS edges
        topPackages.forEach(pkg => {
            const childIds = (state.edgesBySource.get(pkg.id) || [])
                .filter(e => e.label === 'CONTAINS')
                .map(e => e.target)
                .filter(id => {
                    const n = state.nodeMap.get(id)
                    return n && ['Class', 'Struct', 'Interface', 'File', 'Function'].includes(n.type || '')
                })
            const childNodes = childIds.map(id => state.nodeMap.get(id)!).filter(Boolean)
            const topChildren = pickTopByDegree(childNodes, MAX_HORIZONTAL)
            topChildren.forEach(c => state.visibleNodes.add(c.id))

            if (childNodes.length > MAX_HORIZONTAL) {
                const overflowId = `${pkg.id}-overflow`
                const hidden = childNodes.filter(c => !topChildren.some(tc => tc.id === c.id))
                state.overflowNodes.set(overflowId, { id: overflowId, parentId: pkg.id, hiddenCount: hidden.length, hiddenNodeIds: hidden.map(n => n.id) })
            }
        })

        // Fallback: if no packages found, show top nodes by degree
        if (topPackages.length === 0) {
            const candidates = sel ? state.allNodes.filter(n => n.package === sel) : state.allNodes
            const top = pickTopByDegree(candidates, MAX_HORIZONTAL * 3)
            top.forEach(n => state.visibleNodes.add(n.id))
        }

        renderVisibleGraph()
    }

    const handleOverflowClick = (overflowNodeId: string) => {
        const state = graphStateRef.current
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

        renderVisibleGraph()
    }

    const hideNodeDetail = () => { setDetail(null); setEdgeDetail(null); setActiveInsight(null) }
    const openInsight = (req: DrilldownRequest) => { setDetail(null); setActiveInsight(req) }
    const getNodeLabel = (nodeId: string) => graphStateRef.current.nodeMap.get(nodeId)?.label || nodeId

    const applyGraphData = (payload: GraphPayload) => {
        const state = graphStateRef.current
        state.allNodes = payload.nodes; state.allEdges = payload.edges
        state.visibleNodes.clear(); state.expandedNodes.clear(); state.overflowNodes.clear(); state.nodeMap.clear(); state.edgesBySource.clear(); state.edgesByTarget.clear(); state.packages.clear()
        payload.nodes.forEach(n => { state.nodeMap.set(n.id, n); state.packages.add(n.package) })
        payload.edges.forEach(e => {
            if (!state.edgesBySource.has(e.source)) state.edgesBySource.set(e.source, []); state.edgesBySource.get(e.source)?.push(e)
            if (!state.edgesByTarget.has(e.target)) state.edgesByTarget.set(e.target, []); state.edgesByTarget.get(e.target)?.push(e)
        })
        setPackageOptions(Array.from(state.packages).sort()); setDataVersion(v => v + 1); updateStats(); showHierarchicalView()
    }

    // ─── G6 event handlers ───
    const handleNodeClick = (e: any) => {
        const id = e?.target?.id || e?.item?.id; if (!id) return; setContextMenu(null)
        // Handle overflow node click
        if (graphStateRef.current.overflowNodes.has(id)) { handleOverflowClick(id); return }
        highlightNode(id); showNodeDetail(id)
    }
    const handleNodeContextMenu = (e: any) => {
        e.preventDefault?.(); e.event?.preventDefault?.(); e.originalEvent?.preventDefault?.()
        const id = e?.target?.id || e?.item?.id; if (!id) return; highlightNode(id); showNodeDetail(id)
        const cx = e.client?.x ?? e.event?.clientX ?? e.originalEvent?.clientX ?? 0
        const cy = e.client?.y ?? e.event?.clientY ?? e.originalEvent?.clientY ?? 0
        const rect = containerRef.current?.getBoundingClientRect()
        setContextMenu({ x: rect ? cx - rect.left : cx, y: rect ? cy - rect.top : cy, nodeId: id })
    }
    const handleNodeDblClick = (e: any) => { const id = e?.target?.id || e?.item?.id; if (!id) return; graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); graphStateRef.current.overflowNodes.clear(); showNode(id, true); showNodeDetail(id) }
    const handleEdgeClick = (e: any) => {
        const g = graphRef.current; if (!g) return
        if (lastFocusedNodeRef.current) { try { g.setElementState(lastFocusedNodeRef.current, []) } catch (_) {}; lastFocusedNodeRef.current = null }
        clearEdgeHighlight(); setContextMenu(null)
        const edgeId = e?.target?.id || e?.item?.id; if (!edgeId) return
        try { g.setElementState(edgeId, ['selected']) } catch (_) {}; lastFocusedEdgeRef.current = edgeId
        let source = '', target = '', label = ''
        try { const d = g.getEdgeData(edgeId) as any; source = d?.source || ''; target = d?.target || ''; label = d?.data?.label || '' } catch (_) { try { const all: any[] = g.getEdgeData(); const m = all.find((d: any) => d.id === edgeId); if (m) { source = m.source; target = m.target; label = m.data?.label || '' } } catch (_2) {} }
        if (!source) { for (const edge of graphStateRef.current.allEdges) { if (`${edge.source}-${edge.target}-${edge.label}` === edgeId) { source = edge.source; target = edge.target; label = edge.label; break } } }
        if (source && target) { const sn = graphStateRef.current.nodeMap.get(source) || null; const tn = graphStateRef.current.nodeMap.get(target) || null; setEdgeDetail({ edge: { source, target, label }, sourceNode: sn, targetNode: tn }) }
        else console.warn('[edge:click] Could not resolve edge data. edgeId:', edgeId, 'event:', e)
    }
    const handleCanvasClick = () => { if (lastFocusedNodeRef.current && graphRef.current) { try { graphRef.current.setElementState(lastFocusedNodeRef.current, []) } catch (_) {} }; lastFocusedNodeRef.current = null; clearEdgeHighlight(); setContextMenu(null); hideNodeDetail() }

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
                layout: { type: 'dagre', rankdir: 'TB', nodesep: 60, ranksep: 80, align: 'UL' },
                node: { style: { size: (d: any) => d.style?.size || 48, fill: (d: any) => d.style?.fill || '#94a3b8', stroke: (d: any) => d.style?.stroke || '#fff', lineWidth: 2, radius: (d: any) => d.style?.radius, labelText: (d: any) => d.style?.labelText || shortenLabel(d.data?.label || d.id), labelPlacement: 'bottom', labelFontSize: 13, labelFill: '#374151', cursor: (d: any) => d.data?.type === '_overflow' ? 'pointer' : 'default' }, state: { hover: { fill: '#6366f1', shadowColor: '#4f46e5', shadowBlur: 10 }, selected: { stroke: '#f59e0b', lineWidth: 4, shadowColor: '#f59e0b', shadowBlur: 16 }, expanded: { stroke: '#10b981', lineWidth: 3 } } },
                edge: { style: { stroke: (d: any) => d.style?.stroke || '#d1d5db', lineWidth: 1, lineDash: (d: any) => d.style?.lineDash, endArrow: true }, state: { highlight: { stroke: '#4f46e5', lineWidth: 2 }, selected: { stroke: '#f59e0b', lineWidth: 3 } } },
            })
            graph.on('node:click', handleNodeClick); graph.on('node:dblclick', handleNodeDblClick); graph.on('node:contextmenu', handleNodeContextMenu)
            graph.on('edge:click', handleEdgeClick); graph.on('canvas:click', handleCanvasClick)
            graphRef.current = graph
            if (pendingDataRef.current) { applyGraphData(pendingDataRef.current); pendingDataRef.current = null }
            const handleResize = () => { if (!containerRef.current || !graphRef.current) return; const rw = containerRef.current.clientWidth, rh = containerRef.current.clientHeight; if (rw > 0 && rh > 0) { try { graphRef.current.setSize([rw, rh]) } catch (_) {} } }
            resizeHandlerRef.current = handleResize; window.addEventListener('resize', handleResize)
        }
        initGraph()
        return () => { mounted = false; if (resizeHandlerRef.current) window.removeEventListener('resize', resizeHandlerRef.current); if (graphRef.current) { graphRef.current.destroy(); graphRef.current = null } }
    }, [])

    // ─── Data effects ───
    useEffect(() => {
        if (!graphData || graphData.nodes.length === 0) { setGraphReady(false); return }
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
    }, [graphData])

    useEffect(() => { if (!graphReady) return; showHierarchicalView() }, [selectedPackage, graphReady])

    // ─── Handlers ───
    const handleReset = () => { hideNodeDetail(); showHierarchicalView() }
    const handleSearch = () => {
        if (!searchQuery || searchQuery.length < 2) { setSearchResults([]); return }
        const lq = searchQuery.toLowerCase(); const sel = selectedPackageRef.current
        setSearchResults(graphStateRef.current.allNodes.filter(n => n.label.toLowerCase().includes(lq)).filter(n => !sel || n.package === sel).slice(0, 20))
    }

    const emptyTitle = isLoading ? t('graph.empty.loadingTitle') : error ? t('graph.empty.errorTitle') : graphData?.nodes.length === 0 ? t('graph.empty.noDataTitle') : t('graph.empty.preparingTitle')
    const emptyHint = isLoading ? t('graph.empty.loadingHint') : error ? t('graph.empty.errorHint') : graphData?.nodes.length === 0 ? t('graph.empty.noDataHint') : t('graph.empty.preparingHint')

    return (
        <div className="flex flex-1 flex-col">
            <GraphModuleNav codesetId={projectId} />

            <div className="flex flex-1 flex-col overflow-hidden rounded-lg border bg-card">
                <header className="flex shrink-0 items-center justify-between border-b px-5 py-2">
                    <div>
                        <h1 className="text-base font-semibold tracking-tight text-foreground">{t('graph.title')}</h1>
                        <p className="text-xs text-muted-foreground">{project?.name || projectId}</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Badge variant="outline">{stats.totalNodes} {t('graph.totalNodes')}</Badge>
                            <Badge variant="outline">{stats.totalEdges} {t('graph.totalEdges')}</Badge>
                            <Badge variant="secondary">{stats.visibleNodes} {locale === 'zh' ? '可见节点' : 'visible nodes'}</Badge>
                            <Badge variant="secondary">{stats.visibleEdges} {locale === 'zh' ? '可见边' : 'visible edges'}</Badge>
                        </div>
                        <button type="button" onClick={toggleImmersive} title={immersive ? 'Exit fullscreen (Esc)' : 'Fullscreen'}
                            className="inline-flex items-center rounded border p-1.5 text-muted-foreground hover:text-foreground transition-colors">
                            {immersive ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                        </button>
                    </div>
                </header>

                <GraphToolbar
                    searchQuery={searchQuery} onSearchQueryChange={setSearchQuery} onSearch={handleSearch} searchResults={searchResults}
                    onSelectSearchResult={(node) => { graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); graphStateRef.current.overflowNodes.clear(); showNode(node.id, true); setSearchQuery(''); setSearchResults([]) }}
                    packageOptions={packageOptions} selectedPackage={selectedPackage} onPackageChange={setSelectedPackage}
                    onReset={handleReset}
                    hasProfiles={(profileList?.profiles?.length ?? 0) > 0} heatMode={heatMode}
                    onToggleHeat={() => { const next = !heatMode; setHeatMode(next); if (next && heatMap.size === 0) loadHeatMap() }}
                    insightsPanelOpen={insightsPanelOpen}
                    onToggleInsights={() => setInsightsPanelOpen(!insightsPanelOpen)}
                    t={t} locale={locale}
                />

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
                                    {!isLoading && !error && graphData?.nodes.length === 0 && <p className="mt-2 text-xs text-muted-foreground">{t('graph.empty.generateHint')}</p>}
                                </div>
                            </div>
                        )}
                        {contextMenu && (
                            <GraphContextMenu
                                x={contextMenu.x} y={contextMenu.y} nodeId={contextMenu.nodeId}
                                node={graphStateRef.current.nodeMap.get(contextMenu.nodeId)}
                                isExpanded={graphStateRef.current.expandedNodes.has(contextMenu.nodeId)}
                                onExpand={() => { expandNode(contextMenu.nodeId, 1); renderVisibleGraph() }}
                                onCollapse={() => collapseNode(contextMenu.nodeId)}
                                onFocus={() => { graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); graphStateRef.current.overflowNodes.clear(); showNode(contextMenu.nodeId, true) }}
                                onViewCFG={() => { const n = graphStateRef.current.nodeMap.get(contextMenu.nodeId); if (n?.raw?.id) handleViewCFG(n.raw.id as string) }}
                                onHide={() => { graphStateRef.current.visibleNodes.delete(contextMenu.nodeId); graphStateRef.current.expandedNodes.delete(contextMenu.nodeId); renderVisibleGraph(); hideNodeDetail() }}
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
                            onExpandNode={() => { if (detail) { expandNode(detail.node.id, 1); renderVisibleGraph() } }}
                            onCollapseNode={() => { if (detail) collapseNode(detail.node.id) }}
                            onFocusNode={() => { if (detail) { graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); graphStateRef.current.overflowNodes.clear(); showNode(detail.node.id, true) } }}
                            onViewCFG={() => { if (detail?.node.raw?.id) handleViewCFG(detail.node.raw.id as string) }}
                            onHideNode={() => { if (detail) { graphStateRef.current.visibleNodes.delete(detail.node.id); graphStateRef.current.expandedNodes.delete(detail.node.id); renderVisibleGraph(); hideNodeDetail() } }}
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
                            onShowAndFocusNode={(id) => { graphStateRef.current.visibleNodes.clear(); graphStateRef.current.expandedNodes.clear(); graphStateRef.current.overflowNodes.clear(); showNode(id, true) }}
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
