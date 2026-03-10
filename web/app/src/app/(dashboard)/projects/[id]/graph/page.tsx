'use client'

import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import styles from './graph.module.css'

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
    packageColorMap: Record<string, string>
}

const PACKAGE_COLORS = [
    '#4f46e5', '#0891b2', '#059669', '#d97706', '#dc2626',
    '#7c3aed', '#db2777', '#2563eb', '#16a34a', '#ea580c',
    '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444',
]

const createGraphState = (): GraphState => ({
    allNodes: [],
    allEdges: [],
    visibleNodes: new Set(),
    expandedNodes: new Set(),
    nodeMap: new Map(),
    edgesBySource: new Map(),
    edgesByTarget: new Map(),
    packages: new Set(),
    packageColorMap: {},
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
    if (nodeType === 'Function' || nodeType === 'Method') {
        return name
    }
    if (nodeType === 'Struct' || nodeType === 'Interface') {
        return name
    }
    if (typeof props?.qualified_name === 'string') {
        const qualified = props.qualified_name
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
    const { t } = useI18n()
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
        const nodes = [] as any[]
        const edges = [] as any[]

        state.visibleNodes.forEach((nodeId) => {
            const node = state.nodeMap.get(nodeId)
            if (!node) return
            const isExpanded = state.expandedNodes.has(nodeId)
            const color = state.packageColorMap[node.package] || PACKAGE_COLORS[0]
            nodes.push({
                id: nodeId,
                data: {
                    label: node.displayLabel,
                    package: node.package,
                    type: node.type,
                },
                style: {
                    fill: color,
                    stroke: isExpanded ? '#10b981' : '#fff',
                    lineWidth: isExpanded ? 3 : 2,
                    labelText: shortenLabel(node.displayLabel),
                },
            })
        })

        state.allEdges.forEach((edge) => {
            if (state.visibleNodes.has(edge.source) && state.visibleNodes.has(edge.target)) {
                edges.push({
                    id: `${edge.source}-${edge.target}`,
                    source: edge.source,
                    target: edge.target,
                    data: { label: edge.label },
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

    const isReachableWithout = (nodeId: string, excludeId: string) => {
        const state = graphStateRef.current
        let reachable = false
        state.expandedNodes.forEach((expandedId) => {
            if (reachable || expandedId === excludeId) return
            const outEdges = state.edgesBySource.get(expandedId) || []
            if (outEdges.some((edge) => edge.target === nodeId)) {
                reachable = true
            }
        })
        return reachable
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

        lastFocusedNodeRef.current = nodeId
        state.visibleNodes.add(nodeId)
        if (expand) {
            expandNode(nodeId, maxDepthRef.current)
        }

        renderVisibleGraph()

        setTimeout(() => {
            if (graphRef.current) {
                graphRef.current.focusElement(nodeId, { animation: true })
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
        state.packageColorMap = {}

        let colorIndex = 0
        payload.nodes.forEach((node) => {
            state.nodeMap.set(node.id, node)
            if (!state.packages.has(node.package)) {
                state.packages.add(node.package)
                state.packageColorMap[node.package] = PACKAGE_COLORS[colorIndex % PACKAGE_COLORS.length]
                colorIndex += 1
            }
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
        lastFocusedNodeRef.current = nodeId
        if (state.expandedNodes.has(nodeId)) {
            collapseNode(nodeId)
        } else {
            expandNode(nodeId, maxDepthRef.current)
            renderVisibleGraph()
        }
        showNodeDetail(nodeId)
    }

    const handleNodeDblClick = (e: any) => {
        const nodeId = e?.target?.id || e?.item?.id
        if (!nodeId) return
        const state = graphStateRef.current
        lastFocusedNodeRef.current = nodeId
        state.visibleNodes.clear()
        state.expandedNodes.clear()
        showNode(nodeId, true)
    }

    const handleCanvasClick = () => {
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
                        size: 32,
                        fill: '#4f46e5',
                        stroke: '#fff',
                        lineWidth: 2,
                        labelText: (d: any) => shortenLabel(d.data?.label || d.id),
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
                            fill: '#4338ca',
                            stroke: '#312e81',
                            lineWidth: 3,
                        },
                        expanded: {
                            stroke: '#10b981',
                            lineWidth: 3,
                        },
                    },
                },
                edge: {
                    style: {
                        stroke: '#d1d5db',
                        lineWidth: 1,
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
        <div className={styles.page}>
            <div className={styles.backLink}>
                <Link
                    href={`/projects/${projectId}`}
                    className={styles.backLinkAnchor}
                >
                    <ArrowLeft className={styles.backIcon} />
                    {t('common.backToProject')}
                </Link>
            </div>

            <div className={styles.appContainer}>
                <header className={styles.header}>
                    <div>
                        <h1>{t('graph.title')}</h1>
                        <p className={styles.subtitle}>{project?.name || projectId}</p>
                    </div>
                    <div className={styles.headerActions}>
                        <span className={styles.fileName}>{t('graph.dataSource')}</span>
                    </div>
                </header>

                <div className={styles.mainContent}>
                    <aside className={styles.controlPanel}>
                        <section className={styles.controlSection}>
                            <h3>{t('graph.nodeSearch')}</h3>
                            <input
                                type="text"
                                placeholder={t('graph.searchPlaceholder')}
                                className={styles.searchInput}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                            <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleSearch}>
                                {t('common.search')}
                            </button>
                            {searchResults.length > 0 && (
                                <div className={styles.searchResults}>
                                    {searchResults.map((node) => (
                                        <div
                                            key={node.id}
                                            className={styles.searchResultItem}
                                            onClick={() => {
                                                graphStateRef.current.visibleNodes.clear()
                                                graphStateRef.current.expandedNodes.clear()
                                                showNode(node.id, true)
                                                setSearchQuery('')
                                                setSearchResults([])
                                            }}
                                        >
                                            {node.label}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>

                        <section className={styles.controlSection}>
                            <h3>{t('graph.packageFilter')}</h3>
                            <select
                                className={styles.selectInput}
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
                        </section>

                        <section className={styles.controlSection}>
                            <h3>{t('graph.expansionDepth')}</h3>
                            <div className={styles.rangeContainer}>
                                <input
                                    type="range"
                                    min={1}
                                    max={5}
                                    value={maxDepth}
                                    className={styles.rangeInput}
                                    onChange={(e) => setMaxDepth(Number(e.target.value))}
                                />
                                <span className={styles.rangeValue}>{maxDepth}</span>
                            </div>
                        </section>

                        <section className={styles.controlSection}>
                            <h3>{t('graph.controls')}</h3>
                            <ul className={styles.instructions}>
                                <li>{t('graph.instructions.singleClick')}</li>
                                <li>{t('graph.instructions.doubleClick')}</li>
                                <li>{t('graph.instructions.zoom')}</li>
                                <li>{t('graph.instructions.drag')}</li>
                            </ul>
                        </section>

                        <section className={styles.controlSection}>
                            <h3>{t('graph.metrics')}</h3>
                            <div className={styles.stats}>
                                <div className={styles.statItem}>
                                    <span className={styles.statLabel}>{t('graph.totalNodes')}</span>
                                    <span className={styles.statValue}>{stats.totalNodes}</span>
                                </div>
                                <div className={styles.statItem}>
                                    <span className={styles.statLabel}>{t('graph.totalEdges')}</span>
                                    <span className={styles.statValue}>{stats.totalEdges}</span>
                                </div>
                                <div className={styles.statItem}>
                                    <span className={styles.statLabel}>{t('graph.visibleNodes')}</span>
                                    <span className={styles.statValue}>{stats.visibleNodes}</span>
                                </div>
                            </div>
                        </section>

                        <section className={styles.controlSection}>
                            <h3>{t('graph.insights.title')}</h3>
                            {insightsData ? (
                                <div className={styles.insightsPanel}>
                                    <div className={styles.insightsSummaryGrid}>
                                        <div className={styles.insightStat}>
                                            <span className={styles.insightStatLabel}>{t('graph.insights.summary.packages')}</span>
                                            <span className={styles.insightStatValue}>{insightsData.summary.packages}</span>
                                        </div>
                                        <div className={styles.insightStat}>
                                            <span className={styles.insightStatLabel}>{t('graph.insights.summary.functions')}</span>
                                            <span className={styles.insightStatValue}>{insightsData.summary.functions}</span>
                                        </div>
                                        <div className={styles.insightStat}>
                                            <span className={styles.insightStatLabel}>{t('graph.insights.summary.methods')}</span>
                                            <span className={styles.insightStatValue}>{insightsData.summary.methods}</span>
                                        </div>
                                        <div className={styles.insightStat}>
                                            <span className={styles.insightStatLabel}>{t('graph.insights.summary.calls')}</span>
                                            <span className={styles.insightStatValue}>{insightsData.summary.calls}</span>
                                        </div>
                                    </div>

                                    <div className={styles.insightGroup}>
                                        <div className={styles.insightGroupHeader}>
                                            <span>{t('graph.insights.hotLibraries')}</span>
                                            <span>{t('graph.insights.score')}</span>
                                        </div>
                                        {insightsData.hot_libraries.map((item) => (
                                            <button
                                                key={`library-${item.name}`}
                                                type="button"
                                                className={styles.insightButton}
                                                onClick={() => openInsight({ kind: 'library', key: item.name })}
                                            >
                                                <div className={styles.insightMain}>
                                                    <span className={styles.insightName}>{item.name}</span>
                                                    <span className={styles.insightMeta}>
                                                        {t('graph.insights.callsCompact', { count: item.incoming_calls + item.outgoing_calls })} · {t('graph.insights.refsCompact', { count: item.references })}
                                                    </span>
                                                </div>
                                                <span className={styles.insightScore}>{item.score}</span>
                                            </button>
                                        ))}
                                    </div>

                                    <div className={styles.insightGroup}>
                                        <div className={styles.insightGroupHeader}>
                                            <span>{t('graph.insights.hotPackages')}</span>
                                            <span>{t('graph.insights.score')}</span>
                                        </div>
                                        {insightsData.hot_packages.map((item) => (
                                            <button
                                                key={`package-${item.name}`}
                                                type="button"
                                                className={styles.insightButton}
                                                onClick={() => {
                                                    setSelectedPackage(item.qualified_name || item.name)
                                                    openInsight({ kind: 'package', key: item.qualified_name || item.name })
                                                }}
                                            >
                                                <div className={styles.insightMain}>
                                                    <span className={styles.insightName}>{item.qualified_name || item.name}</span>
                                                    <span className={styles.insightMeta}>
                                                        {t('graph.insights.entitiesCompact', { count: item.entity_count })} · {t('graph.insights.callsCompact', { count: item.incoming_calls + item.outgoing_calls })}
                                                    </span>
                                                </div>
                                                <span className={styles.insightScore}>{item.score}</span>
                                            </button>
                                        ))}
                                    </div>

                                    <div className={styles.insightGroup}>
                                        <div className={styles.insightGroupHeader}>
                                            <span>{t('graph.insights.hotFiles')}</span>
                                            <span>{t('graph.insights.score')}</span>
                                        </div>
                                        {insightsData.hot_files.map((item) => (
                                            <button
                                                key={`file-${item.name}`}
                                                type="button"
                                                className={styles.insightButton}
                                                onClick={() => openInsight({ kind: 'file', key: item.file || item.name })}
                                            >
                                                <div className={styles.insightMain}>
                                                    <span className={styles.insightName}>{item.file || item.name}</span>
                                                    <span className={styles.insightMeta}>
                                                        {t('graph.insights.entitiesCompact', { count: item.entity_count })} · {t('graph.insights.callsCompact', { count: item.incoming_calls + item.outgoing_calls })}
                                                    </span>
                                                </div>
                                                <span className={styles.insightScore}>{item.score}</span>
                                            </button>
                                        ))}
                                    </div>

                                    <div className={styles.insightGroup}>
                                        <div className={styles.insightGroupHeader}>
                                            <span>{t('graph.insights.hotFunctions')}</span>
                                            <span>{t('graph.insights.score')}</span>
                                        </div>
                                        {insightsData.hot_functions.map((item) => (
                                            <button
                                                key={`function-${item.id || item.qualified_name || item.name}`}
                                                type="button"
                                                className={styles.insightButton}
                                                onClick={() => {
                                                    openInsight({ kind: 'function', id: item.id })
                                                    if (item.id) {
                                                        graphStateRef.current.visibleNodes.clear()
                                                        graphStateRef.current.expandedNodes.clear()
                                                        showNode(item.id, true)
                                                    }
                                                }}
                                            >
                                                <div className={styles.insightMain}>
                                                    <span className={styles.insightName}>{item.qualified_name || item.name}</span>
                                                    <span className={styles.insightMeta}>
                                                        {t('graph.insights.incomingCallsCompact', { count: item.incoming_calls })} · {t('graph.insights.outgoingCallsCompact', { count: item.outgoing_calls })}
                                                    </span>
                                                </div>
                                                <span className={styles.insightScore}>{item.score}</span>
                                            </button>
                                        ))}
                                    </div>

                                    <div className={styles.insightGroup}>
                                        <div className={styles.insightGroupHeader}>
                                            <span>{t('graph.insights.entryFunctions')}</span>
                                            <span>{t('graph.insights.score')}</span>
                                        </div>
                                        {insightsData.entry_functions.map((item) => (
                                            <button
                                                key={`entry-${item.id || item.qualified_name || item.name}`}
                                                type="button"
                                                className={styles.insightButton}
                                                onClick={() => {
                                                    openInsight({ kind: 'function', id: item.id })
                                                    if (item.id) {
                                                        graphStateRef.current.visibleNodes.clear()
                                                        graphStateRef.current.expandedNodes.clear()
                                                        showNode(item.id, true)
                                                    }
                                                }}
                                            >
                                                <div className={styles.insightMain}>
                                                    <span className={styles.insightName}>{item.qualified_name || item.name}</span>
                                                    <span className={styles.insightMeta}>
                                                        {t('graph.insights.incomingCallsCompact', { count: item.incoming_calls })} · {t('graph.insights.outgoingCallsCompact', { count: item.outgoing_calls })}
                                                    </span>
                                                </div>
                                                <span className={styles.insightScore}>{item.score}</span>
                                            </button>
                                        ))}
                                    </div>

                                    <div className={styles.insightGroup}>
                                        <div className={styles.insightGroupHeader}>
                                            <span>{t('graph.insights.crossPackageCalls')}</span>
                                            <span>{t('graph.insights.score')}</span>
                                        </div>
                                        {insightsData.cross_package_calls.map((item) => (
                                            <button
                                                key={`cross-${item.source}-${item.target}`}
                                                type="button"
                                                className={styles.insightButton}
                                                onClick={() => openInsight({ kind: 'cross_package', key: item.source, target: item.target })}
                                            >
                                                <div className={styles.insightMain}>
                                                    <span className={styles.insightName}>
                                                        {item.source} {'->'} {item.target}
                                                    </span>
                                                    <span className={styles.insightMeta}>
                                                        {t('graph.insights.callsCompact', { count: item.calls })}
                                                    </span>
                                                </div>
                                                <span className={styles.insightScore}>{item.score}</span>
                                            </button>
                                        ))}
                                    </div>

                                    <div className={styles.insightGroup}>
                                        <div className={styles.insightGroupHeader}>
                                            <span>{t('graph.insights.cyclicPackages')}</span>
                                            <span>{t('graph.insights.score')}</span>
                                        </div>
                                        {insightsData.cyclic_packages.map((item) => (
                                            <button
                                                key={`cycle-${item.left}-${item.right}`}
                                                type="button"
                                                className={styles.insightButton}
                                                onClick={() => openInsight({ kind: 'cycle', key: item.left, target: item.right })}
                                            >
                                                <div className={styles.insightMain}>
                                                    <span className={styles.insightName}>
                                                        {item.left} {'<->'} {item.right}
                                                    </span>
                                                    <span className={styles.insightMeta}>
                                                        {t('graph.insights.cycleCompact', { left: item.calls_left, right: item.calls_right })}
                                                    </span>
                                                </div>
                                                <span className={styles.insightScore}>{item.score}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <div className={styles.insightsLoading}>{t('graph.insights.loading')}</div>
                            )}
                        </section>

                        <button className={`${styles.btn} ${styles.btnSecondary}`} onClick={handleReset}>
                            {t('graph.resetView')}
                        </button>
                    </aside>

                    <main className={styles.graphContainer}>
                        <div ref={containerRef} className={styles.graphCanvas} />
                        {!graphReady && (
                            <div className={styles.emptyState}>
                                <div className={styles.emptyIcon}>◌</div>
                                <h2>{emptyTitle}</h2>
                                <p>{emptyHint}</p>
                                {!isLoading && !error && graphData?.nodes.length === 0 && (
                                    <p className={styles.hint}>{t('graph.empty.generateHint')}</p>
                                )}
                            </div>
                        )}
                    </main>

                    <aside className={`${styles.nodeDetail} ${detail || activeInsight ? '' : styles.hidden}`}>
                        <button className={styles.closeBtn} onClick={hideNodeDetail}>
                            ✕
                        </button>
                        {activeInsight ? (
                            <div>
                                <h3>{drilldownData?.title || t('graph.insights.drilldownLoading')}</h3>
                                {drilldownData?.subtitle && (
                                    <p className={styles.drilldownSubtitle}>{drilldownData.subtitle}</p>
                                )}
                                {drilldownLoading && (
                                    <p className={styles.drilldownHint}>{t('graph.insights.drilldownLoading')}</p>
                                )}
                                {drilldownData && (
                                    <div>
                                        <div className={styles.connectionsList}>
                                            <h4>{t('graph.insights.outgoingView')}</h4>
                                            {drilldownData.outgoing.map((item) => (
                                                <div
                                                    key={`out-${item.id || item.qualified_name || item.name}`}
                                                    className={styles.connectionItem}
                                                    onClick={() => {
                                                        if (item.id) {
                                                            showNode(item.id, true)
                                                            showNodeDetail(item.id)
                                                        }
                                                    }}
                                                >
                                                    <span className={styles.connectionArrow}>→</span>
                                                    <span className={styles.connectionText}>{item.qualified_name || item.name}</span>
                                                    <span className={styles.connectionCount}>{item.calls}</span>
                                                </div>
                                            ))}
                                        </div>

                                        <div className={styles.connectionsList}>
                                            <h4>{t('graph.insights.incomingView')}</h4>
                                            {drilldownData.incoming.map((item) => (
                                                <div
                                                    key={`in-${item.id || item.qualified_name || item.name}`}
                                                    className={styles.connectionItem}
                                                    onClick={() => {
                                                        if (item.id) {
                                                            showNode(item.id, true)
                                                            showNodeDetail(item.id)
                                                        }
                                                    }}
                                                >
                                                    <span className={styles.connectionArrow}>←</span>
                                                    <span className={styles.connectionText}>{item.qualified_name || item.name}</span>
                                                    <span className={styles.connectionCount}>{item.calls}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : detail ? (
                            <div>
                                <h3>{detail.node.displayLabel || t('graph.detail.defaultTitle')}</h3>
                                {detail.node.label !== detail.node.displayLabel && (
                                    <div className={styles.detailRow}>
                                        <span className={styles.detailLabel}>{t('graph.detail.fullName')}</span>
                                        <span className={styles.detailValue}>{detail.node.label}</span>
                                    </div>
                                )}
                                <div className={styles.detailRow}>
                                    <span className={styles.detailLabel}>{t('graph.detail.package')}</span>
                                    <span className={styles.detailValue}>{detail.node.package}</span>
                                </div>
                                <div className={styles.detailRow}>
                                    <span className={styles.detailLabel}>{t('graph.detail.type')}</span>
                                    <span className={styles.detailValue}>{detail.node.type || t('common.unknown')}</span>
                                </div>
                                <div className={styles.detailRow}>
                                    <span className={styles.detailLabel}>{t('graph.detail.calls')}</span>
                                    <span className={styles.detailValue}>{detail.outEdges.length}</span>
                                </div>
                                <div className={styles.detailRow}>
                                    <span className={styles.detailLabel}>{t('graph.detail.calledBy')}</span>
                                    <span className={styles.detailValue}>{detail.inEdges.length}</span>
                                </div>

                                {detail.outEdges.length > 0 && (
                                    <div className={styles.connectionsList}>
                                        <h4>{t('graph.detail.outgoing', { count: detail.outEdges.length })}</h4>
                                        {detail.outEdges.slice(0, 10).map((edge) => (
                                            <div
                                                key={`${edge.source}-${edge.target}`}
                                                className={styles.connectionItem}
                                                onClick={() => showNode(edge.target, true)}
                                            >
                                                <span className={styles.connectionArrow}>→</span>
                                                {shortenLabel(getNodeLabel(edge.target))}
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {detail.inEdges.length > 0 && (
                                    <div className={styles.connectionsList}>
                                        <h4>{t('graph.detail.incoming', { count: detail.inEdges.length })}</h4>
                                        {detail.inEdges.slice(0, 10).map((edge) => (
                                            <div
                                                key={`${edge.source}-${edge.target}`}
                                                className={styles.connectionItem}
                                                onClick={() => showNode(edge.source, true)}
                                            >
                                                <span className={styles.connectionArrow}>←</span>
                                                {shortenLabel(getNodeLabel(edge.source))}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ) : null}
                    </aside>
                </div>
            </div>
        </div>
    )
}
