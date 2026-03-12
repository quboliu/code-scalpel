'use client'

import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronRight, RotateCcw, Search, X } from 'lucide-react'
import { api } from '@/lib/api'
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
}

const DEFAULT_NODE_STYLE = { shape: 'circle', color: '#94a3b8', label: 'Entity' }

type EdgeStyle = { color: string; label: string; dash?: number[] }

const EDGE_TYPE_STYLES: Record<string, EdgeStyle> = {
    CALLS:    { color: '#94a3b8', label: 'Calls' },
    CONTAINS: { color: '#7c3aed', label: 'Contains', dash: [6, 3] },
    DEFINES:  { color: '#0891b2', label: 'Defines', dash: [4, 4] },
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
    const graphStateRef = useRef<GraphState>(createGraphState())
    const selectedPackageRef = useRef('')
    const maxDepthRef = useRef(2)

    const [searchQuery, setSearchQuery] = useState('')
    const [searchResults, setSearchResults] = useState<KGNode[]>([])
    const [dataVersion, setDataVersion] = useState(0)
    const [packageOptions, setPackageOptions] = useState<string[]>([])
    const [selectedPackage, setSelectedPackage] = useState('')
    const [maxDepth, setMaxDepth] = useState(2)
    const [stats, setStats] = useState({ totalNodes: 0, totalEdges: 0, visibleNodes: 0 })
    const [detail, setDetail] = useState<{
        node: KGNode
        outEdges: KGEdge[]
        inEdges: KGEdge[]
    } | null>(null)
    const [activeInsight, setActiveInsight] = useState<DrilldownRequest | null>(null)
    const [graphReady, setGraphReady] = useState(false)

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
        setStats({
            totalNodes: state.allNodes.length,
            totalEdges: state.allEdges.length,
            visibleNodes: state.visibleNodes.size,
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

    const highlightNode = (nodeId: string) => {
        const graph = graphRef.current
        if (!graph) return
        // Clear previous selection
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
        setDetail({ node, outEdges, inEdges })
    }

    const hideNodeDetail = () => {
        setDetail(null)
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
        const state = graphStateRef.current
        if (state.expandedNodes.has(nodeId)) {
            collapseNode(nodeId)
        } else {
            expandNode(nodeId, maxDepthRef.current)
            renderVisibleGraph()
        }
        highlightNode(nodeId)
        showNodeDetail(nodeId)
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

    const handleCanvasClick = () => {
        // Clear selection highlight
        const prevId = lastFocusedNodeRef.current
        if (prevId && graphRef.current) {
            try { graphRef.current.setElementState(prevId, []) } catch (_) { /* ignore */ }
        }
        lastFocusedNodeRef.current = null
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
                    },
                },
            })

            graph.on('node:click', handleNodeClick)
            graph.on('node:dblclick', handleNodeDblClick)
            graph.on('canvas:click', handleCanvasClick)

            graphRef.current = graph

            if (pendingDataRef.current) {
                applyGraphData(pendingDataRef.current)
                pendingDataRef.current = null
            }

            const handleResize = () => {
                if (!containerRef.current || !graphRef.current) return
                graphRef.current.setSize([
                    containerRef.current.clientWidth,
                    containerRef.current.clientHeight,
                ])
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
                <Link href={`/projects/${projectId}`} className="hover:text-foreground transition-colors">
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
                            <Badge variant="secondary">{stats.visibleNodes} {t('graph.visibleNodes')}</Badge>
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
                </div>

                <div className="relative flex flex-1 overflow-hidden">
                    <aside className="w-[280px] shrink-0 overflow-y-auto border-r bg-muted/20 p-3">
                        <div className="space-y-3">
                            <div className="rounded-lg border bg-card p-3">
                                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.controls')}</h3>
                                <ul className="space-y-1">
                                    <li className="text-xs text-muted-foreground">{t('graph.instructions.singleClick')}</li>
                                    <li className="text-xs text-muted-foreground">{t('graph.instructions.doubleClick')}</li>
                                    <li className="text-xs text-muted-foreground">{t('graph.instructions.zoom')}</li>
                                    <li className="text-xs text-muted-foreground">{t('graph.instructions.drag')}</li>
                                </ul>
                            </div>

                            <div className="rounded-lg border bg-card p-3">
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t('graph.insights.title')}</h3>
                                    <Link href={`/projects/${projectId}/graph/catalog`} className="text-[11px] text-primary hover:underline">{locale === 'zh' ? '查看完整目录' : 'Full Catalog'}</Link>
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
        </div>
    )
}
