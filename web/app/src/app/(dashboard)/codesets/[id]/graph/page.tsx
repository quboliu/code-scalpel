'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronDown, ChevronRight, Flame, RotateCcw, Search, X, Expand, Shrink, Crosshair, GitBranch, EyeOff } from 'lucide-react'
import { api, type CFGData, type ProfileHotspotEntry } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'


type KGNode = {
    id: string
    label: string
    displayLabel: string
    package: string
    type?: string
    raw?: Record<string, unknown>
}

type KGEdge = {
    source: string
    target: string
    label: string
}

type GraphPayload = {
    nodes: KGNode[]
    edges: KGEdge[]
}

type DrilldownRequest = {
    kind: string
    id?: string
    key?: string
    target?: string
}

type GraphState = {
    allNodes: KGNode[]
    allEdges: KGEdge[]
    visibleNodes: Set<string>
    expandedNodes: Set<string>
    nodeMap: Map<string, KGNode>
    edgesBySource: Map<string, KGEdge[]>
    edgesByTarget: Map<string, KGEdge[]>
    packages: Set<string>
}

// 节点类型 → 形状 + 颜色映射
const NODE_TYPE_STYLES: Record<string, { shape: string; color: string; label: string }> = {
    Package:   { shape: 'diamond', color: '#7c3aed', label: 'Package' },
    File:      { shape: 'rect',    color: '#64748b', label: 'File' },
    Class:     { shape: 'rect',    color: '#2563eb', label: 'Class' },
    Struct:    { shape: 'rect',    color: '#0891b2', label: 'Struct' },
    Interface: { shape: 'diamond', color: '#8b5cf6', label: 'Interface' },
    Function:  { shape: 'circle',  color: '#059669', label: 'Function' },
    Method:    { shape: 'circle',  color: '#16a34a', label: 'Method' },
    Variable:  { shape: 'circle',  color: '#d97706', label: 'Variable' },
    Constant:  { shape: 'circle',  color: '#ea580c', label: 'Constant' },
    Enum:      { shape: 'diamond', color: '#dc2626', label: 'Enum' },
    TypeAlias: { shape: 'rect',    color: '#6366f1', label: 'TypeAlias' },
    Field:     { shape: 'circle',  color: '#f59e0b', label: 'Field' },
    Parameter: { shape: 'circle',  color: '#78716c', label: 'Parameter' },
    BasicBlock: { shape: 'rect',  color: '#e11d48', label: 'BasicBlock' },
}

const DEFAULT_NODE_STYLE = { shape: 'circle', color: '#94a3b8', label: 'Entity' }

type EdgeStyle = { color: string; label: string; dash?: number[] }

const EDGE_TYPE_STYLES: Record<string, EdgeStyle> = {
    CALLS:    { color: '#94a3b8', label: 'Calls' },
    CONTAINS: { color: '#7c3aed', label: 'Contains', dash: [6, 3] },
    DEFINES:  { color: '#0891b2', label: 'Defines', dash: [4, 4] },
    READS:    { color: '#0ea5e9', label: 'Reads', dash: [3, 3] },
    WRITES:   { color: '#f97316', label: 'Writes', dash: [3, 3] },
    CFG_NEXT: { color: '#64748b', label: 'Next' },
    CFG_TRUE: { color: '#16a34a', label: 'True' },
    CFG_FALSE: { color: '#dc2626', label: 'False' },
}

const DEFAULT_EDGE_STYLE: EdgeStyle = { color: '#d1d5db', label: 'Related' }

const getEdgeTypeStyle = (type?: string) => {
    if (!type) return DEFAULT_EDGE_STYLE
    return EDGE_TYPE_STYLES[type] || DEFAULT_EDGE_STYLE
}

const getNodeTypeStyle = (type?: string) => {
    if (!type) return DEFAULT_NODE_STYLE
    return NODE_TYPE_STYLES[type] || DEFAULT_NODE_STYLE
}

const createGraphState = (): GraphState => ({
    allNodes: [],
    allEdges: [],
    visibleNodes: new Set(),
    expandedNodes: new Set(),
    nodeMap: new Map(),
    edgesBySource: new Map(),
    edgesByTarget: new Map(),
    packages: new Set(),
})

const extractPackage = (name: string): string => {
    if (!name) return 'unknown'
    const match = name.match(/^\(\*?([^.)]+)/)
    if (match) return match[1]
    const parts = name.split('.')
    if (parts.length > 1) return parts[0]
    return 'unknown'
}

const derivePackage = (label: string, nodeType?: string, props?: Record<string, unknown>): string => {
    if (props && typeof props.package === 'string' && props.package.trim()) {
        return props.package.trim()
    }
    if (props && typeof props.qualified_name === 'string' && props.qualified_name.trim()) {
        const qualified = props.qualified_name.trim()
        const atIndex = qualified.indexOf('@')
        if (atIndex >= 0) {
            const afterAt = qualified.slice(atIndex + 1)
            const lastDot = afterAt.lastIndexOf('.')
            if (lastDot > 0) {
                return afterAt.slice(0, lastDot)
            }
            return afterAt
        }
        const lastDot = qualified.lastIndexOf('.')
        if (lastDot > 0) {
            return qualified.slice(0, lastDot)
        }
    }
    if (nodeType === 'Package' && label) {
        return label
    }
    return extractPackage(label)
}

const deriveDisplayLabel = (
    label: string,
    nodeType?: string,
    props?: Record<string, unknown>
): string => {
    const name = typeof props?.name === 'string' && props.name.trim() ? props.name.trim() : label
    if (nodeType === 'Package') {
        const qualified = typeof props?.qualified_name === 'string' ? props.qualified_name : ''
        if (qualified && qualified.includes('@')) {
            const afterAt = qualified.split('@')[1]
            return afterAt || name
        }
        return name
    }
    if (typeof props?.qualified_name === 'string' && props.qualified_name.trim()) {
        const qualified = props.qualified_name.trim()
        const atIndex = qualified.indexOf('@')
        if (atIndex >= 0) {
            const afterAt = qualified.slice(atIndex + 1)
            const lastDot = afterAt.lastIndexOf('.')
            if (lastDot > 0) {
                return afterAt.slice(lastDot + 1)
            }
            return afterAt
        }
        const lastDot = qualified.lastIndexOf('.')
        if (lastDot > 0) {
            return qualified.slice(lastDot + 1)
        }
    }
    return name
}

const shortenLabel = (label: string): string => {
    if (!label) return ''
    if (label.length > 20) {
        const parts = label.split('.')
        if (parts.length > 1) {
            return `...${parts[parts.length - 1].slice(0, 15)}`
        }
        return `${label.slice(0, 17)}...`
    }
    return label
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

    const [searchQuery, setSearchQuery] = useState('')
    const [searchResults, setSearchResults] = useState<KGNode[]>([])
    const [dataVersion, setDataVersion] = useState(0)
    const [packageOptions, setPackageOptions] = useState<string[]>([])
    const [selectedPackage, setSelectedPackage] = useState('')
    const [maxDepth, setMaxDepth] = useState(2)
    const [stats, setStats] = useState<{
        totalNodes: number
        totalEdges: number
        visibleNodes: number
        visibleEdges: number
        nodeTypeDist: { type: string; count: number; color: string }[]
        edgeTypeDist: { type: string; count: number; color: string }[]
        packageDist: { name: string; count: number }[]
        avgDegree: number
        maxInDegree: { label: string; degree: number } | null
        maxOutDegree: { label: string; degree: number } | null
        isolatedNodes: number
        density: number
    }>({
        totalNodes: 0, totalEdges: 0, visibleNodes: 0, visibleEdges: 0,
        nodeTypeDist: [], edgeTypeDist: [], packageDist: [],
        avgDegree: 0, maxInDegree: null, maxOutDegree: null, isolatedNodes: 0, density: 0,
    })
    const [detail, setDetail] = useState<{
        node: KGNode
        outEdges: KGEdge[]
        inEdges: KGEdge[]
    } | null>(null)
    const [edgeDetail, setEdgeDetail] = useState<{
        edge: KGEdge
        sourceNode: KGNode | null
        targetNode: KGNode | null
    } | null>(null)
    const [activeInsight, setActiveInsight] = useState<DrilldownRequest | null>(null)
    const [graphReady, setGraphReady] = useState(false)
    const [cfgData, setCfgData] = useState<CFGData | null>(null)
    const [cfgLoading, setCfgLoading] = useState(false)
    const cfgCanvasRef = useRef<HTMLCanvasElement>(null)
    const [heatMode, setHeatMode] = useState(false)
    const [heatMap, setHeatMap] = useState<Map<string, ProfileHotspotEntry>>(new Map())
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; nodeId: string } | null>(null)
    const [actionsExpanded, setActionsExpanded] = useState(false)
    const [nodeTableExpanded, setNodeTableExpanded] = useState(false)
    const [edgeTableExpanded, setEdgeTableExpanded] = useState(false)

    const handleViewCFG = useCallback(async (functionId: string) => {
        setCfgLoading(true)
        try {
            const data = await api.graph.cfg(projectId, functionId)
            setCfgData(data)
        } catch {
            setCfgData(null)
        } finally {
            setCfgLoading(false)
        }
    }, [projectId])

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const {
        data: graphData,
        isLoading,
        error,
    } = useQuery({
        queryKey: ['graph', projectId],
        queryFn: () => api.graph.get(projectId, 800),
    })

    const { data: insightsData } = useQuery({
        queryKey: ['graph-insights', projectId],
        queryFn: () => api.graph.insights(projectId),
    })

    const { data: profileList } = useQuery({
        queryKey: ['profiles', projectId],
        queryFn: () => api.profile.list(projectId),
    })

    const loadHeatMap = useCallback(async () => {
        const profiles = profileList?.profiles
        if (!profiles || profiles.length === 0) return
        try {
            const data = await api.profile.hotspots(projectId, profiles[0].id)
            const map = new Map<string, ProfileHotspotEntry>()
            for (const h of data.hotspots) {
                // Match pprof function name to graph node labels
                map.set(h.function, h)
            }
            setHeatMap(map)
        } catch {
            setHeatMap(new Map())
        }
    }, [projectId, profileList])

    const { data: drilldownData, isLoading: drilldownLoading } = useQuery({
        queryKey: ['graph-insight-drilldown', projectId, activeInsight?.kind, activeInsight?.id, activeInsight?.key, activeInsight?.target],
        queryFn: () => api.graph.drilldown(projectId, activeInsight!),
        enabled: !!activeInsight,
    })

    useEffect(() => {
        selectedPackageRef.current = selectedPackage
    }, [selectedPackage])

    useEffect(() => {
        maxDepthRef.current = maxDepth
    }, [maxDepth])

    useEffect(() => {
        if (!searchQuery || searchQuery.length < 2) {
            setSearchResults([])
            return
        }
        const lowerQuery = searchQuery.toLowerCase()
        const selected = selectedPackageRef.current
        const results = graphStateRef.current.allNodes
            .filter((node) => node.label.toLowerCase().includes(lowerQuery))
            .filter((node) => !selected || node.package === selected)
            .slice(0, 20)
        setSearchResults(results)
    }, [searchQuery, dataVersion])

    const updateStats = () => {
        const state = graphStateRef.current
        const visible = state.visibleNodes

        // Visible edges
        const visibleEdgesList = state.allEdges.filter(
            (e) => visible.has(e.source) && visible.has(e.target)
        )
        const visibleEdges = visibleEdgesList.length

        // Node type distribution (visible only)
        const nodeTypeCounts = new Map<string, number>()
        visible.forEach((id) => {
            const node = state.nodeMap.get(id)
            if (node) {
                const t = node.type || 'Unknown'
                nodeTypeCounts.set(t, (nodeTypeCounts.get(t) || 0) + 1)
            }
        })
        const nodeTypeDist = Array.from(nodeTypeCounts.entries())
            .map(([type, count]) => ({ type, count, color: getNodeTypeStyle(type).color }))
            .sort((a, b) => b.count - a.count)

        // Edge type distribution (visible only)
        const edgeTypeCounts = new Map<string, number>()
        visibleEdgesList.forEach((e) => {
            const t = e.label || 'Unknown'
            edgeTypeCounts.set(t, (edgeTypeCounts.get(t) || 0) + 1)
        })
        const edgeTypeDist = Array.from(edgeTypeCounts.entries())
            .map(([type, count]) => ({ type, count, color: getEdgeTypeStyle(type).color }))
            .sort((a, b) => b.count - a.count)

        // Package distribution (visible only)
        const pkgCounts = new Map<string, number>()
        visible.forEach((id) => {
            const node = state.nodeMap.get(id)
            if (node) {
                const p = node.package || 'unknown'
                pkgCounts.set(p, (pkgCounts.get(p) || 0) + 1)
            }
        })
        const packageDist = Array.from(pkgCounts.entries())
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count)

        // Degree analysis (visible only)
        const inDeg = new Map<string, number>()
        const outDeg = new Map<string, number>()
        visible.forEach((id) => { inDeg.set(id, 0); outDeg.set(id, 0) })
        visibleEdgesList.forEach((e) => {
            outDeg.set(e.source, (outDeg.get(e.source) || 0) + 1)
            inDeg.set(e.target, (inDeg.get(e.target) || 0) + 1)
        })

        let maxIn: { label: string; degree: number } | null = null
        let maxOut: { label: string; degree: number } | null = null
        let isolatedNodes = 0
        let totalDeg = 0

        visible.forEach((id) => {
            const ind = inDeg.get(id) || 0
            const outd = outDeg.get(id) || 0
            totalDeg += ind + outd
            if (ind === 0 && outd === 0) isolatedNodes++
            const node = state.nodeMap.get(id)
            const label = node?.displayLabel || id
            if (!maxIn || ind > maxIn.degree) maxIn = { label, degree: ind }
            if (!maxOut || outd > maxOut.degree) maxOut = { label, degree: outd }
        })

        const n = visible.size
        const avgDegree = n > 0 ? totalDeg / n : 0
        const density = n > 1 ? visibleEdges / (n * (n - 1)) : 0

        setStats({
            totalNodes: state.allNodes.length,
            totalEdges: state.allEdges.length,
            visibleNodes: n,
            visibleEdges,
            nodeTypeDist,
            edgeTypeDist,
            packageDist,
            avgDegree,
            maxInDegree: maxIn,
            maxOutDegree: maxOut,
            isolatedNodes,
            density,
        })
    }

    const scheduleStopLayout = () => {
        if (stopLayoutTimerRef.current) {
            window.clearTimeout(stopLayoutTimerRef.current)
        }
        stopLayoutTimerRef.current = window.setTimeout(() => {
            const graph = graphRef.current
            if (!graph) return
            if (typeof graph.stopLayout === 'function') {
                graph.stopLayout()
            }
            const controller = graph.getLayoutController?.()
            if (controller && typeof controller.stop === 'function') {
                controller.stop()
            }
        }, 1200)
    }

    const renderVisibleGraph = () => {
        if (!graphRef.current) return
        const state = graphStateRef.current
        const nodes: any[] = []
        const edges: any[] = []

        state.visibleNodes.forEach((nodeId) => {
            const node = state.nodeMap.get(nodeId)
            if (!node) return
            const typeStyle = getNodeTypeStyle(node.type)
            nodes.push({
                id: node.id,
                type: typeStyle.shape,
                data: {
                    label: node.displayLabel,
                    package: node.package,
                    type: node.type,
                },
                style: {
                    fill: typeStyle.color,
                    size: typeStyle.shape === 'rect' ? [40, 28] : typeStyle.shape === 'diamond' ? 36 : 32,
                    radius: typeStyle.shape === 'rect' ? 4 : undefined,
                    labelText: shortenLabel(node.displayLabel),
                },
            })
        })

        state.allEdges.forEach((edge) => {
            if (state.visibleNodes.has(edge.source) && state.visibleNodes.has(edge.target)) {
                const edgeStyle = getEdgeTypeStyle(edge.label)
                edges.push({
                    id: `${edge.source}-${edge.target}-${edge.label}`,
                    source: edge.source,
                    target: edge.target,
                    data: { label: edge.label },
                    style: {
                        stroke: edgeStyle.color,
                        lineDash: edgeStyle.dash,
                    },
                })
            }
        })

        graphRef.current.setData({ nodes, edges })
        graphRef.current.render()
        scheduleStopLayout()
        updateStats()
        setGraphReady(true)
    }

    const expandNode = (nodeId: string, depth = 1) => {
        if (depth <= 0) return
        const state = graphStateRef.current
        state.expandedNodes.add(nodeId)
        state.visibleNodes.add(nodeId)

        const outEdges = state.edgesBySource.get(nodeId) || []
        const inEdges = state.edgesByTarget.get(nodeId) || []
        const selected = selectedPackageRef.current

        outEdges.forEach((edge) => {
            const targetNode = state.nodeMap.get(edge.target)
            if (targetNode && (!selected || targetNode.package === selected)) {
                state.visibleNodes.add(edge.target)
                if (depth > 1 && !state.expandedNodes.has(edge.target)) {
                    expandNode(edge.target, depth - 1)
                }
            }
        })

        inEdges.forEach((edge) => {
            const sourceNode = state.nodeMap.get(edge.source)
            if (sourceNode && (!selected || sourceNode.package === selected)) {
                state.visibleNodes.add(edge.source)
                if (depth > 1 && !state.expandedNodes.has(edge.source)) {
                    expandNode(edge.source, depth - 1)
                }
            }
        })
    }

    const isReachableWithout = (targetId: string, excludeNodeId: string): boolean => {
        const state = graphStateRef.current
        const inEdges = state.edgesByTarget.get(targetId) || []
        return inEdges.some(
            (edge) => edge.source !== excludeNodeId && state.visibleNodes.has(edge.source)
        )
    }

    const collectDescendants = (nodeId: string, result: Set<string>) => {
        const state = graphStateRef.current
        const outEdges = state.edgesBySource.get(nodeId) || []
        outEdges.forEach((edge) => {
            if (!result.has(edge.target) && state.visibleNodes.has(edge.target)) {
                result.add(edge.target)
                collectDescendants(edge.target, result)
            }
        })
    }

    const collapseNode = (nodeId: string) => {
        const state = graphStateRef.current
        state.expandedNodes.delete(nodeId)

        const outEdges = state.edgesBySource.get(nodeId) || []
        const nodesToRemove = new Set<string>()

        outEdges.forEach((edge) => {
            const targetId = edge.target
            if (!isReachableWithout(targetId, nodeId)) {
                nodesToRemove.add(targetId)
                collectDescendants(targetId, nodesToRemove)
            }
        })

        nodesToRemove.forEach((id) => {
            state.visibleNodes.delete(id)
            state.expandedNodes.delete(id)
        })

        renderVisibleGraph()
    }

    const showNode = (nodeId: string, expand = true) => {
        const state = graphStateRef.current
        if (!state.nodeMap.has(nodeId)) return

        state.visibleNodes.add(nodeId)
        if (expand) {
            expandNode(nodeId, maxDepthRef.current)
        }

        renderVisibleGraph()

        setTimeout(() => {
            if (graphRef.current) {
                graphRef.current.focusElement(nodeId, { animation: true })
                highlightNode(nodeId)
            }
        }, 100)
    }

    const showTopNodes = (count: number) => {
        const state = graphStateRef.current
        const selected = selectedPackageRef.current
        const candidateNodes = selected
            ? state.allNodes.filter((node) => node.package === selected)
            : state.allNodes
        const degrees = new Map<string, number>()

        candidateNodes.forEach((node) => {
            const outDegree = (state.edgesBySource.get(node.id) || []).length
            const inDegree = (state.edgesByTarget.get(node.id) || []).length
            degrees.set(node.id, outDegree + inDegree)
        })

        const sorted = Array.from(degrees.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, count)

        state.visibleNodes.clear()
        sorted.forEach(([nodeId]) => {
            state.visibleNodes.add(nodeId)
        })

        renderVisibleGraph()
    }

    const clearEdgeHighlight = () => {
        if (lastFocusedEdgeRef.current && graphRef.current) {
            try { graphRef.current.setElementState(lastFocusedEdgeRef.current, []) } catch (_) {}
            lastFocusedEdgeRef.current = null
        }
    }

    const highlightNode = (nodeId: string) => {
        const graph = graphRef.current
        if (!graph) return
        clearEdgeHighlight()
        // Clear previous node selection
        const prevId = lastFocusedNodeRef.current
        if (prevId && prevId !== nodeId) {
            try { graph.setElementState(prevId, []) } catch (_) { /* node may not be visible */ }
        }
        // Highlight new selection
        try { graph.setElementState(nodeId, ['selected']) } catch (_) { /* ignore */ }
        lastFocusedNodeRef.current = nodeId
    }

    const showNodeDetail = (nodeId: string) => {
        const state = graphStateRef.current
        const node = state.nodeMap.get(nodeId)
        if (!node) return
        const outEdges = state.edgesBySource.get(nodeId) || []
        const inEdges = state.edgesByTarget.get(nodeId) || []
        setActiveInsight(null)
        setEdgeDetail(null)
        setDetail({ node, outEdges, inEdges })
    }

    const showEdgeDetail = (sourceId: string, targetId: string, edgeLabel: string) => {
        const state = graphStateRef.current
        const sourceNode = state.nodeMap.get(sourceId) || null
        const targetNode = state.nodeMap.get(targetId) || null
        // Don't clear detail/activeInsight — edgeDetail is a floating overlay
        // that doesn't affect sidebar layout (avoids G6 resize crash)
        setEdgeDetail({ edge: { source: sourceId, target: targetId, label: edgeLabel }, sourceNode, targetNode })
    }

    const hideNodeDetail = () => {
        setDetail(null)
        setEdgeDetail(null)
        setActiveInsight(null)
    }

    const openInsight = (request: DrilldownRequest) => {
        setDetail(null)
        setActiveInsight(request)
    }

    const applyGraphData = (payload: GraphPayload) => {
        const state = graphStateRef.current
        state.allNodes = payload.nodes
        state.allEdges = payload.edges
        state.visibleNodes.clear()
        state.expandedNodes.clear()
        state.nodeMap.clear()
        state.edgesBySource.clear()
        state.edgesByTarget.clear()
        state.packages.clear()

        payload.nodes.forEach((node) => {
            state.nodeMap.set(node.id, node)
            state.packages.add(node.package)
        })

        payload.edges.forEach((edge) => {
            if (!state.edgesBySource.has(edge.source)) {
                state.edgesBySource.set(edge.source, [])
            }
            state.edgesBySource.get(edge.source)?.push(edge)

            if (!state.edgesByTarget.has(edge.target)) {
                state.edgesByTarget.set(edge.target, [])
            }
            state.edgesByTarget.get(edge.target)?.push(edge)
        })

        setPackageOptions(Array.from(state.packages).sort())
        setDataVersion((version) => version + 1)
        updateStats()
        showTopNodes(20)
    }

    const handleNodeClick = (e: any) => {
        const nodeId = e?.target?.id || e?.item?.id
        if (!nodeId) return
        setContextMenu(null)
        highlightNode(nodeId)
        showNodeDetail(nodeId)
    }

    const handleNodeContextMenu = (e: any) => {
        e.preventDefault?.()
        if (e.event?.preventDefault) e.event.preventDefault()
        if (e.originalEvent?.preventDefault) e.originalEvent.preventDefault()
        const nodeId = e?.target?.id || e?.item?.id
        if (!nodeId) return
        highlightNode(nodeId)
        showNodeDetail(nodeId)
        const clientX = e.client?.x ?? e.event?.clientX ?? e.originalEvent?.clientX ?? 0
        const clientY = e.client?.y ?? e.event?.clientY ?? e.originalEvent?.clientY ?? 0
        // Convert to position relative to graph container
        const container = containerRef.current?.getBoundingClientRect()
        const x = container ? clientX - container.left : clientX
        const y = container ? clientY - container.top : clientY
        setContextMenu({ x, y, nodeId })
    }

    const handleNodeDblClick = (e: any) => {
        const nodeId = e?.target?.id || e?.item?.id
        if (!nodeId) return
        const state = graphStateRef.current
        state.visibleNodes.clear()
        state.expandedNodes.clear()
        showNode(nodeId, true)
        showNodeDetail(nodeId)
    }

    const handleEdgeClick = (e: any) => {
        const graph = graphRef.current
        if (!graph) return

        // Clear previous highlights
        if (lastFocusedNodeRef.current) {
            try { graph.setElementState(lastFocusedNodeRef.current, []) } catch (_) {}
            lastFocusedNodeRef.current = null
        }
        clearEdgeHighlight()
        setContextMenu(null)

        const edgeId = e?.target?.id || e?.item?.id
        if (!edgeId) return

        try { graph.setElementState(edgeId, ['selected']) } catch (_) {}
        lastFocusedEdgeRef.current = edgeId

        // Get edge source/target from G6's edge data
        // G6 v5: getEdgeData(id) returns the data we set via setData
        let source = '', target = '', label = ''
        try {
            const d = graph.getEdgeData(edgeId) as any
            source = d?.source || ''
            target = d?.target || ''
            label = d?.data?.label || ''
        } catch (_) {
            // Fallback: scan all edges
            try {
                const all: any[] = graph.getEdgeData()
                const m = all.find((d: any) => d.id === edgeId)
                if (m) { source = m.source; target = m.target; label = m.data?.label || '' }
            } catch (_2) {}
        }

        // If G6 API didn't work, parse from our edge ID format: "source-target-label"
        if (!source) {
            const state = graphStateRef.current
            for (const edge of state.allEdges) {
                if (`${edge.source}-${edge.target}-${edge.label}` === edgeId) {
                    source = edge.source; target = edge.target; label = edge.label
                    break
                }
            }
        }

        if (source && target) {
            showEdgeDetail(source, target, label)
        } else {
            // Debug: log what G6 gives us so we can fix it
            console.warn('[edge:click] Could not resolve edge data. edgeId:', edgeId, 'event:', e)
        }
    }

    const handleCanvasClick = () => {
        // Clear selection highlight
        const prevId = lastFocusedNodeRef.current
        if (prevId && graphRef.current) {
            try { graphRef.current.setElementState(prevId, []) } catch (_) { /* ignore */ }
        }
        lastFocusedNodeRef.current = null
        clearEdgeHighlight()
        setContextMenu(null)
        hideNodeDetail()
    }

    useEffect(() => {
        let mounted = true
        const initGraph = async () => {
            if (!containerRef.current || graphRef.current) return
            const { Graph } = await import('@antv/g6')
            if (!mounted || !containerRef.current) return

            const width = containerRef.current.clientWidth || 800
            const height = containerRef.current.clientHeight || 600

            const graph = new Graph({
                container: containerRef.current,
                width,
                height,
                autoFit: 'view',
                autoResize: false,
                behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
                layout: {
                    type: 'force',
                    preventOverlap: true,
                    nodeSize: 40,
                    linkDistance: 100,
                    maxIteration: 300,
                    minMovement: 0.5,
                    damping: 0.9,
                    gravity: 10,
                },
                node: {
                    style: {
                        size: (d: any) => d.style?.size || 32,
                        fill: (d: any) => d.style?.fill || '#94a3b8',
                        stroke: '#fff',
                        lineWidth: 2,
                        radius: (d: any) => d.style?.radius,
                        labelText: (d: any) => d.style?.labelText || shortenLabel(d.data?.label || d.id),
                        labelPlacement: 'bottom',
                        labelFontSize: 10,
                        labelFill: '#374151',
                    },
                    state: {
                        hover: {
                            fill: '#6366f1',
                            shadowColor: '#4f46e5',
                            shadowBlur: 10,
                        },
                        selected: {
                            stroke: '#f59e0b',
                            lineWidth: 4,
                            shadowColor: '#f59e0b',
                            shadowBlur: 16,
                        },
                        expanded: {
                            stroke: '#10b981',
                            lineWidth: 3,
                        },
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
                        highlight: {
                            stroke: '#4f46e5',
                            lineWidth: 2,
                        },
                        selected: {
                            stroke: '#f59e0b',
                            lineWidth: 3,
                        },
                    },
                },
            })

            graph.on('node:click', handleNodeClick)
            graph.on('node:dblclick', handleNodeDblClick)
            graph.on('node:contextmenu', handleNodeContextMenu)
            graph.on('edge:click', handleEdgeClick)
            graph.on('canvas:click', handleCanvasClick)

            graphRef.current = graph

            if (pendingDataRef.current) {
                applyGraphData(pendingDataRef.current)
                pendingDataRef.current = null
            }

            const handleResize = () => {
                if (!containerRef.current || !graphRef.current) return
                const w = containerRef.current.clientWidth
                const h = containerRef.current.clientHeight
                if (w > 0 && h > 0) {
                    try { graphRef.current.setSize([w, h]) } catch (_) {}
                }
            }

            resizeHandlerRef.current = handleResize
            window.addEventListener('resize', handleResize)
        }

        initGraph()

        return () => {
            mounted = false
            if (resizeHandlerRef.current) {
                window.removeEventListener('resize', resizeHandlerRef.current)
            }
            if (stopLayoutTimerRef.current) {
                window.clearTimeout(stopLayoutTimerRef.current)
                stopLayoutTimerRef.current = null
            }
            if (graphRef.current) {
                graphRef.current.destroy()
                graphRef.current = null
            }
        }
    }, [])

    useEffect(() => {
        if (!graphData || graphData.nodes.length === 0) {
            setGraphReady(false)
            return
        }

        const nodes: KGNode[] = graphData.nodes.map((node) => {
            const properties = node.properties || {}
            const fullLabel =
                (typeof properties.qualified_name === 'string' && properties.qualified_name.trim()) ||
                node.name ||
                node.id
            const pkg = derivePackage(fullLabel, node.type, properties)
            const displayLabel = deriveDisplayLabel(fullLabel, node.type, { ...properties, name: node.name })
            return {
                id: node.id,
                label: fullLabel,
                displayLabel: displayLabel || fullLabel,
                package: pkg || 'unknown',
                type: node.type,
                raw: properties,
            }
        })

        const nodeIds = new Set(nodes.map((node) => node.id))
        const edges: KGEdge[] = graphData.edges
            .filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target))
            .map((edge) => ({
                source: edge.source,
                target: edge.target,
                label: edge.type || 'calls',
            }))

        const payload = { nodes, edges }
        if (graphRef.current) {
            applyGraphData(payload)
        } else {
            pendingDataRef.current = payload
        }
    }, [graphData])

    useEffect(() => {
        if (!graphReady) return
        const state = graphStateRef.current
        state.visibleNodes.clear()
        state.expandedNodes.clear()
        showTopNodes(20)
    }, [selectedPackage, graphReady])

    useEffect(() => {
        if (!graphReady) return
        const nodeId = lastFocusedNodeRef.current
        if (!nodeId) return
        const state = graphStateRef.current
        state.visibleNodes.clear()
        state.expandedNodes.clear()
        showNode(nodeId, true)
    }, [maxDepth, graphReady])

    const handleReset = () => {
        const state = graphStateRef.current
        state.visibleNodes.clear()
        state.expandedNodes.clear()
        showTopNodes(20)
        hideNodeDetail()
    }

    const handleSearch = () => {
        if (!searchQuery || searchQuery.length < 2) {
            setSearchResults([])
            return
        }
        const lowerQuery = searchQuery.toLowerCase()
        const selected = selectedPackageRef.current
        const results = graphStateRef.current.allNodes
            .filter((node) => node.label.toLowerCase().includes(lowerQuery))
            .filter((node) => !selected || node.package === selected)
            .slice(0, 20)
        setSearchResults(results)
    }

    const getNodeLabel = (nodeId: string) => {
        const node = graphStateRef.current.nodeMap.get(nodeId)
        return node?.label || nodeId
    }

    const emptyTitle = isLoading
        ? t('graph.empty.loadingTitle')
        : error
            ? t('graph.empty.errorTitle')
            : graphData?.nodes.length === 0
                ? t('graph.empty.noDataTitle')
                : t('graph.empty.preparingTitle')

    const emptyHint = isLoading
        ? t('graph.empty.loadingHint')
        : error
            ? t('graph.empty.errorHint')
            : graphData?.nodes.length === 0
                ? t('graph.empty.noDataHint')
                : t('graph.empty.preparingHint')

    return (
        <div className="flex flex-1 flex-col">
            <nav className="mb-4 flex items-center gap-1.5 px-1 text-sm text-muted-foreground">
                <Link href={`/codesets/${projectId}`} className="hover:text-foreground transition-colors">
                    {project?.name || projectId}
                </Link>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="text-foreground font-medium">{t('graph.title')}</span>
            </nav>

            <div className="flex flex-1 flex-col overflow-hidden rounded-lg border bg-card" style={{ height: 'calc(100vh - 160px)', minHeight: '680px' }}>
                <header className="flex items-center justify-between border-b px-5 py-3">
                    <div>
                        <h1 className="text-lg font-semibold tracking-tight text-foreground">{t('graph.title')}</h1>
                        <p className="text-xs text-muted-foreground">{project?.name || projectId}</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="text-xs text-muted-foreground">{t('graph.dataSource')}</span>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Badge variant="outline">{stats.totalNodes} {t('graph.totalNodes')}</Badge>
                            <Badge variant="outline">{stats.totalEdges} {t('graph.totalEdges')}</Badge>
                            <Badge variant="secondary">{stats.visibleNodes} {locale === 'zh' ? '可见节点' : 'visible nodes'}</Badge>
                            <Badge variant="secondary">{stats.visibleEdges} {locale === 'zh' ? '可见边' : 'visible edges'}</Badge>
                        </div>
                    </div>
                </header>

                <div className="flex items-center gap-2 border-b bg-muted/30 px-4 py-2">
                    <div className="relative flex-1 max-w-xs">
                        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <input
                            type="text"
                            placeholder={t('graph.searchPlaceholder')}
                            className="h-8 w-full rounded-md border bg-background pl-8 pr-3 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleSearch() }}
                        />
                        {searchResults.length > 0 && (
                            <div className="absolute left-0 top-full z-20 mt-1 max-h-48 w-full overflow-auto rounded-md border bg-card shadow-lg">
                                {searchResults.map((node) => (
                                    <button
                                        key={node.id}
                                        type="button"
                                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-foreground hover:bg-muted transition-colors"
                                        onClick={() => {
                                            graphStateRef.current.visibleNodes.clear()
                                            graphStateRef.current.expandedNodes.clear()
                                            showNode(node.id, true)
                                            setSearchQuery('')
                                            setSearchResults([])
                                        }}
                                    >
                                        <span
                                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                                            style={{ backgroundColor: getNodeTypeStyle(node.type).color }}
                                        />
                                        <span className="truncate flex-1">{node.label}</span>
                                        <span className="shrink-0 text-[10px] text-muted-foreground">{node.type}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <select
                        className="h-8 rounded-md border bg-background px-2 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                        value={selectedPackage}
                        onChange={(e) => setSelectedPackage(e.target.value)}
                    >
                        <option value="">{t('graph.allPackages')}</option>
                        {packageOptions.map((pkg) => (
                            <option key={pkg} value={pkg}>
                                {pkg}
                            </option>
                        ))}
                    </select>

                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span>{t('graph.expansionDepth')}</span>
                        <input
                            type="range"
                            min={1}
                            max={5}
                            value={maxDepth}
                            className="w-20"
                            onChange={(e) => setMaxDepth(Number(e.target.value))}
                        />
                        <span className="w-4 font-medium text-foreground">{maxDepth}</span>
                    </div>

                    <Button variant="outline" size="sm" onClick={handleReset}>
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        {t('graph.resetView')}
                    </Button>

                    {(profileList?.profiles?.length ?? 0) > 0 && (
                        <Button
                            variant={heatMode ? 'destructive' : 'outline'}
                            size="sm"
                            onClick={() => {
                                const next = !heatMode
                                setHeatMode(next)
                                if (next && heatMap.size === 0) loadHeatMap()
                            }}
                            className={heatMode ? 'bg-orange-500 hover:bg-orange-600 text-white' : ''}
                        >
                            <Flame className="mr-1.5 h-3.5 w-3.5" />
                            {locale === 'zh' ? '热力' : 'Heat'}
                        </Button>
                    )}
                </div>

                <div className="relative flex flex-1 overflow-hidden">
                    <aside className="w-[280px] shrink-0 overflow-y-auto border-r bg-muted/20 p-3">
                        <div className="space-y-3">
                            <div className="rounded-lg border bg-card p-3">
                                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.controls')}</h3>
                                <ul className="space-y-1">
                                    <li className="text-xs text-muted-foreground">{t('graph.instructions.singleClick')}</li>
                                    <li className="text-xs text-muted-foreground">{t('graph.instructions.rightClick')}</li>
                                    <li className="text-xs text-muted-foreground">{t('graph.instructions.doubleClick')}</li>
                                    <li className="text-xs text-muted-foreground">{t('graph.instructions.zoom')}</li>
                                    <li className="text-xs text-muted-foreground">{t('graph.instructions.drag')}</li>
                                </ul>
                            </div>

                            {/* Graph Statistics Card */}
                            {graphReady && (
                                <div className="rounded-lg border bg-card p-3">
                                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                        {locale === 'zh' ? '当前视图统计' : 'Current View Stats'}
                                    </h3>

                                    {/* Overview grid */}
                                    <div className="grid grid-cols-2 gap-1.5 mb-2">
                                        <div className="rounded-md border bg-muted/30 px-2 py-1.5">
                                            <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{locale === 'zh' ? '节点' : 'Nodes'}</span>
                                            <span className="block text-base font-bold text-foreground">{stats.visibleNodes}</span>
                                        </div>
                                        <div className="rounded-md border bg-muted/30 px-2 py-1.5">
                                            <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{locale === 'zh' ? '边' : 'Edges'}</span>
                                            <span className="block text-base font-bold text-foreground">{stats.visibleEdges}</span>
                                        </div>
                                        <div className="rounded-md border bg-muted/30 px-2 py-1.5">
                                            <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{locale === 'zh' ? '图密度' : 'Density'}</span>
                                            <span className="block text-base font-bold text-foreground">{stats.density.toFixed(3)}</span>
                                        </div>
                                        <div className="rounded-md border bg-muted/30 px-2 py-1.5">
                                            <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{locale === 'zh' ? '平均度' : 'Avg Degree'}</span>
                                            <span className="block text-base font-bold text-foreground">{stats.avgDegree.toFixed(1)}</span>
                                        </div>
                                        <div className="rounded-md border bg-muted/30 px-2 py-1.5">
                                            <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{locale === 'zh' ? '孤立节点' : 'Isolated'}</span>
                                            <span className="block text-base font-bold text-foreground">{stats.isolatedNodes}</span>
                                        </div>
                                        <div className="rounded-md border bg-muted/30 px-2 py-1.5">
                                            <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{locale === 'zh' ? '包数' : 'Packages'}</span>
                                            <span className="block text-base font-bold text-foreground">{stats.packageDist.length}</span>
                                        </div>
                                    </div>

                                    {/* Max degree nodes */}
                                    {(stats.maxInDegree || stats.maxOutDegree) && (
                                        <div className="mb-2 space-y-1 border-t pt-2">
                                            {stats.maxOutDegree && stats.maxOutDegree.degree > 0 && (
                                                <div className="flex items-center justify-between text-[11px]">
                                                    <span className="text-muted-foreground truncate flex-1 mr-1">{locale === 'zh' ? '最大出度' : 'Max Out-Deg'}</span>
                                                    <span className="font-medium text-foreground truncate max-w-[120px]" title={stats.maxOutDegree.label}>{stats.maxOutDegree.label}</span>
                                                    <Badge variant="secondary" className="ml-1 text-[9px] shrink-0">{stats.maxOutDegree.degree}</Badge>
                                                </div>
                                            )}
                                            {stats.maxInDegree && stats.maxInDegree.degree > 0 && (
                                                <div className="flex items-center justify-between text-[11px]">
                                                    <span className="text-muted-foreground truncate flex-1 mr-1">{locale === 'zh' ? '最大入度' : 'Max In-Deg'}</span>
                                                    <span className="font-medium text-foreground truncate max-w-[120px]" title={stats.maxInDegree.label}>{stats.maxInDegree.label}</span>
                                                    <Badge variant="secondary" className="ml-1 text-[9px] shrink-0">{stats.maxInDegree.degree}</Badge>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Node type distribution */}
                                    {stats.nodeTypeDist.length > 0 && (
                                        <div className="border-t pt-2 mb-2">
                                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">{locale === 'zh' ? '节点类型分布' : 'Node Types'}</span>
                                            <table className="w-full text-[11px]">
                                                <tbody>
                                                    {stats.nodeTypeDist.map((item) => (
                                                        <tr key={item.type} className="border-b border-dashed last:border-0">
                                                            <td className="py-0.5 pr-1">
                                                                <span className="inline-block h-2 w-2 rounded-full mr-1" style={{ backgroundColor: item.color }} />
                                                                {item.type}
                                                            </td>
                                                            <td className="py-0.5 text-right font-mono font-medium">{item.count}</td>
                                                            <td className="py-0.5 pl-1 text-right text-muted-foreground w-12">
                                                                {stats.visibleNodes > 0 ? ((item.count / stats.visibleNodes) * 100).toFixed(0) : 0}%
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}

                                    {/* Edge type distribution */}
                                    {stats.edgeTypeDist.length > 0 && (
                                        <div className="border-t pt-2 mb-2">
                                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">{locale === 'zh' ? '边类型分布' : 'Edge Types'}</span>
                                            <table className="w-full text-[11px]">
                                                <tbody>
                                                    {stats.edgeTypeDist.map((item) => (
                                                        <tr key={item.type} className="border-b border-dashed last:border-0">
                                                            <td className="py-0.5 pr-1">
                                                                <span className="inline-block h-0 w-3 border-t-2 mr-1 align-middle" style={{ borderColor: item.color }} />
                                                                {item.type}
                                                            </td>
                                                            <td className="py-0.5 text-right font-mono font-medium">{item.count}</td>
                                                            <td className="py-0.5 pl-1 text-right text-muted-foreground w-12">
                                                                {stats.visibleEdges > 0 ? ((item.count / stats.visibleEdges) * 100).toFixed(0) : 0}%
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}

                                    {/* Package distribution */}
                                    {stats.packageDist.length > 0 && (
                                        <div className="border-t pt-2 mb-2">
                                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">{locale === 'zh' ? '包分布' : 'Packages'}</span>
                                            <table className="w-full text-[11px]">
                                                <tbody>
                                                    {stats.packageDist.slice(0, 10).map((item) => (
                                                        <tr key={item.name} className="border-b border-dashed last:border-0">
                                                            <td className="py-0.5 pr-1 truncate max-w-[140px]" title={item.name}>{item.name}</td>
                                                            <td className="py-0.5 text-right font-mono font-medium">{item.count}</td>
                                                            <td className="py-0.5 pl-1 text-right text-muted-foreground w-12">
                                                                {stats.visibleNodes > 0 ? ((item.count / stats.visibleNodes) * 100).toFixed(0) : 0}%
                                                            </td>
                                                        </tr>
                                                    ))}
                                                    {stats.packageDist.length > 10 && (
                                                        <tr><td colSpan={3} className="py-0.5 text-center text-muted-foreground">...{locale === 'zh' ? `还有 ${stats.packageDist.length - 10} 个` : `${stats.packageDist.length - 10} more`}</td></tr>
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}

                                    {/* Node table (collapsible) */}
                                    <div className="border-t pt-2 mb-2">
                                        <button
                                            type="button"
                                            className="flex w-full items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
                                            onClick={() => setNodeTableExpanded(!nodeTableExpanded)}
                                        >
                                            <span>{locale === 'zh' ? `节点列表 (${stats.visibleNodes})` : `Node List (${stats.visibleNodes})`}</span>
                                            {nodeTableExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                        </button>
                                        {nodeTableExpanded && (
                                            <div className="mt-1 max-h-[200px] overflow-auto">
                                                <table className="w-full text-[10px]">
                                                    <thead className="sticky top-0 bg-card">
                                                        <tr className="border-b text-left text-muted-foreground">
                                                            <th className="py-0.5 pr-1 font-medium">{locale === 'zh' ? '名称' : 'Name'}</th>
                                                            <th className="py-0.5 pr-1 font-medium">{locale === 'zh' ? '类型' : 'Type'}</th>
                                                            <th className="py-0.5 font-medium text-right">{locale === 'zh' ? '度' : 'Deg'}</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {Array.from(graphStateRef.current.visibleNodes).map((id) => {
                                                            const node = graphStateRef.current.nodeMap.get(id)
                                                            if (!node) return null
                                                            const outD = (graphStateRef.current.edgesBySource.get(id) || []).filter(e => graphStateRef.current.visibleNodes.has(e.target)).length
                                                            const inD = (graphStateRef.current.edgesByTarget.get(id) || []).filter(e => graphStateRef.current.visibleNodes.has(e.source)).length
                                                            return (
                                                                <tr key={id} className="border-b border-dashed last:border-0 cursor-pointer hover:bg-muted/50" onClick={() => {
                                                                    highlightNode(id)
                                                                    showNodeDetail(id)
                                                                    if (graphRef.current) graphRef.current.focusElement(id, { animation: true })
                                                                }}>
                                                                    <td className="py-0.5 pr-1 truncate max-w-[100px]" title={node.displayLabel}>{node.displayLabel}</td>
                                                                    <td className="py-0.5 pr-1">
                                                                        <span className="inline-block h-1.5 w-1.5 rounded-full mr-0.5" style={{ backgroundColor: getNodeTypeStyle(node.type).color }} />
                                                                        <span className="text-muted-foreground">{node.type}</span>
                                                                    </td>
                                                                    <td className="py-0.5 text-right font-mono">{inD + outD}</td>
                                                                </tr>
                                                            )
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>

                                    {/* Edge table (collapsible) */}
                                    <div className="border-t pt-2">
                                        <button
                                            type="button"
                                            className="flex w-full items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
                                            onClick={() => setEdgeTableExpanded(!edgeTableExpanded)}
                                        >
                                            <span>{locale === 'zh' ? `边列表 (${stats.visibleEdges})` : `Edge List (${stats.visibleEdges})`}</span>
                                            {edgeTableExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                        </button>
                                        {edgeTableExpanded && (
                                            <div className="mt-1 max-h-[200px] overflow-auto">
                                                <table className="w-full text-[10px]">
                                                    <thead className="sticky top-0 bg-card">
                                                        <tr className="border-b text-left text-muted-foreground">
                                                            <th className="py-0.5 pr-1 font-medium">{locale === 'zh' ? '源' : 'Source'}</th>
                                                            <th className="py-0.5 pr-1 font-medium">{locale === 'zh' ? '类型' : 'Type'}</th>
                                                            <th className="py-0.5 font-medium">{locale === 'zh' ? '目标' : 'Target'}</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {graphStateRef.current.allEdges
                                                            .filter(e => graphStateRef.current.visibleNodes.has(e.source) && graphStateRef.current.visibleNodes.has(e.target))
                                                            .slice(0, 200)
                                                            .map((edge, i) => {
                                                                const srcNode = graphStateRef.current.nodeMap.get(edge.source)
                                                                const tgtNode = graphStateRef.current.nodeMap.get(edge.target)
                                                                return (
                                                                    <tr key={`${edge.source}-${edge.target}-${edge.label}-${i}`} className="border-b border-dashed last:border-0">
                                                                        <td className="py-0.5 pr-1 truncate max-w-[80px]" title={srcNode?.displayLabel}>{srcNode?.displayLabel || edge.source}</td>
                                                                        <td className="py-0.5 pr-1">
                                                                            <span className="inline-block h-0 w-2 border-t mr-0.5 align-middle" style={{ borderColor: getEdgeTypeStyle(edge.label).color }} />
                                                                            <span className="text-muted-foreground">{edge.label}</span>
                                                                        </td>
                                                                        <td className="py-0.5 truncate max-w-[80px]" title={tgtNode?.displayLabel}>{tgtNode?.displayLabel || edge.target}</td>
                                                                    </tr>
                                                                )
                                                            })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            <div className="rounded-lg border bg-card p-3">
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.title')}</h3>
                                    <Link href={`/codesets/${projectId}/graph/catalog`} className="text-[11px] text-primary hover:underline">{locale === 'zh' ? '查看完整目录' : 'Full Catalog'}</Link>
                                </div>
                                {insightsData ? (
                                    <div className="space-y-3">
                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="rounded-md border bg-muted/30 p-2">
                                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.summary.packages')}</span>
                                                <span className="block mt-1 text-lg font-bold text-foreground">{insightsData.summary.packages}</span>
                                            </div>
                                            <div className="rounded-md border bg-muted/30 p-2">
                                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.summary.functions')}</span>
                                                <span className="block mt-1 text-lg font-bold text-foreground">{insightsData.summary.functions}</span>
                                            </div>
                                            <div className="rounded-md border bg-muted/30 p-2">
                                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.summary.methods')}</span>
                                                <span className="block mt-1 text-lg font-bold text-foreground">{insightsData.summary.methods}</span>
                                            </div>
                                            <div className="rounded-md border bg-muted/30 p-2">
                                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.summary.calls')}</span>
                                                <span className="block mt-1 text-lg font-bold text-foreground">{insightsData.summary.calls}</span>
                                            </div>
                                            <div className="rounded-md border bg-muted/30 p-2">
                                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{locale === 'zh' ? '读取' : 'Reads'}</span>
                                                <span className="block mt-1 text-lg font-bold text-sky-500">{insightsData.summary.reads ?? 0}</span>
                                            </div>
                                            <div className="rounded-md border bg-muted/30 p-2">
                                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{locale === 'zh' ? '写入' : 'Writes'}</span>
                                                <span className="block mt-1 text-lg font-bold text-orange-500">{insightsData.summary.writes ?? 0}</span>
                                            </div>
                                        </div>

                                        <div className="border-t pt-2">
                                            <div className="flex items-center justify-between mb-1.5">
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.hotLibraries')}</span>
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.score')}</span>
                                            </div>
                                            {insightsData.hot_libraries.map((item) => (
                                                <button
                                                    key={`library-${item.name}`}
                                                    type="button"
                                                    className="mb-1.5 flex w-full items-start justify-between gap-2 rounded-md border bg-background p-2 text-left transition-colors hover:bg-muted"
                                                    onClick={() => openInsight({ kind: 'library', key: item.name })}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <span className="block text-xs font-medium text-foreground break-words">{item.name}</span>
                                                        <span className="block mt-0.5 text-[11px] text-muted-foreground">
                                                            {t('graph.insights.callsCompact', { count: item.incoming_calls + item.outgoing_calls })} · {t('graph.insights.refsCompact', { count: item.references })}
                                                        </span>
                                                    </div>
                                                    <Badge variant="secondary" className="shrink-0 text-[10px]">{item.score}</Badge>
                                                </button>
                                            ))}
                                        </div>

                                        <div className="border-t pt-2">
                                            <div className="flex items-center justify-between mb-1.5">
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.hotPackages')}</span>
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.score')}</span>
                                            </div>
                                            {insightsData.hot_packages.map((item) => (
                                                <button
                                                    key={`package-${item.name}`}
                                                    type="button"
                                                    className="mb-1.5 flex w-full items-start justify-between gap-2 rounded-md border bg-background p-2 text-left transition-colors hover:bg-muted"
                                                    onClick={() => {
                                                        setSelectedPackage(item.qualified_name || item.name)
                                                        openInsight({ kind: 'package', key: item.qualified_name || item.name })
                                                    }}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <span className="block text-xs font-medium text-foreground break-words">{item.qualified_name || item.name}</span>
                                                        <span className="block mt-0.5 text-[11px] text-muted-foreground">
                                                            {t('graph.insights.entitiesCompact', { count: item.entity_count })} · {t('graph.insights.callsCompact', { count: item.incoming_calls + item.outgoing_calls })}
                                                        </span>
                                                    </div>
                                                    <Badge variant="secondary" className="shrink-0 text-[10px]">{item.score}</Badge>
                                                </button>
                                            ))}
                                        </div>

                                        <div className="border-t pt-2">
                                            <div className="flex items-center justify-between mb-1.5">
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.hotFiles')}</span>
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.score')}</span>
                                            </div>
                                            {insightsData.hot_files.map((item) => (
                                                <button
                                                    key={`file-${item.name}`}
                                                    type="button"
                                                    className="mb-1.5 flex w-full items-start justify-between gap-2 rounded-md border bg-background p-2 text-left transition-colors hover:bg-muted"
                                                    onClick={() => openInsight({ kind: 'file', key: item.file || item.name })}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <span className="block text-xs font-medium text-foreground break-words">{item.file || item.name}</span>
                                                        <span className="block mt-0.5 text-[11px] text-muted-foreground">
                                                            {t('graph.insights.entitiesCompact', { count: item.entity_count })} · {t('graph.insights.callsCompact', { count: item.incoming_calls + item.outgoing_calls })}
                                                        </span>
                                                    </div>
                                                    <Badge variant="secondary" className="shrink-0 text-[10px]">{item.score}</Badge>
                                                </button>
                                            ))}
                                        </div>

                                        <div className="border-t pt-2">
                                            <div className="flex items-center justify-between mb-1.5">
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.hotFunctions')}</span>
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.score')}</span>
                                            </div>
                                            {insightsData.hot_functions.map((item) => (
                                                <button
                                                    key={`function-${item.id || item.qualified_name || item.name}`}
                                                    type="button"
                                                    className="mb-1.5 flex w-full items-start justify-between gap-2 rounded-md border bg-background p-2 text-left transition-colors hover:bg-muted"
                                                    onClick={() => {
                                                        openInsight({ kind: 'function', id: item.id })
                                                        if (item.id) {
                                                            graphStateRef.current.visibleNodes.clear()
                                                            graphStateRef.current.expandedNodes.clear()
                                                            showNode(item.id, true)
                                                        }
                                                    }}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <span className="block text-xs font-medium text-foreground break-words">{item.qualified_name || item.name}</span>
                                                        <span className="block mt-0.5 text-[11px] text-muted-foreground">
                                                            {t('graph.insights.incomingCallsCompact', { count: item.incoming_calls })} · {t('graph.insights.outgoingCallsCompact', { count: item.outgoing_calls })}
                                                        </span>
                                                    </div>
                                                    <Badge variant="secondary" className="shrink-0 text-[10px]">{item.score}</Badge>
                                                </button>
                                            ))}
                                        </div>

                                        <div className="border-t pt-2">
                                            <div className="flex items-center justify-between mb-1.5">
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.entryFunctions')}</span>
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.score')}</span>
                                            </div>
                                            {insightsData.entry_functions.map((item) => (
                                                <button
                                                    key={`entry-${item.id || item.qualified_name || item.name}`}
                                                    type="button"
                                                    className="mb-1.5 flex w-full items-start justify-between gap-2 rounded-md border bg-background p-2 text-left transition-colors hover:bg-muted"
                                                    onClick={() => {
                                                        openInsight({ kind: 'function', id: item.id })
                                                        if (item.id) {
                                                            graphStateRef.current.visibleNodes.clear()
                                                            graphStateRef.current.expandedNodes.clear()
                                                            showNode(item.id, true)
                                                        }
                                                    }}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <span className="block text-xs font-medium text-foreground break-words">{item.qualified_name || item.name}</span>
                                                        <span className="block mt-0.5 text-[11px] text-muted-foreground">
                                                            {t('graph.insights.incomingCallsCompact', { count: item.incoming_calls })} · {t('graph.insights.outgoingCallsCompact', { count: item.outgoing_calls })}
                                                        </span>
                                                    </div>
                                                    <Badge variant="secondary" className="shrink-0 text-[10px]">{item.score}</Badge>
                                                </button>
                                            ))}
                                        </div>

                                        <div className="border-t pt-2">
                                            <div className="flex items-center justify-between mb-1.5">
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.crossPackageCalls')}</span>
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.score')}</span>
                                            </div>
                                            {insightsData.cross_package_calls.map((item) => (
                                                <button
                                                    key={`cross-${item.source}-${item.target}`}
                                                    type="button"
                                                    className="mb-1.5 flex w-full items-start justify-between gap-2 rounded-md border bg-background p-2 text-left transition-colors hover:bg-muted"
                                                    onClick={() => openInsight({ kind: 'cross_package', key: item.source, target: item.target })}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <span className="block text-xs font-medium text-foreground break-words">
                                                            {item.source} {'->'} {item.target}
                                                        </span>
                                                        <span className="block mt-0.5 text-[11px] text-muted-foreground">
                                                            {t('graph.insights.callsCompact', { count: item.calls })}
                                                        </span>
                                                    </div>
                                                    <Badge variant="secondary" className="shrink-0 text-[10px]">{item.score}</Badge>
                                                </button>
                                            ))}
                                        </div>

                                        <div className="border-t pt-2">
                                            <div className="flex items-center justify-between mb-1.5">
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.cyclicPackages')}</span>
                                                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.score')}</span>
                                            </div>
                                            {insightsData.cyclic_packages.map((item) => (
                                                <button
                                                    key={`cycle-${item.left}-${item.right}`}
                                                    type="button"
                                                    className="mb-1.5 flex w-full items-start justify-between gap-2 rounded-md border bg-background p-2 text-left transition-colors hover:bg-muted"
                                                    onClick={() => openInsight({ kind: 'cycle', key: item.left, target: item.right })}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <span className="block text-xs font-medium text-foreground break-words">
                                                            {item.left} {'<->'} {item.right}
                                                        </span>
                                                        <span className="block mt-0.5 text-[11px] text-muted-foreground">
                                                            {t('graph.insights.cycleCompact', { left: item.calls_left, right: item.calls_right })}
                                                        </span>
                                                    </div>
                                                    <Badge variant="secondary" className="shrink-0 text-[10px]">{item.score}</Badge>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-xs text-muted-foreground">{t('graph.insights.loading')}</p>
                                )}
                            </div>
                        </div>
                    </aside>

                    <main className="graph-container relative flex-1 overflow-hidden bg-background">
                        <div ref={containerRef} className="h-full w-full" />

                        {/* Edge detail floating card — overlays graph, no sidebar resize */}
                        {edgeDetail && (
                            <div className="absolute right-3 top-3 z-30 w-64 rounded-lg border bg-background/95 p-3 shadow-lg backdrop-blur-sm">
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="text-xs font-semibold text-foreground">
                                        {locale === 'zh' ? '边属性' : 'Edge Properties'}
                                    </h3>
                                    <button
                                        type="button"
                                        className="flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                        onClick={() => { setEdgeDetail(null); clearEdgeHighlight() }}
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2 text-xs">
                                        <span className="w-12 shrink-0 text-muted-foreground">{locale === 'zh' ? '类型' : 'Type'}</span>
                                        <span
                                            className="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-medium"
                                            style={{ backgroundColor: getEdgeTypeStyle(edgeDetail.edge.label).color + '20', color: getEdgeTypeStyle(edgeDetail.edge.label).color }}
                                        >
                                            {edgeDetail.edge.label || '—'}
                                        </span>
                                    </div>
                                    <div className="flex items-start gap-2 text-xs">
                                        <span className="w-12 shrink-0 text-muted-foreground pt-0.5">{locale === 'zh' ? '来源' : 'Source'}</span>
                                        {edgeDetail.sourceNode ? (
                                            <button
                                                type="button"
                                                className="flex items-center gap-1.5 min-w-0 text-left text-foreground hover:text-primary transition-colors"
                                                onClick={() => { if (edgeDetail.sourceNode) { setEdgeDetail(null); highlightNode(edgeDetail.sourceNode.id); showNodeDetail(edgeDetail.sourceNode.id) } }}
                                            >
                                                <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: getNodeTypeStyle(edgeDetail.sourceNode.type || '').color }} />
                                                <span className="truncate">{edgeDetail.sourceNode.displayLabel || edgeDetail.sourceNode.label}</span>
                                            </button>
                                        ) : (
                                            <span className="text-muted-foreground font-mono text-[10px] truncate">{edgeDetail.edge.source}</span>
                                        )}
                                    </div>
                                    <div className="flex items-start gap-2 text-xs">
                                        <span className="w-12 shrink-0 text-muted-foreground pt-0.5">{locale === 'zh' ? '目标' : 'Target'}</span>
                                        {edgeDetail.targetNode ? (
                                            <button
                                                type="button"
                                                className="flex items-center gap-1.5 min-w-0 text-left text-foreground hover:text-primary transition-colors"
                                                onClick={() => { if (edgeDetail.targetNode) { setEdgeDetail(null); highlightNode(edgeDetail.targetNode.id); showNodeDetail(edgeDetail.targetNode.id) } }}
                                            >
                                                <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: getNodeTypeStyle(edgeDetail.targetNode.type || '').color }} />
                                                <span className="truncate">{edgeDetail.targetNode.displayLabel || edgeDetail.targetNode.label}</span>
                                            </button>
                                        ) : (
                                            <span className="text-muted-foreground font-mono text-[10px] truncate">{edgeDetail.edge.target}</span>
                                        )}
                                    </div>
                                    <div className="border-t pt-2 text-[10px] text-muted-foreground font-mono">
                                        {shortenLabel(edgeDetail.sourceNode?.displayLabel || edgeDetail.edge.source)} → {shortenLabel(edgeDetail.targetNode?.displayLabel || edgeDetail.edge.target)}
                                    </div>
                                </div>
                            </div>
                        )}

                        {graphReady && (
                            <div className="absolute bottom-3 left-3 flex flex-col gap-1.5 rounded-lg border bg-card/90 px-3 py-2 shadow-sm backdrop-blur-sm">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                    {Object.entries(NODE_TYPE_STYLES).map(([key, style]) => (
                                        <div key={key} className="flex items-center gap-1.5">
                                            <span
                                                className={`inline-block h-2.5 w-2.5 shrink-0 ${style.shape === 'rect' ? 'rounded-sm' : style.shape === 'diamond' ? 'rotate-45 rounded-[1px]' : 'rounded-full'}`}
                                                style={{ backgroundColor: style.color }}
                                            />
                                            <span className="text-[10px] text-muted-foreground">{style.label}</span>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex items-center gap-x-4 border-t pt-1.5">
                                    {Object.entries(EDGE_TYPE_STYLES).map(([key, style]) => (
                                        <div key={key} className="flex items-center gap-1.5">
                                            <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: style.color, borderStyle: style.dash ? 'dashed' : 'solid' }} />
                                            <span className="text-[10px] text-muted-foreground">{style.label}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                        {!graphReady && (
                            <div className="absolute inset-0 flex items-center justify-center">
                                <div className="text-center">
                                    <div className="text-4xl text-muted-foreground/40">&#9676;</div>
                                    <h2 className="mt-2 text-lg font-semibold text-foreground">{emptyTitle}</h2>
                                    <p className="mt-1 text-sm text-muted-foreground">{emptyHint}</p>
                                    {!isLoading && !error && graphData?.nodes.length === 0 && (
                                        <p className="mt-2 text-xs text-muted-foreground">{t('graph.empty.generateHint')}</p>
                                    )}
                                </div>
                            </div>
                        )}
                        {/* Context Menu */}
                        {contextMenu && (() => {
                            const state = graphStateRef.current
                            const node = state.nodeMap.get(contextMenu.nodeId)
                            const isExpanded = state.expandedNodes.has(contextMenu.nodeId)
                            const isFuncOrMethod = node?.type === 'Function' || node?.type === 'Method'
                            return (
                                <div
                                    className="absolute z-30 min-w-[180px] rounded-lg border bg-card shadow-lg py-1"
                                    style={{ left: contextMenu.x, top: contextMenu.y }}
                                    onClick={() => setContextMenu(null)}
                                >
                                    <button
                                        type="button"
                                        className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                        onClick={() => {
                                            expandNode(contextMenu.nodeId, maxDepthRef.current)
                                            renderVisibleGraph()
                                        }}
                                    >
                                        <Expand className="h-3.5 w-3.5 text-muted-foreground" />
                                        {locale === 'zh' ? '展开邻居' : 'Expand Neighbors'}
                                    </button>
                                    {isExpanded && (
                                        <button
                                            type="button"
                                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                            onClick={() => collapseNode(contextMenu.nodeId)}
                                        >
                                            <Shrink className="h-3.5 w-3.5 text-muted-foreground" />
                                            {locale === 'zh' ? '折叠' : 'Collapse'}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                        onClick={() => {
                                            graphStateRef.current.visibleNodes.clear()
                                            graphStateRef.current.expandedNodes.clear()
                                            showNode(contextMenu.nodeId, true)
                                        }}
                                    >
                                        <Crosshair className="h-3.5 w-3.5 text-muted-foreground" />
                                        {locale === 'zh' ? '聚焦' : 'Focus'}
                                    </button>
                                    {isFuncOrMethod && typeof node?.raw?.id === 'string' && (
                                        <button
                                            type="button"
                                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                            onClick={() => handleViewCFG(node.raw!.id as string)}
                                        >
                                            <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                                            {locale === 'zh' ? '查看 CFG' : 'View CFG'}
                                        </button>
                                    )}
                                    <div className="my-1 border-t" />
                                    <button
                                        type="button"
                                        className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-destructive hover:bg-muted transition-colors"
                                        onClick={() => {
                                            graphStateRef.current.visibleNodes.delete(contextMenu.nodeId)
                                            graphStateRef.current.expandedNodes.delete(contextMenu.nodeId)
                                            renderVisibleGraph()
                                            hideNodeDetail()
                                        }}
                                    >
                                        <EyeOff className="h-3.5 w-3.5" />
                                        {locale === 'zh' ? '隐藏节点' : 'Hide Node'}
                                    </button>
                                </div>
                            )
                        })()}
                    </main>

                    {(detail || activeInsight) && (
                        <aside className="w-[320px] shrink-0 overflow-y-auto border-l bg-card p-4">
                            <div className="relative">
                                <button
                                    type="button"
                                    className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground hover:border-destructive"
                                    onClick={hideNodeDetail}
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                                {activeInsight ? (
                                    <div>
                                        <h3 className="pr-8 text-sm font-semibold text-foreground break-all">{drilldownData?.title || t('graph.insights.drilldownLoading')}</h3>
                                        {drilldownData?.subtitle && (
                                            <p className="mt-1 text-xs text-muted-foreground">{drilldownData.subtitle}</p>
                                        )}
                                        {drilldownLoading && (
                                            <p className="mt-2 text-xs text-muted-foreground">{t('graph.insights.drilldownLoading')}</p>
                                        )}
                                        {drilldownData && (
                                            <div className="mt-3 space-y-3">
                                                <div>
                                                    <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.outgoingView')}</h4>
                                                    {drilldownData.outgoing.map((item) => (
                                                        <button
                                                            key={`out-${item.id || item.qualified_name || item.name}`}
                                                            type="button"
                                                            className="mb-1 flex w-full items-center gap-2 rounded-md border bg-background p-2 text-left text-xs transition-colors hover:bg-muted"
                                                            onClick={() => {
                                                                if (item.id) {
                                                                    showNode(item.id, true)
                                                                    showNodeDetail(item.id)
                                                                }
                                                            }}
                                                        >
                                                            <span className="text-primary font-medium shrink-0">-&gt;</span>
                                                            <span className="flex-1 min-w-0 truncate text-foreground">{item.qualified_name || item.name}</span>
                                                            <Badge variant="secondary" className="shrink-0 text-[10px]">{item.calls}</Badge>
                                                        </button>
                                                    ))}
                                                </div>

                                                <div>
                                                    <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.incomingView')}</h4>
                                                    {drilldownData.incoming.map((item) => (
                                                        <button
                                                            key={`in-${item.id || item.qualified_name || item.name}`}
                                                            type="button"
                                                            className="mb-1 flex w-full items-center gap-2 rounded-md border bg-background p-2 text-left text-xs transition-colors hover:bg-muted"
                                                            onClick={() => {
                                                                if (item.id) {
                                                                    showNode(item.id, true)
                                                                    showNodeDetail(item.id)
                                                                }
                                                            }}
                                                        >
                                                            <span className="text-primary font-medium shrink-0">&lt;-</span>
                                                            <span className="flex-1 min-w-0 truncate text-foreground">{item.qualified_name || item.name}</span>
                                                            <Badge variant="secondary" className="shrink-0 text-[10px]">{item.calls}</Badge>
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ) : detail ? (
                                    <div>
                                        <h3 className="pr-8 text-sm font-semibold text-foreground break-all">{detail.node.displayLabel || t('graph.detail.defaultTitle')}</h3>
                                        {detail.node.label !== detail.node.displayLabel && (
                                            <div className="mt-2 flex gap-2 border-b py-2 text-xs">
                                                <span className="w-16 shrink-0 text-muted-foreground font-medium">{t('graph.detail.fullName')}</span>
                                                <span className="flex-1 text-foreground break-all">{detail.node.label}</span>
                                            </div>
                                        )}
                                        <div className="flex gap-2 border-b py-2 text-xs">
                                            <span className="w-16 shrink-0 text-muted-foreground font-medium">{t('graph.detail.package')}</span>
                                            <span className="flex-1 text-foreground break-all">{detail.node.package}</span>
                                        </div>
                                        <div className="flex gap-2 border-b py-2 text-xs">
                                            <span className="w-16 shrink-0 text-muted-foreground font-medium">{t('graph.detail.type')}</span>
                                            <span className="flex-1">
                                                <span
                                                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                                                    style={{ backgroundColor: getNodeTypeStyle(detail.node.type).color }}
                                                >
                                                    {detail.node.type || t('common.unknown')}
                                                </span>
                                            </span>
                                        </div>
                                        <div className="flex gap-2 border-b py-2 text-xs">
                                            <span className="w-16 shrink-0 text-muted-foreground font-medium">{t('graph.detail.calls')}</span>
                                            <span className="flex-1 text-foreground">{detail.outEdges.length}</span>
                                        </div>
                                        <div className="flex gap-2 border-b py-2 text-xs">
                                            <span className="w-16 shrink-0 text-muted-foreground font-medium">{t('graph.detail.calledBy')}</span>
                                            <span className="flex-1 text-foreground">{detail.inEdges.length}</span>
                                        </div>

                                        {/* Collapsible Actions Section */}
                                        <div className="mt-3 rounded-lg border">
                                            <button
                                                type="button"
                                                className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:bg-muted/50 transition-colors"
                                                onClick={() => setActionsExpanded(!actionsExpanded)}
                                            >
                                                <span>{locale === 'zh' ? '操作' : 'Actions'}</span>
                                                {actionsExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                            </button>
                                            {actionsExpanded && (
                                                <div className="border-t px-2 py-1.5 space-y-0.5">
                                                    <button
                                                        type="button"
                                                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                                        onClick={() => {
                                                            expandNode(detail.node.id, maxDepthRef.current)
                                                            renderVisibleGraph()
                                                        }}
                                                    >
                                                        <Expand className="h-3.5 w-3.5 text-muted-foreground" />
                                                        {locale === 'zh' ? '展开邻居' : 'Expand Neighbors'}
                                                    </button>
                                                    {graphStateRef.current.expandedNodes.has(detail.node.id) && (
                                                        <button
                                                            type="button"
                                                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                                            onClick={() => collapseNode(detail.node.id)}
                                                        >
                                                            <Shrink className="h-3.5 w-3.5 text-muted-foreground" />
                                                            {locale === 'zh' ? '折叠' : 'Collapse'}
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                                        onClick={() => {
                                                            graphStateRef.current.visibleNodes.clear()
                                                            graphStateRef.current.expandedNodes.clear()
                                                            showNode(detail.node.id, true)
                                                        }}
                                                    >
                                                        <Crosshair className="h-3.5 w-3.5 text-muted-foreground" />
                                                        {locale === 'zh' ? '聚焦' : 'Focus'}
                                                    </button>
                                                    {(detail.node.type === 'Function' || detail.node.type === 'Method') && typeof detail.node.raw?.id === 'string' && (
                                                        <button
                                                            type="button"
                                                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-foreground hover:bg-muted transition-colors"
                                                            onClick={() => handleViewCFG(detail.node.raw?.id as string)}
                                                            disabled={cfgLoading}
                                                        >
                                                            <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                                                            {cfgLoading ? (locale === 'zh' ? '加载 CFG...' : 'Loading CFG...') : (locale === 'zh' ? '查看 CFG' : 'View CFG')}
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-destructive hover:bg-muted transition-colors"
                                                        onClick={() => {
                                                            graphStateRef.current.visibleNodes.delete(detail.node.id)
                                                            graphStateRef.current.expandedNodes.delete(detail.node.id)
                                                            renderVisibleGraph()
                                                            hideNodeDetail()
                                                        }}
                                                    >
                                                        <EyeOff className="h-3.5 w-3.5" />
                                                        {locale === 'zh' ? '隐藏节点' : 'Hide Node'}
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        {heatMode && (() => {
                                            const heatEntry = heatMap.get(detail.node.label) || (detail.node.raw?.qualified_name ? heatMap.get(detail.node.raw.qualified_name as string) : undefined)
                                            if (!heatEntry) return null
                                            return (
                                                <div className="mt-2 rounded-md border border-orange-200 bg-orange-50 p-2">
                                                    <div className="flex items-center gap-1.5 mb-1">
                                                        <Flame className="h-3 w-3 text-orange-500" />
                                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-orange-600">{locale === 'zh' ? '性能热点' : 'Performance'}</span>
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-1 text-[11px]">
                                                        <span className="text-muted-foreground">Flat:</span>
                                                        <span className="font-mono font-medium">{heatEntry.flat_samples.toLocaleString()} ({heatEntry.flat_percent.toFixed(1)}%)</span>
                                                        <span className="text-muted-foreground">Cum:</span>
                                                        <span className="font-mono font-medium">{heatEntry.cum_samples.toLocaleString()} ({heatEntry.cum_percent.toFixed(1)}%)</span>
                                                    </div>
                                                </div>
                                            )
                                        })()}

                                        {detail.outEdges.length > 0 && (
                                            <div className="mt-3">
                                                <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.detail.outgoing', { count: detail.outEdges.length })}</h4>
                                                {detail.outEdges.slice(0, 10).map((edge) => (
                                                    <button
                                                        key={`${edge.source}-${edge.target}`}
                                                        type="button"
                                                        className="mb-1 flex w-full items-center gap-2 rounded-md border bg-background p-2 text-left text-xs transition-colors hover:bg-muted"
                                                        onClick={() => showNode(edge.target, true)}
                                                    >
                                                        <span className="text-primary font-medium shrink-0">-&gt;</span>
                                                        <span className="flex-1 min-w-0 truncate text-foreground">{shortenLabel(getNodeLabel(edge.target))}</span>
                                                    </button>
                                                ))}
                                            </div>
                                        )}

                                        {detail.inEdges.length > 0 && (
                                            <div className="mt-3">
                                                <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.detail.incoming', { count: detail.inEdges.length })}</h4>
                                                {detail.inEdges.slice(0, 10).map((edge) => (
                                                    <button
                                                        key={`${edge.source}-${edge.target}`}
                                                        type="button"
                                                        className="mb-1 flex w-full items-center gap-2 rounded-md border bg-background p-2 text-left text-xs transition-colors hover:bg-muted"
                                                        onClick={() => showNode(edge.source, true)}
                                                    >
                                                        <span className="text-primary font-medium shrink-0">&lt;-</span>
                                                        <span className="flex-1 min-w-0 truncate text-foreground">{shortenLabel(getNodeLabel(edge.source))}</span>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ) : null}
                            </div>
                        </aside>
                    )}
                </div>
            </div>

            {/* CFG Visualization Modal */}
            {cfgData && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                    <div className="relative flex max-h-[90vh] w-[90vw] max-w-[1100px] flex-col rounded-xl border bg-card shadow-2xl">
                        <div className="flex items-center justify-between border-b px-5 py-3">
                            <div className="flex items-center gap-3">
                                <h3 className="text-sm font-semibold text-foreground">
                                    {locale === 'zh' ? '控制流图' : 'Control Flow Graph'}
                                </h3>
                                <Badge variant="secondary" className="text-xs">{cfgData.function_name}</Badge>
                                <Badge variant="outline" className="text-[10px]">
                                    {locale === 'zh' ? `圈复杂度: ${cfgData.complexity}` : `Complexity: ${cfgData.complexity}`}
                                </Badge>
                                <Badge variant="outline" className="text-[10px]">
                                    {cfgData.blocks.length} {locale === 'zh' ? '基本块' : 'blocks'}
                                </Badge>
                            </div>
                            <button
                                type="button"
                                className="flex h-7 w-7 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:bg-destructive hover:text-destructive-foreground"
                                onClick={() => setCfgData(null)}
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-auto p-4">
                            <CFGCanvas data={cfgData} locale={locale} />
                        </div>
                        <div className="flex items-center gap-4 border-t px-5 py-2 text-[10px] text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                                <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: '#64748b' }} />
                                Next
                            </span>
                            <span className="flex items-center gap-1.5">
                                <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: '#16a34a' }} />
                                True
                            </span>
                            <span className="flex items-center gap-1.5">
                                <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: '#dc2626' }} />
                                False
                            </span>
                            <span className="flex items-center gap-1.5">
                                <span className="inline-block h-2.5 w-2.5 rounded-sm border-2 border-emerald-500 bg-emerald-500/20" />
                                Entry
                            </span>
                            <span className="flex items-center gap-1.5">
                                <span className="inline-block h-2.5 w-2.5 rounded-sm border-2 border-rose-500 bg-rose-500/20" />
                                Exit
                            </span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

/* ─── CFG Canvas Component ─── */

function CFGCanvas({ data, locale }: { data: CFGData; locale: string }) {
    const canvasRef = useRef<HTMLCanvasElement>(null)

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas || !data.blocks.length) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        // Layout constants
        const BLOCK_W = 220
        const BLOCK_H = 56
        const H_GAP = 40
        const V_GAP = 70
        const PADDING = 40

        // Build adjacency for layered layout (topological sort by BFS from entry)
        const blockMap = new Map(data.blocks.map(b => [b.id, b]))
        const children = new Map<string, { id: string; type: string }[]>()
        for (const e of data.edges) {
            const list = children.get(e.source) || []
            list.push({ id: e.target, type: e.branch_type })
            children.set(e.source, list)
        }

        // BFS layering from entry block(s)
        const entryBlocks = data.blocks.filter(b => b.is_entry)
        if (entryBlocks.length === 0 && data.blocks.length > 0) {
            entryBlocks.push(data.blocks[0])
        }

        const layers: string[][] = []
        const layerOf = new Map<string, number>()
        const visited = new Set<string>()
        let queue = entryBlocks.map(b => b.id)
        for (const id of queue) {
            layerOf.set(id, 0)
            visited.add(id)
        }

        while (queue.length > 0) {
            const nextQueue: string[] = []
            for (const id of queue) {
                const layer = layerOf.get(id)!
                while (layers.length <= layer) layers.push([])
                layers[layer].push(id)
                for (const child of (children.get(id) || [])) {
                    if (!visited.has(child.id)) {
                        visited.add(child.id)
                        layerOf.set(child.id, layer + 1)
                        nextQueue.push(child.id)
                    }
                }
            }
            queue = nextQueue
        }

        // Add any unvisited blocks to the last layer
        for (const b of data.blocks) {
            if (!visited.has(b.id)) {
                visited.add(b.id)
                const layer = layers.length
                layerOf.set(b.id, layer)
                if (!layers[layer]) layers.push([])
                layers[layer].push(b.id)
            }
        }

        // Compute positions
        const maxPerLayer = Math.max(...layers.map(l => l.length), 1)
        const totalW = maxPerLayer * (BLOCK_W + H_GAP) - H_GAP + PADDING * 2
        const totalH = layers.length * (BLOCK_H + V_GAP) - V_GAP + PADDING * 2

        const dpr = window.devicePixelRatio || 1
        canvas.width = totalW * dpr
        canvas.height = totalH * dpr
        canvas.style.width = `${totalW}px`
        canvas.style.height = `${totalH}px`
        ctx.scale(dpr, dpr)

        const pos = new Map<string, { x: number; y: number }>()
        for (let li = 0; li < layers.length; li++) {
            const layer = layers[li]
            const layerW = layer.length * (BLOCK_W + H_GAP) - H_GAP
            const offsetX = (totalW - layerW) / 2
            for (let ni = 0; ni < layer.length; ni++) {
                pos.set(layer[ni], {
                    x: offsetX + ni * (BLOCK_W + H_GAP),
                    y: PADDING + li * (BLOCK_H + V_GAP),
                })
            }
        }

        // Clear
        ctx.clearRect(0, 0, totalW, totalH)

        // Draw edges
        for (const edge of data.edges) {
            const from = pos.get(edge.source)
            const to = pos.get(edge.target)
            if (!from || !to) continue

            const fromCx = from.x + BLOCK_W / 2
            const fromBy = from.y + BLOCK_H
            const toCx = to.x + BLOCK_W / 2
            const toTy = to.y

            let color = '#64748b'
            if (edge.branch_type === 'true') color = '#16a34a'
            else if (edge.branch_type === 'false') color = '#dc2626'

            ctx.strokeStyle = color
            ctx.lineWidth = 2
            ctx.beginPath()

            const isBackEdge = (layerOf.get(edge.target) ?? 0) <= (layerOf.get(edge.source) ?? 0)

            if (isBackEdge) {
                // Draw back edge as a curved line on the side
                const side = fromCx <= totalW / 2 ? -1 : 1
                const offsetAmt = 30
                ctx.moveTo(fromCx + side * (BLOCK_W / 2), from.y + BLOCK_H / 2)
                ctx.bezierCurveTo(
                    fromCx + side * (BLOCK_W / 2 + offsetAmt), from.y + BLOCK_H / 2,
                    toCx + side * (BLOCK_W / 2 + offsetAmt), to.y + BLOCK_H / 2,
                    toCx + side * (BLOCK_W / 2), to.y + BLOCK_H / 2,
                )
            } else {
                ctx.moveTo(fromCx, fromBy)
                ctx.bezierCurveTo(fromCx, fromBy + V_GAP * 0.4, toCx, toTy - V_GAP * 0.4, toCx, toTy)
            }
            ctx.stroke()

            // Arrowhead
            const arrowSize = 6
            if (isBackEdge) {
                const side = fromCx <= totalW / 2 ? -1 : 1
                const ax = toCx + side * (BLOCK_W / 2)
                const ay = to.y + BLOCK_H / 2
                ctx.fillStyle = color
                ctx.beginPath()
                ctx.moveTo(ax - side * arrowSize, ay - arrowSize)
                ctx.lineTo(ax, ay)
                ctx.lineTo(ax - side * arrowSize, ay + arrowSize)
                ctx.fill()
            } else {
                ctx.fillStyle = color
                ctx.beginPath()
                ctx.moveTo(toCx - arrowSize, toTy - arrowSize)
                ctx.lineTo(toCx, toTy)
                ctx.lineTo(toCx + arrowSize, toTy - arrowSize)
                ctx.fill()
            }

            // Edge label
            if (edge.branch_type && edge.branch_type !== 'next') {
                const midX = (fromCx + toCx) / 2
                const midY = (fromBy + toTy) / 2
                ctx.font = '10px sans-serif'
                ctx.fillStyle = color
                ctx.textAlign = 'center'
                ctx.fillText(edge.branch_type, midX + 12, midY)
            }
        }

        // Draw blocks
        for (const block of data.blocks) {
            const p = pos.get(block.id)
            if (!p) continue

            let borderColor = '#334155'
            let bgColor = '#f8fafc'
            if (block.is_entry) { borderColor = '#059669'; bgColor = '#ecfdf5' }
            if (block.is_exit) { borderColor = '#e11d48'; bgColor = '#fff1f2' }

            // Shadow
            ctx.fillStyle = 'rgba(0,0,0,0.06)'
            ctx.beginPath()
            ctx.roundRect(p.x + 2, p.y + 2, BLOCK_W, BLOCK_H, 6)
            ctx.fill()

            // Block background
            ctx.fillStyle = bgColor
            ctx.beginPath()
            ctx.roundRect(p.x, p.y, BLOCK_W, BLOCK_H, 6)
            ctx.fill()
            ctx.strokeStyle = borderColor
            ctx.lineWidth = 1.5
            ctx.stroke()

            // Block index badge
            const indexLabel = `B${block.index}`
            ctx.font = 'bold 10px sans-serif'
            ctx.fillStyle = '#ffffff'
            const badgeW = ctx.measureText(indexLabel).width + 10
            ctx.beginPath()
            ctx.roundRect(p.x + 6, p.y + 5, badgeW, 16, 3)
            ctx.fillStyle = borderColor
            ctx.fill()
            ctx.fillStyle = '#ffffff'
            ctx.textAlign = 'left'
            ctx.textBaseline = 'middle'
            ctx.fillText(indexLabel, p.x + 11, p.y + 13)

            // Entry/Exit label
            if (block.is_entry || block.is_exit) {
                const tag = block.is_entry ? 'ENTRY' : 'EXIT'
                ctx.font = 'bold 9px sans-serif'
                const tagW = ctx.measureText(tag).width + 8
                ctx.beginPath()
                ctx.roundRect(p.x + BLOCK_W - tagW - 6, p.y + 5, tagW, 14, 3)
                ctx.fillStyle = borderColor
                ctx.fill()
                ctx.fillStyle = '#ffffff'
                ctx.textAlign = 'center'
                ctx.fillText(tag, p.x + BLOCK_W - tagW / 2 - 6, p.y + 12)
            }

            // Block comment (truncated)
            if (block.comment) {
                ctx.font = '11px monospace'
                ctx.fillStyle = '#475569'
                ctx.textAlign = 'left'
                ctx.textBaseline = 'middle'
                const maxTextW = BLOCK_W - 16
                let text = block.comment
                while (ctx.measureText(text).width > maxTextW && text.length > 1) {
                    text = text.slice(0, -1)
                }
                if (text !== block.comment) text += '…'
                ctx.fillText(text, p.x + 8, p.y + BLOCK_H / 2 + 10)
            }
        }
    }, [data])

    if (!data.blocks.length) {
        return (
            <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
                {locale === 'zh' ? '该函数没有控制流图数据' : 'No CFG data available for this function'}
            </div>
        )
    }

    return <canvas ref={canvasRef} className="mx-auto block" />
}
