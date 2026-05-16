'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { Maximize2, Minimize2, Keyboard } from 'lucide-react'
import { api, type CFGData, type ProfileHotspotEntry } from '@/lib/api'
import { resolveGraphColorMode } from '@/lib/featureFlags'
import { useI18n } from '@/lib/i18n'
import { Badge } from '@/components/ui/badge'
import {
    type KGNode, type KGEdge, type DrilldownRequest, type NodeDetail, type EdgeDetailData,
    type BreadcrumbItem, type ViewLevel,
    derivePackage, deriveDisplayLabel,
} from './_lib/types'
import { GraphModuleNav } from '@/components/graph-module-nav'
import { useImmersive } from '@/components/layout/immersive-mode'
import { KGGraphRenderer, useGraphState } from '@/components/kg-graph'
import type { GraphRendererHandle, LayoutType, ViewportInfo } from '@/components/kg-graph'
import { GraphToolbar } from './_components/GraphToolbar'
import { ZoomLevelSwitcher } from './_components/ZoomLevelSwitcher'
import { type ZoomLevel, DEFAULT_ZOOM_LEVEL } from './_lib/zoomLevels'
import { lodLevelForZoom, zoomForLodLevel, cullToViewport } from './_lib/lodPolicy'
import { NavigationPanel, navTargetFromNode, type NavTarget } from './_components/NavigationPanel'
import { BookmarkPanel } from './_components/BookmarkPanel'
import { TimelineSlider } from './_components/TimelineSlider'
import type { AnalysisCallPath } from '@/lib/api'
import { Star, Clock } from 'lucide-react'
import { GraphStatsSidebar } from './_components/GraphStatsSidebar'
import { NodeDetailPanel } from './_components/NodeDetailPanel'
import { EdgeDetailCard } from './_components/EdgeDetailCard'
import { GraphContextMenu, type AnalysisAction } from './_components/GraphContextMenu'
import { AnalysisResultPanel } from './_components/AnalysisResultPanel'
import { GraphLegend } from './_components/GraphLegend'
import { ZoomControl } from './_components/ZoomControl'
import { CFGModal } from './_components/CFGModal'
import {
    callersToGraph, calleesToGraph, impactToGraph,
    implementationsToGraph, interfacesOfToGraph, fieldAccessToGraph,
    type AnalysisGraphResult,
} from './_lib/analysisToGraph'
import { GraphExplainPanel } from './_components/GraphExplainPanel'
import { InlineCatalogPanel } from './_components/InlineCatalogPanel'
import { ThemePicker, useGraphTheme } from './_components/ThemePicker'
import { Sidebar, type SidebarTab } from './_components/sidebar/Sidebar'
import { ProjectOverview } from './_components/sidebar/ProjectOverview'
import { NodeInfo } from './_components/sidebar/NodeInfo'
import { EdgeInfo } from './_components/sidebar/EdgeInfo'
import { FileTree } from './_components/sidebar/FileTree'
import { CodeViewerDrawer } from './_components/CodeViewerDrawer'
import { KeyboardShortcutsHelp } from './_components/KeyboardShortcutsHelp'
import { useKeyboardShortcuts, type KeyboardShortcut } from './_hooks/useKeyboardShortcuts'
import { V2GraphView } from './_components/v2/V2GraphView'
import { LayerTabs } from './_components/v2/LayerTabs'
import { LAYER_DEFS, groupByLayer, type LayerDef } from './_lib/v2/layerDetector'
import { deriveContainers } from './_lib/v2/containers'
import { ChevronsDownUp, ChevronsUpDown, ChevronRight } from 'lucide-react'

/** 渲染引擎：默认 'rf'（React Flow）；?engine=g6 回退旧 G6 路径以保留 city-map/Snapshot/CFG 等深度功能 */
type GraphEngine = 'rf' | 'g6'
function resolveEngine(): GraphEngine {
    if (typeof window === 'undefined') return 'rf'
    const params = new URLSearchParams(window.location.search)
    const v = params.get('engine')
    if (v === 'g6' || v === 'rf') return v
    return 'rf'
}

export default function GraphPage() {
    const { t, locale } = useI18n()
    const { immersive, toggleImmersive } = useImmersive()
    const params = useParams()
    const projectId = params.id as string
    const containerRef = useRef<HTMLDivElement>(null)
    const graphRendererRef = useRef<GraphRendererHandle>(null)
    const lastFocusedNodeRef = useRef<string | null>(null)
    const lastFocusedEdgeRef = useRef<string | null>(null)

    // 图谱主题（dark-luxury / light），仅作用于本路由。
    // 首次挂载后由 useGraphTheme 从 URL ?legacy=1 / localStorage 解析。
    const { theme, setTheme } = useGraphTheme()

    // P2 新增：右侧 360px 侧栏的 Tab 状态（Info / Files）
    const [sidebarTab, setSidebarTab] = useState<SidebarTab>('info')

    // P3 新增：底部 CodeViewer 抽屉 + 快捷键 Help Modal
    const [codeViewerPath, setCodeViewerPath] = useState<string | null>(null)
    const [codeViewerExpanded, setCodeViewerExpanded] = useState(false)
    const [keyboardHelpOpen, setKeyboardHelpOpen] = useState(false)

    // v2 React Flow 引擎切换（默认 rf；?engine=g6 回 G6 看 city-map/Snapshot/CFG）
    const [engine, setEngine] = useState<GraphEngine>('rf')
    useEffect(() => { setEngine(resolveEngine()) }, [])

    // v2 LOD 状态：当前激活的 Layer / 展开的 Container（Day 2-3）
    const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
    const [expandedContainers, setExpandedContainers] = useState<Set<string>>(new Set())
    const [v2Layers, setV2Layers] = useState<Array<{ layer: LayerDef; nodeCount: number }>>([])
    const handleContainerToggle = useCallback((id: string) => {
        setExpandedContainers((prev) => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id); else next.add(id)
            return next
        })
    }, [])
    // 切换 Layer 时清空已展开的 container（不同 Layer 的 container id 不冲突，但清空避免视觉迷惑）
    const handleLayerSelect = useCallback((id: string | null) => {
        setActiveLayerId(id)
        setExpandedContainers(new Set())
    }, [])

    const gs = useGraphState()
    // Destructure stable function refs from gs to avoid dependency on the gs object itself.
    // All these are useCallback-wrapped and reference stateRef internally, so they are stable.
    const {
        stateRef, loadData, expandNode, collapseNode, showNode, showHierarchicalView,
        handleOverflowClick, clearVisible, hideNode, isExpanded, isOverflowNode,
        getNode, getNodeLabel, getOutEdges, getInEdges, setPackageFilter, searchNodes, undo, redo,
    } = gs

    const [searchQuery, setSearchQuery] = useState('')
    const [searchResults, setSearchResults] = useState<KGNode[]>([])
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
    const [analysisResult, setAnalysisResult] = useState<AnalysisGraphResult | null>(null)
    const [analysisLoading, setAnalysisLoading] = useState(false)
    const [analysisError, setAnalysisError] = useState<string | null>(null)
    const [explainOpen, setExplainOpen] = useState(false)
    const [catalogOpen, setCatalogOpen] = useState(false)
    const [catalogSelectedNode, setCatalogSelectedNode] = useState<string | null>(null)
    const [currentLayout, setCurrentLayout] = useState<LayoutType>('dagre-TB')
    const [minimapEnabled, setMinimapEnabled] = useState(false)
    const [selectedNodes, setSelectedNodes] = useState<string[]>([])

    // "代码城市地图" 模式：由 feature flag + URL 参数决定。挂载后解析一次（SSR 时返回 legacy）。
    // 用户在 URL 加 ?legacy=1 可强制回到旧体验；?city_map=1 可在 flag 未启用时小流量试用。
    const [colorMode, setColorMode] = useState<'legacy' | 'city'>('legacy')
    useEffect(() => {
        setColorMode(resolveGraphColorMode())
    }, [])

    // 三档缩放档位（city/district/building）。
    // - legacy 模式：用户用 ZoomLevelSwitcher 直接切换，触发 showHierarchicalView 重排（旧行为）
    // - city-map 模式：由实际 zoom 经 lodLevelForZoom 派生；切换器变成"飞到对应 zoom"
    const [zoomLevel, setZoomLevel] = useState<ZoomLevel>(DEFAULT_ZOOM_LEVEL)

    // M1 重做：视口信息（连续缩放 + LOD）。仅 city-map 模式由 GraphRenderer 回填。
    const [viewportInfo, setViewportInfo] = useState<ViewportInfo | null>(null)
    // 两种模式都接收 viewport 变化：city-map 用来驱动 LOD，两种模式都用来同步缩放控件条。
    const handleViewportChange = useCallback((info: ViewportInfo) => {
        setViewportInfo(info)
        if (colorMode === 'city') setZoomLevel(lodLevelForZoom(info.zoom))
    }, [colorMode])
    // 当前 zoom（缩放控件条显示用）；首屏 viewportInfo 未就绪时给 1
    const currentZoom = viewportInfo?.zoom ?? 1

    // M3 导航：起点 / 终点 / 路径结果。后端走 graph.analysis.callPath（已存在）
    const [navOrigin, setNavOrigin] = useState<NavTarget>(null)
    const [navDestination, setNavDestination] = useState<NavTarget>(null)
    const [navPath, setNavPath] = useState<AnalysisCallPath | null>(null)
    const [navLoading, setNavLoading] = useState(false)
    const [navError, setNavError] = useState<string | null>(null)
    const [navMaxDepth, setNavMaxDepth] = useState<number>(8)
    // 设置任一端即视为面板"打开"；Close 按钮会清空全部
    const navPanelOpen = !!navOrigin || !!navDestination || !!navPath || navLoading
    // 路径节点 id 集合 → 透传 GraphRenderer.highlightNodes 复用现有 'selected' 视觉
    const [pathHighlight, setPathHighlight] = useState<Set<string>>(new Set())

    // M4 收藏书签
    const [bookmarkPanelOpen, setBookmarkPanelOpen] = useState(false)
    const queryClient = useQueryClient()
    const { data: bookmarksData, isLoading: bookmarksLoading, error: bookmarksError } = useQuery({
        queryKey: ['graph-bookmarks', projectId],
        queryFn: () => api.graph.bookmarks.list(projectId),
    })
    // 已收藏 qname 集合：右键菜单 isBookmarked 判断 + qname → bookmark.id 反查
    const bookmarkedQnames = useMemo(() => {
        const m = new Map<string, string>()
        bookmarksData?.items?.forEach(b => m.set(b.node_qname, b.id))
        return m
    }, [bookmarksData])
    // KGNode → qualified_name：优先 raw.qualified_name，缺省退化为 label
    const nodeQName = useCallback((nodeId: string): string | null => {
        const n = getNode(nodeId)
        if (!n) return null
        const raw = n.raw as { qualified_name?: string } | undefined
        return raw?.qualified_name || n.label || null
    }, [getNode])

    // M7-A 时间维度 / Snapshot Diff
    const [timelinePanelOpen, setTimelinePanelOpen] = useState(false)
    const [snapFromIdx, setSnapFromIdx] = useState(0)
    const [snapToIdx, setSnapToIdx] = useState(0)
    const { data: snapshotsData } = useQuery({
        queryKey: ['graph-snapshots', projectId],
        queryFn: () => api.graph.analysis.snapshots(projectId),
        enabled: timelinePanelOpen,
    })
    // 列表按 version DESC；时间轴按 ASC，所以也要排序后取 from/to
    const sortedSnaps = useMemo(() => {
        if (!snapshotsData) return []
        return [...snapshotsData].sort((a, b) => a.version - b.version)
    }, [snapshotsData])
    // 默认 from=oldest, to=newest
    useEffect(() => {
        if (sortedSnaps.length > 0) {
            setSnapFromIdx(0)
            setSnapToIdx(sortedSnaps.length - 1)
        }
    }, [sortedSnaps.length])
    const fromSnapId = sortedSnaps[snapFromIdx]?.id
    const toSnapId = sortedSnaps[snapToIdx]?.id
    const { data: snapDiff, isLoading: snapDiffLoading, error: snapDiffError } = useQuery({
        queryKey: ['graph-snapshot-diff', projectId, fromSnapId, toSnapId],
        queryFn: () => api.graph.analysis.snapshotDiff(projectId, fromSnapId!, toSnapId!),
        enabled: timelinePanelOpen && !!fromSnapId && !!toSnapId && fromSnapId !== toSnapId,
    })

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

    // ─── Search ───
    useEffect(() => {
        if (!searchQuery || searchQuery.length < 2) { setSearchResults([]); return }
        setSearchResults(searchNodes(searchQuery))
    }, [searchQuery, gs.version, searchNodes])

    // ─── Graph event handlers ───
    const clearEdgeHighlight = () => {
        if (lastFocusedEdgeRef.current) {
            graphRendererRef.current?.setElementState(lastFocusedEdgeRef.current, [])
            lastFocusedEdgeRef.current = null
        }
    }

    const highlightNode = useCallback((nodeId: string) => {
        clearEdgeHighlight()
        const prev = lastFocusedNodeRef.current
        if (prev && prev !== nodeId) graphRendererRef.current?.setElementState(prev, [])
        graphRendererRef.current?.setElementState(nodeId, ['selected'])
        lastFocusedNodeRef.current = nodeId
    }, [])

    const showNodeDetail = useCallback((nodeId: string) => {
        const node = getNode(nodeId)
        if (!node) return
        setActiveInsight(null); setEdgeDetail(null)
        setDetail({ node, outEdges: getOutEdges(nodeId), inEdges: getInEdges(nodeId) })
    }, [getNode, getOutEdges, getInEdges])

    const showAndFocusNode = useCallback((nodeId: string, expand = true) => {
        showNode(nodeId, expand)
        setTimeout(() => {
            graphRendererRef.current?.focusElement(nodeId, { animation: true })
            highlightNode(nodeId)
        }, 100)
    }, [showNode, highlightNode])

    const handleNodeClick = useCallback((nodeId: string) => {
        setContextMenu(null)
        if (isOverflowNode(nodeId)) { handleOverflowClick(nodeId); return }
        highlightNode(nodeId)
        showNodeDetail(nodeId)
        setCatalogSelectedNode(nodeId)
    }, [isOverflowNode, handleOverflowClick, highlightNode, showNodeDetail])

    const handleNodeDblClick = useCallback((nodeId: string) => {
        clearVisible()
        showAndFocusNode(nodeId, true)
        showNodeDetail(nodeId)
    }, [clearVisible, showAndFocusNode, showNodeDetail])

    const handleNodeContextMenu = useCallback((e: { clientX: number; clientY: number; nodeId: string }) => {
        highlightNode(e.nodeId)
        showNodeDetail(e.nodeId)
        const rect = containerRef.current?.getBoundingClientRect()
        setContextMenu({
            x: rect ? e.clientX - rect.left : e.clientX,
            y: rect ? e.clientY - rect.top : e.clientY,
            nodeId: e.nodeId,
        })
    }, [highlightNode, showNodeDetail])

    const handleEdgeClick = useCallback((edgeId: string, source: string, target: string, label: string) => {
        if (lastFocusedNodeRef.current) {
            graphRendererRef.current?.setElementState(lastFocusedNodeRef.current, [])
            lastFocusedNodeRef.current = null
        }
        clearEdgeHighlight()
        setContextMenu(null)
        graphRendererRef.current?.setElementState(edgeId, ['selected'])
        lastFocusedEdgeRef.current = edgeId

        if (source && target) {
            const sn = getNode(source) || null
            const tn = getNode(target) || null
            setEdgeDetail({ edge: { source, target, label }, sourceNode: sn, targetNode: tn })
        }
    }, [getNode])

    const handleCanvasClick = useCallback(() => {
        if (lastFocusedNodeRef.current) graphRendererRef.current?.setElementState(lastFocusedNodeRef.current, [])
        lastFocusedNodeRef.current = null
        clearEdgeHighlight()
        setContextMenu(null)
        setDetail(null); setEdgeDetail(null); setActiveInsight(null)
    }, [])

    // ─── Analysis handler ───
    const handleAnalysis = useCallback(async (action: AnalysisAction) => {
        setContextMenu(null)
        setAnalysisLoading(true)
        setAnalysisError(null)
        setAnalysisResult(null)

        const node = getNode(action.nodeId)
        if (!node) { setAnalysisLoading(false); return }
        const entityId = (node.raw?.id as string) || node.id

        try {
            let result: AnalysisGraphResult
            switch (action.type) {
                case 'callers': {
                    const data = await api.graph.analysis.callers(projectId, entityId)
                    result = callersToGraph(data, node)
                    break
                }
                case 'callees': {
                    const data = await api.graph.analysis.callees(projectId, entityId)
                    result = calleesToGraph(data, node)
                    break
                }
                case 'impact': {
                    const data = await api.graph.analysis.impact(projectId, entityId)
                    result = impactToGraph(data, node)
                    break
                }
                case 'implementations': {
                    const data = await api.graph.analysis.implementations(projectId, entityId)
                    result = implementationsToGraph(data, node)
                    break
                }
                case 'interfacesOf': {
                    const data = await api.graph.analysis.interfacesOf(projectId, entityId)
                    result = interfacesOfToGraph(data, node)
                    break
                }
                case 'fieldAccess': {
                    const data = await api.graph.analysis.fieldAccess(projectId, entityId)
                    result = fieldAccessToGraph(data, node)
                    break
                }
            }
            setAnalysisResult(result)
        } catch (err) {
            setAnalysisError(err instanceof Error ? err.message : String(err))
        } finally {
            setAnalysisLoading(false)
        }
    }, [projectId, getNode])

    const handleMergeToMainGraph = useCallback((nodes: KGNode[], edges: KGEdge[]) => {
        const state = stateRef.current
        for (const n of nodes) {
            if (!state.nodeMap.has(n.id)) {
                state.allNodes.push(n)
                state.nodeMap.set(n.id, n)
                state.packages.add(n.package)
            }
            state.visibleNodes.add(n.id)
        }
        for (const e of edges) {
            const exists = state.allEdges.some(ex => ex.source === e.source && ex.target === e.target && ex.label === e.label)
            if (!exists) {
                state.allEdges.push(e)
                if (!state.edgesBySource.has(e.source)) state.edgesBySource.set(e.source, [])
                state.edgesBySource.get(e.source)?.push(e)
                if (!state.edgesByTarget.has(e.target)) state.edgesByTarget.set(e.target, [])
                state.edgesByTarget.get(e.target)?.push(e)
            }
        }
        showNode(nodes[0]?.id || '', false)
        setAnalysisResult(null)
    }, [stateRef, showNode])

    // ─── Batch operations ───
    const handleBrushSelect = useCallback((nodeIds: string[]) => {
        setSelectedNodes(nodeIds)
    }, [])

    const handleBatchHide = useCallback(() => {
        selectedNodes.forEach(id => {
            stateRef.current.visibleNodes.delete(id)
            stateRef.current.expandedNodes.delete(id)
        })
        showNode(stateRef.current.visibleNodes.values().next().value || '', false)
        setSelectedNodes([])
    }, [selectedNodes, stateRef, showNode])

    const handleBatchExpand = useCallback(() => {
        selectedNodes.forEach(id => expandNode(id, 1))
        showNode(selectedNodes[0] || '', false)
        setSelectedNodes([])
    }, [selectedNodes, expandNode, showNode])

    // ─── Layout & Export ───
    const handleLayoutChange = useCallback((layout: LayoutType) => {
        setCurrentLayout(layout)
        graphRendererRef.current?.setLayout(layout)
    }, [])

    const handleExport = useCallback(async (format: 'png' | 'svg') => {
        const mimeType = format === 'svg' ? 'image/svg+xml' : 'image/png'
        const dataUrl = await graphRendererRef.current?.exportAsDataURL(mimeType as any)
        if (!dataUrl) return
        const link = document.createElement('a')
        link.download = `graph-export.${format}`
        link.href = dataUrl
        link.click()
    }, [])

    // ─── Data loading ───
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
        loadData(nodes, edges)
        setGraphReady(true)
    }, [graphData, loadData])

    // Re-show hierarchical when package filter or zoom level changes.
    // city-map 模式下不再走 showHierarchicalView（改由 viewport culling 驱动可见集），
    // 否则会和固定坐标 + LOD 双重过滤打架。
    useEffect(() => {
        if (!graphReady) return
        if (colorMode === 'city') return
        showHierarchicalView(zoomLevel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gs.packageFilter, graphReady, zoomLevel, colorMode])

    // city-map 模式：根据视口 + LOD 裁剪出本帧要渲染的节点/边（空间恒常性 · 不重排）。
    // viewportInfo 为空时（首屏 fitView 之前）用世界包围盒 + city LOD 兜底 → 显示所有 Package。
    const cityRenderData = useMemo(() => {
        if (colorMode !== 'city' || !gs.worldLayout) return null
        const wl = gs.worldLayout
        const lod = viewportInfo ? lodLevelForZoom(viewportInfo.zoom) : 'city'
        const viewport = viewportInfo ? viewportInfo.viewport : wl.bounds
        const { visibleIds } = cullToViewport({
            allNodes: stateRef.current.allNodes,
            nodeWorld: wl.nodeWorld,
            viewport,
            lod,
        })
        const nodes = stateRef.current.allNodes.filter(n => visibleIds.has(n.id))
        const edges = stateRef.current.allEdges.filter(e => visibleIds.has(e.source) && visibleIds.has(e.target))
        return { nodes, edges }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [colorMode, gs.worldLayout, viewportInfo, gs.version])

    // ─── Handlers ───
    const hideNodeDetail = () => { setDetail(null); setEdgeDetail(null); setActiveInsight(null) }
    const handleReset = () => {
        hideNodeDetail()
        if (colorMode === 'city') {
            // city-map：reset = 飞回 city 档总览，坐标不动
            graphRendererRef.current?.zoomTo(zoomForLodLevel('city'))
        } else {
            showHierarchicalView(zoomLevel)
        }
    }
    // ZoomLevelSwitcher 切档：city-map 模式 = 飞到对应 zoom（LOD 自动跟随）；legacy = 直接切档重排
    const handleZoomLevelChange = useCallback((level: ZoomLevel) => {
        if (colorMode === 'city') {
            graphRendererRef.current?.zoomTo(zoomForLodLevel(level))
        } else {
            setZoomLevel(level)
        }
    }, [colorMode])

    // M3 导航 handlers
    const handleSetNavOrigin = useCallback((nodeId: string) => {
        const node = getNode(nodeId)
        if (!node) return
        setNavOrigin(navTargetFromNode(node))
        setNavPath(null); setNavError(null); setPathHighlight(new Set())
    }, [getNode])
    const handleSetNavDestination = useCallback((nodeId: string) => {
        const node = getNode(nodeId)
        if (!node) return
        setNavDestination(navTargetFromNode(node))
        setNavPath(null); setNavError(null); setPathHighlight(new Set())
    }, [getNode])
    const handleSwapNav = useCallback(() => {
        setNavOrigin(navDestination); setNavDestination(navOrigin)
        setNavPath(null); setNavError(null); setPathHighlight(new Set())
    }, [navOrigin, navDestination])
    const handleClearNav = useCallback(() => {
        setNavOrigin(null); setNavDestination(null); setNavPath(null); setNavError(null); setPathHighlight(new Set())
    }, [])
    // M4 bookmark handlers
    const handleAddBookmark = useCallback(async (nodeId: string) => {
        const qname = nodeQName(nodeId)
        const node = getNode(nodeId)
        if (!qname || !node) return
        try {
            await api.graph.bookmarks.create(projectId, {
                node_qname: qname,
                label: node.displayLabel || node.label,
                tags: node.type ? [node.type] : [],
            })
            queryClient.invalidateQueries({ queryKey: ['graph-bookmarks', projectId] })
        } catch (err) {
            console.error('[bookmark] create failed', err)
        }
    }, [nodeQName, getNode, projectId, queryClient])
    const handleRemoveBookmark = useCallback(async (nodeId: string) => {
        const qname = nodeQName(nodeId)
        if (!qname) return
        const bookmarkId = bookmarkedQnames.get(qname)
        if (!bookmarkId) return
        try {
            await api.graph.bookmarks.remove(projectId, bookmarkId)
            queryClient.invalidateQueries({ queryKey: ['graph-bookmarks', projectId] })
        } catch (err) {
            console.error('[bookmark] remove failed', err)
        }
    }, [nodeQName, bookmarkedQnames, projectId, queryClient])
    const handleDeleteBookmark = useCallback(async (bookmarkId: string) => {
        try {
            await api.graph.bookmarks.remove(projectId, bookmarkId)
            queryClient.invalidateQueries({ queryKey: ['graph-bookmarks', projectId] })
        } catch (err) {
            console.error('[bookmark] delete failed', err)
        }
    }, [projectId, queryClient])
    const handleJumpBookmark = useCallback((qname: string) => {
        // 反查可见节点；若不可见则尝试 showNode；都不行就提示
        const match = stateRef.current.allNodes.find(n => {
            const raw = n.raw as { qualified_name?: string } | undefined
            return raw?.qualified_name === qname || n.label === qname
        })
        if (!match) return
        if (!stateRef.current.visibleNodes.has(match.id)) {
            showNode(match.id, true)
        }
        setTimeout(() => {
            graphRendererRef.current?.focusElement(match.id, { animation: true })
            highlightNode(match.id)
            showNodeDetail(match.id)
        }, 100)
    }, [stateRef, showNode, highlightNode, showNodeDetail])

    const handleFindRoute = useCallback(async () => {
        if (!navOrigin || !navDestination) return
        setNavLoading(true); setNavError(null); setNavPath(null); setPathHighlight(new Set())
        try {
            // raw.id 是后端 entity 的稳定 id（callPath 接口要求 entity id，不是图节点 id）
            const fromRaw = getNode(navOrigin.id)?.raw?.id
            const toRaw = getNode(navDestination.id)?.raw?.id
            const fromId = typeof fromRaw === 'string' ? fromRaw : navOrigin.id
            const toId = typeof toRaw === 'string' ? toRaw : navDestination.id
            const result = await api.graph.analysis.callPath(projectId, fromId, toId, navMaxDepth)
            setNavPath(result)
            if (result.found) {
                // 结果里的 entity.id 是后端 id；但图节点 id 是图建模 id。
                // 简化处理：把起点/终点图节点 id 高亮（用户可见的两端）
                const ids = new Set<string>()
                ids.add(navOrigin.id); ids.add(navDestination.id)
                setPathHighlight(ids)
            }
        } catch (err) {
            setNavError(err instanceof Error ? err.message : 'Failed to compute path')
        } finally {
            setNavLoading(false)
        }
    }, [navOrigin, navDestination, navMaxDepth, getNode, projectId])
    const handleSearch = () => { setSearchResults(searchNodes(searchQuery)) }
    const openInsight = (req: DrilldownRequest) => { setDetail(null); setActiveInsight(req) }

    // P3：键盘快捷键。Esc 走分层关闭策略，从最临时的浮层向外清理。
    const shortcuts = useMemo<KeyboardShortcut[]>(() => [
        {
            key: '?', shiftKey: true,
            description: locale === 'zh' ? '显示 / 关闭快捷键帮助' : 'Show / hide shortcuts',
            category: 'General',
            action: () => setKeyboardHelpOpen((v) => !v),
        },
        {
            key: 'Escape',
            description: locale === 'zh' ? '分层关闭（抽屉 → 节点详情 → 浮层）' : 'Layered close (drawer → detail → overlays)',
            category: 'Navigation',
            action: () => {
                if (keyboardHelpOpen) { setKeyboardHelpOpen(false); return }
                if (codeViewerExpanded) { setCodeViewerExpanded(false); return }
                if (codeViewerPath) { setCodeViewerPath(null); return }
                if (contextMenu) { setContextMenu(null); return }
                if (catalogOpen) { setCatalogOpen(false); return }
                if (bookmarkPanelOpen) { setBookmarkPanelOpen(false); return }
                if (timelinePanelOpen) { setTimelinePanelOpen(false); return }
                if (insightsPanelOpen) { setInsightsPanelOpen(false); return }
                if (explainOpen) { setExplainOpen(false); return }
                if (analysisResult || analysisError) { setAnalysisResult(null); setAnalysisError(null); return }
                if (activeInsight) { setActiveInsight(null); return }
                if (detail || edgeDetail) { setDetail(null); setEdgeDetail(null); return }
                if (immersive) { toggleImmersive(); return }
            },
        },
        {
            key: '/',
            description: locale === 'zh' ? '聚焦搜索框' : 'Focus search input',
            category: 'Navigation',
            action: () => {
                const el = document.querySelector<HTMLInputElement>('input[placeholder*="Search" i], input[placeholder*="搜索"]')
                el?.focus()
            },
        },
        {
            key: 'i',
            description: locale === 'zh' ? '沉浸模式' : 'Immersive mode',
            category: 'View',
            action: () => toggleImmersive(),
        },
        {
            key: 'b',
            description: locale === 'zh' ? '收藏面板' : 'Bookmarks panel',
            category: 'View',
            action: () => setBookmarkPanelOpen((v) => !v),
        },
        {
            key: 't',
            description: locale === 'zh' ? '时间维度面板' : 'Timeline panel',
            category: 'View',
            action: () => setTimelinePanelOpen((v) => !v),
        },
        {
            key: 'c',
            description: locale === 'zh' ? '目录面板' : 'Catalog panel',
            category: 'View',
            action: () => setCatalogOpen((v) => !v),
        },
        {
            key: 'e',
            description: locale === 'zh' ? 'AI 解释面板' : 'AI Explain panel',
            category: 'View',
            action: () => setExplainOpen((v) => !v),
        },
        {
            key: 'n',
            description: locale === 'zh' ? '洞察面板' : 'Insights panel',
            category: 'View',
            action: () => setInsightsPanelOpen((v) => !v),
        },
        {
            key: '1',
            description: locale === 'zh' ? '侧栏 → 信息' : 'Sidebar → Info',
            category: 'Navigation',
            action: () => setSidebarTab('info'),
        },
        {
            key: '2',
            description: locale === 'zh' ? '侧栏 → 文件' : 'Sidebar → Files',
            category: 'Navigation',
            action: () => setSidebarTab('files'),
        },
    ], [locale, keyboardHelpOpen, codeViewerExpanded, codeViewerPath, contextMenu, catalogOpen, bookmarkPanelOpen, timelinePanelOpen, insightsPanelOpen, explainOpen, analysisResult, analysisError, activeInsight, detail, edgeDetail, immersive, toggleImmersive])
    useKeyboardShortcuts(shortcuts)

    // ── V2 LOD 范式辅助派生 ──
    // Breadcrumb: 始终带 "🏛️ Architecture"（点击回 Overview），进入 Layer 时追加 Layer 名
    const v2BreadcrumbItems = useMemo<BreadcrumbItem[]>(() => {
        if (engine !== 'rf') return []
        const items: BreadcrumbItem[] = [{
            label: '🏛️ Architecture',
            level: 'packages' as ViewLevel,
            onClick: () => handleLayerSelect(null),
        }]
        if (activeLayerId) {
            const layer = LAYER_DEFS.find(l => l.id === activeLayerId)
            items.push({
                label: `📦 ${layer?.name ?? activeLayerId}`,
                level: 'package-detail' as ViewLevel,
            })
        }
        return items
    }, [engine, activeLayerId, handleLayerSelect])

    // 当前 Layer 内的所有 container ids，用于"全部展开 / 全部折叠"按钮
    const v2ActiveLayerContainerIds = useMemo<string[]>(() => {
        if (engine !== 'rf' || !activeLayerId) return []
        const lg = groupByLayer(stateRef.current.allNodes)
        const inLayer = lg.layers.find(l => l.layer.id === activeLayerId)
        if (!inLayer) return []
        const layerNodeIdSet = new Set(inLayer.nodeIds)
        const layerNodes = stateRef.current.allNodes.filter(n => layerNodeIdSet.has(n.id))
        const layerEdges = stateRef.current.allEdges.filter(e => layerNodeIdSet.has(e.source) && layerNodeIdSet.has(e.target))
        const { containers } = deriveContainers(layerNodes, layerEdges)
        return containers.map(c => c.id)
    // gs.version 是 useGraphState 的脏数据 generation 信号——allNodes/allEdges 一变就 bump
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [engine, activeLayerId, gs.version, stateRef])

    const v2AllExpanded = v2ActiveLayerContainerIds.length > 0
        && v2ActiveLayerContainerIds.every(id => expandedContainers.has(id))

    const handleToggleExpandAll = useCallback(() => {
        if (v2AllExpanded) {
            setExpandedContainers(new Set())
        } else {
            setExpandedContainers(new Set(v2ActiveLayerContainerIds))
        }
    }, [v2AllExpanded, v2ActiveLayerContainerIds])

    const emptyTitle = isLoading ? t('graph.empty.loadingTitle') : error ? t('graph.empty.errorTitle') : graphData?.nodes.length === 0 ? t('graph.empty.noDataTitle') : t('graph.empty.preparingTitle')
    const emptyHint = isLoading ? t('graph.empty.loadingHint') : error ? t('graph.empty.errorHint') : graphData?.nodes.length === 0 ? t('graph.empty.noDataHint') : t('graph.empty.preparingHint')

    return (
        // min-h-0 + overflow-hidden：codeset layout 给的父容器是 flex-1 限高，
        // 必须在这里把高度约束传递下去，否则内部任何 overflow-auto 都会被撑爆。
        // GraphExplainPanel 的滚动 bug 根因就在这——这层默认 min-height:auto 被
        // 内容撑大、把父限高溢出。
        <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden" data-theme={theme}>
            <GraphModuleNav codesetId={projectId} />

            <div className="flex flex-1 flex-col overflow-hidden rounded-lg border bg-card">
                <header className="flex shrink-0 items-center justify-between border-b px-5 py-2">
                    <div>
                        <h1 className="font-serif text-xl leading-tight text-foreground">{t('graph.title')}</h1>
                        <p className="text-xs text-muted-foreground">{project?.name || projectId}</p>
                    </div>
                    <div className="flex items-center gap-3">
                        {/* City/District/Building 是 G6 city-map LOD 的产物，只在 ?engine=g6 兜底通道下显示。
                            V2 引擎下不再渲染——LOD 由 LayerTabs + Container 折叠展开统一负责。*/}
                        {engine === 'g6' && (
                            <ZoomLevelSwitcher value={zoomLevel} onChange={handleZoomLevelChange} disabled={!graphReady} locale={locale} />
                        )}
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Badge variant="outline">{gs.stats.totalNodes} {t('graph.totalNodes')}</Badge>
                            <Badge variant="outline">{gs.stats.totalEdges} {t('graph.totalEdges')}</Badge>
                            <Badge variant="secondary">{gs.stats.visibleNodes} {locale === 'zh' ? '可见节点' : 'visible nodes'}</Badge>
                            <Badge variant="secondary">{gs.stats.visibleEdges} {locale === 'zh' ? '可见边' : 'visible edges'}</Badge>
                        </div>
                        {/* Bookmarks / Timeline 入口：V2 下浮层是 G6 数据流，砍掉避免 silent failure */}
                        {engine === 'g6' && (<>
                        <button
                            type="button"
                            onClick={() => setBookmarkPanelOpen(o => !o)}
                            title={locale === 'zh' ? '收藏书签' : 'Bookmarks'}
                            className={`relative inline-flex items-center rounded border p-1.5 transition-colors ${bookmarkPanelOpen ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                            <Star className="h-3.5 w-3.5" />
                            {bookmarksData && bookmarksData.total > 0 && (
                                <span className="absolute -top-1 -right-1 inline-flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-white">
                                    {bookmarksData.total}
                                </span>
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => setTimelinePanelOpen(o => !o)}
                            title={locale === 'zh' ? '时间维度' : 'Timeline'}
                            className={`inline-flex items-center rounded border p-1.5 transition-colors ${timelinePanelOpen ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                            <Clock className="h-3.5 w-3.5" />
                        </button>
                        </>)}
                        <button
                            type="button"
                            onClick={() => setKeyboardHelpOpen(true)}
                            title={locale === 'zh' ? '键盘快捷键 (Shift + ?)' : 'Keyboard shortcuts (Shift + ?)'}
                            className="inline-flex items-center rounded border p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                        >
                            <Keyboard className="h-3.5 w-3.5" />
                        </button>
                        <ThemePicker theme={theme} onThemeChange={setTheme} locale={locale} />
                        <button type="button" onClick={toggleImmersive} title={immersive ? 'Exit fullscreen (Esc)' : 'Fullscreen'}
                            className="inline-flex items-center rounded border p-1.5 text-muted-foreground hover:text-foreground transition-colors">
                            {immersive ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                        </button>
                    </div>
                </header>

                <GraphToolbar
                    searchQuery={searchQuery} onSearchQueryChange={setSearchQuery} onSearch={handleSearch} searchResults={searchResults}
                    onSelectSearchResult={(node) => { clearVisible(); showAndFocusNode(node.id, true); setSearchQuery(''); setSearchResults([]) }}
                    packageOptions={gs.packageOptions} selectedPackage={gs.packageFilter} onPackageChange={setPackageFilter}
                    hideFilters={engine === 'rf'}
                    // V2 下 Reset 改成"回到 Overview"（清 activeLayer + 折叠所有 container）
                    onReset={engine === 'rf' ? () => { handleLayerSelect(null) } : handleReset}
                    // 以下所有按钮 V2 下 silent failure（依赖 G6 ref / G6 visibleNodes），全部传 undefined 让 GraphToolbar 不渲染
                    hasProfiles={engine === 'rf' ? false : (profileList?.profiles?.length ?? 0) > 0}
                    heatMode={heatMode}
                    onToggleHeat={() => { const next = !heatMode; setHeatMode(next); if (next && heatMap.size === 0) loadHeatMap() }}
                    insightsPanelOpen={insightsPanelOpen}
                    onToggleInsights={engine === 'rf' ? undefined : () => setInsightsPanelOpen(!insightsPanelOpen)}
                    onExplain={() => setExplainOpen(true)}
                    catalogOpen={catalogOpen}
                    onToggleCatalog={engine === 'rf' ? undefined : () => setCatalogOpen(!catalogOpen)}
                    currentLayout={currentLayout}
                    onLayoutChange={engine === 'rf' ? undefined : handleLayoutChange}
                    onExport={engine === 'rf' ? undefined : handleExport}
                    minimapEnabled={minimapEnabled}
                    onToggleMinimap={engine === 'rf' ? undefined : () => setMinimapEnabled(!minimapEnabled)}
                    onUndo={engine === 'rf' ? undefined : undo}
                    onRedo={engine === 'rf' ? undefined : redo}
                    canUndo={gs.canUndo}
                    canRedo={gs.canRedo}
                    t={t} locale={locale}
                />

                <div className="relative flex flex-1 overflow-hidden" ref={containerRef}>
                    <main className="graph-container relative flex flex-1 flex-col overflow-hidden bg-background">
                        <div className="relative flex-1 overflow-hidden">
                        {engine === 'rf' ? (
                            <div className="flex h-full w-full flex-col">
                                {/* V2 LOD 范式：Breadcrumb (Scope 路径) + 可选 "全部展开/折叠" 按钮 */}
                                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/40 bg-muted/30 px-3 py-1.5 text-xs">
                                    <nav className="flex flex-1 items-center gap-1">
                                        {v2BreadcrumbItems.map((item, i) => {
                                            const isLast = i === v2BreadcrumbItems.length - 1
                                            return (
                                                <span key={i} className="flex items-center gap-1">
                                                    {i > 0 && <ChevronRight className="h-3 w-3 text-muted-foreground/60" />}
                                                    {isLast || !item.onClick ? (
                                                        <span className="font-medium text-foreground">{item.label}</span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={item.onClick}
                                                            className="text-muted-foreground transition-colors hover:text-foreground hover:underline"
                                                        >
                                                            {item.label}
                                                        </button>
                                                    )}
                                                </span>
                                            )
                                        })}
                                    </nav>
                                    {activeLayerId && v2ActiveLayerContainerIds.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleToggleExpandAll}
                                            className="inline-flex shrink-0 items-center gap-1 rounded border border-border/60 bg-background px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                            title={v2AllExpanded ? (locale === 'zh' ? '全部折叠' : 'Collapse all') : (locale === 'zh' ? '全部展开' : 'Expand all')}
                                        >
                                            {v2AllExpanded ? <ChevronsDownUp className="h-3 w-3" /> : <ChevronsUpDown className="h-3 w-3" />}
                                            <span>
                                                {v2AllExpanded
                                                    ? (locale === 'zh' ? '全部折叠' : 'Collapse all')
                                                    : (locale === 'zh' ? '全部展开' : 'Expand all')}
                                            </span>
                                        </button>
                                    )}
                                </div>
                                <LayerTabs
                                    layers={v2Layers}
                                    activeLayerId={activeLayerId}
                                    onChange={handleLayerSelect}
                                    locale={locale}
                                />
                                <div className="relative flex-1">
                                    <V2GraphView
                                        nodes={stateRef.current.allNodes}
                                        edges={stateRef.current.allEdges}
                                        selectedNodeId={detail?.node.id ?? null}
                                        activeLayerId={activeLayerId}
                                        expandedContainers={expandedContainers}
                                        onLayerSelect={handleLayerSelect}
                                        onContainerToggle={handleContainerToggle}
                                        onNodeClick={handleNodeClick}
                                        onCanvasClick={handleCanvasClick}
                                        onLayersDerived={setV2Layers}
                                    />
                                </div>
                            </div>
                        ) : (
                            <KGGraphRenderer
                                ref={graphRendererRef}
                                nodes={cityRenderData ? cityRenderData.nodes : gs.visibleNodes}
                                edges={cityRenderData ? cityRenderData.edges : gs.visibleEdges}
                                extraG6Nodes={cityRenderData ? [] : gs.overflowG6Nodes}
                                extraG6Edges={cityRenderData ? [] : gs.overflowG6Edges}
                                layout={currentLayout}
                                minimap={minimapEnabled}
                                colorMode={colorMode}
                                fixedPositions={colorMode === 'city' ? gs.worldLayout?.nodeWorld : undefined}
                                onViewportChange={handleViewportChange}
                                highlightNodes={pathHighlight.size > 0 ? pathHighlight : undefined}
                                onNodeClick={handleNodeClick}
                                onNodeDblClick={handleNodeDblClick}
                                onEdgeClick={handleEdgeClick}
                                onNodeContextMenu={handleNodeContextMenu}
                                onCanvasClick={handleCanvasClick}
                                onBrushSelect={handleBrushSelect}
                            />
                        )}
                        {engine === 'g6' && timelinePanelOpen && (
                            <TimelineSlider
                                snapshots={snapshotsData ?? []}
                                fromIndex={snapFromIdx}
                                toIndex={snapToIdx}
                                onChangeFrom={setSnapFromIdx}
                                onChangeTo={setSnapToIdx}
                                diff={snapDiff ?? null}
                                diffLoading={snapDiffLoading}
                                diffError={snapDiffError ? String(snapDiffError) : null}
                                onClose={() => setTimelinePanelOpen(false)}
                                locale={locale}
                            />
                        )}
                        {engine === 'g6' && bookmarkPanelOpen && (
                            <BookmarkPanel
                                bookmarks={bookmarksData?.items ?? []}
                                loading={bookmarksLoading}
                                error={bookmarksError ? String(bookmarksError) : null}
                                onJump={handleJumpBookmark}
                                onDelete={handleDeleteBookmark}
                                onClose={() => setBookmarkPanelOpen(false)}
                                locale={locale}
                            />
                        )}
                        {engine === 'g6' && navPanelOpen && (
                            <NavigationPanel
                                origin={navOrigin}
                                destination={navDestination}
                                result={navPath}
                                loading={navLoading}
                                error={navError}
                                maxDepth={navMaxDepth}
                                onMaxDepthChange={setNavMaxDepth}
                                onClearOrigin={() => { setNavOrigin(null); setNavPath(null); setNavError(null); setPathHighlight(new Set()) }}
                                onClearDestination={() => { setNavDestination(null); setNavPath(null); setNavError(null); setPathHighlight(new Set()) }}
                                onSwap={handleSwapNav}
                                onClearAll={handleClearNav}
                                onFindRoute={handleFindRoute}
                                onFocusStep={(entity) => {
                                    // 后端 entity.id 可能与图节点 id 不一致；先按 raw.id 反查图节点
                                    const match = gs.visibleNodes.find(n => n.raw?.id === entity.id) || gs.visibleNodes.find(n => n.label === entity.qualified_name || n.label === entity.name)
                                    if (match) {
                                        graphRendererRef.current?.focusElement(match.id, { animation: true })
                                        highlightNode(match.id)
                                    }
                                }}
                                onClose={handleClearNav}
                                locale={locale}
                            />
                        )}
                        {/* GraphLegend / ZoomControl 都是 G6 时代产物：V2 节点信息卡片自带类型徽章+左色条；
                            ZoomControl onZoom 调 G6 ref → V2 下 null silent failure。V2 下不渲染。*/}
                        {engine === 'g6' && graphReady && <GraphLegend />}
                        {engine === 'g6' && graphReady && (
                            <div className="absolute bottom-3 right-3 z-20">
                                <ZoomControl
                                    zoom={currentZoom}
                                    onZoom={(z) => graphRendererRef.current?.zoomTo(z, false)}
                                    locale={locale}
                                />
                            </div>
                        )}
                        {engine === 'g6' && selectedNodes.length > 0 && (
                            <div className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 flex items-center gap-2 rounded-lg border bg-card px-4 py-2 shadow-lg">
                                <span className="text-xs font-medium">{selectedNodes.length} {locale === 'zh' ? '个节点已选中' : 'nodes selected'}</span>
                                <button type="button" onClick={handleBatchExpand}
                                    className="rounded bg-primary px-2.5 py-1 text-xs text-primary-foreground hover:bg-primary/90">
                                    {locale === 'zh' ? '展开全部' : 'Expand All'}
                                </button>
                                <button type="button" onClick={handleBatchHide}
                                    className="rounded bg-destructive px-2.5 py-1 text-xs text-destructive-foreground hover:bg-destructive/90">
                                    {locale === 'zh' ? '隐藏全部' : 'Hide All'}
                                </button>
                                <button type="button" onClick={() => setSelectedNodes([])}
                                    className="rounded border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted">
                                    {locale === 'zh' ? '取消' : 'Cancel'}
                                </button>
                            </div>
                        )}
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
                        {engine === 'g6' && contextMenu && (
                            <GraphContextMenu
                                x={contextMenu.x} y={contextMenu.y} nodeId={contextMenu.nodeId}
                                node={getNode(contextMenu.nodeId)}
                                isExpanded={isExpanded(contextMenu.nodeId)}
                                onExpand={() => { expandNode(contextMenu.nodeId, 1); showNode(contextMenu.nodeId, false) }}
                                onCollapse={() => collapseNode(contextMenu.nodeId)}
                                onFocus={() => { clearVisible(); showAndFocusNode(contextMenu.nodeId, true) }}
                                onViewCFG={() => { const n = getNode(contextMenu.nodeId); if (n?.raw?.id) handleViewCFG(n.raw.id as string) }}
                                onHide={() => { hideNode(contextMenu.nodeId); hideNodeDetail() }}
                                onAnalysis={handleAnalysis}
                                onSetOrigin={handleSetNavOrigin}
                                onSetDestination={handleSetNavDestination}
                                isBookmarked={(() => { const q = nodeQName(contextMenu.nodeId); return q ? bookmarkedQnames.has(q) : false })()}
                                onAddBookmark={handleAddBookmark}
                                onRemoveBookmark={handleRemoveBookmark}
                                onClose={() => setContextMenu(null)}
                                locale={locale}
                            />
                        )}
                        </div>

                        {catalogOpen && (
                            <InlineCatalogPanel
                                allNodes={stateRef.current.allNodes}
                                visibleNodeIds={stateRef.current.visibleNodes}
                                selectedNodeId={catalogSelectedNode}
                                onSelectNode={(id) => {
                                    setCatalogSelectedNode(id)
                                    highlightNode(id)
                                    showNodeDetail(id)
                                }}
                                onFocusNode={(id) => {
                                    if (!stateRef.current.visibleNodes.has(id)) {
                                        showNode(id, true)
                                    }
                                    setTimeout(() => {
                                        graphRendererRef.current?.focusElement(id, { animation: true })
                                        highlightNode(id)
                                    }, 100)
                                    setCatalogSelectedNode(id)
                                }}
                                onClose={() => setCatalogOpen(false)}
                                locale={locale}
                            />
                        )}

                        {/* P3：底部 CodeViewer 抽屉。expanded=false 走 absolute bottom 抽屉；true 升级为 Dialog */}
                        <CodeViewerDrawer
                            projectId={projectId}
                            filePath={codeViewerPath}
                            expanded={codeViewerExpanded}
                            onClose={() => { setCodeViewerPath(null); setCodeViewerExpanded(false) }}
                            onExpand={() => setCodeViewerExpanded(true)}
                            onCollapse={() => setCodeViewerExpanded(false)}
                            locale={locale}
                        />
                    </main>

                    {explainOpen && (
                        <GraphExplainPanel
                            projectId={projectId}
                            visibleNodes={gs.visibleNodes}
                            visibleEdges={gs.visibleEdges}
                            onClose={() => setExplainOpen(false)}
                            locale={locale}
                        />
                    )}

                    {!explainOpen && (analysisResult || analysisLoading || analysisError) && (
                        <AnalysisResultPanel
                            result={analysisResult || { nodes: [], edges: [], title: '' }}
                            loading={analysisLoading}
                            error={analysisError || undefined}
                            onClose={() => { setAnalysisResult(null); setAnalysisError(null) }}
                            onMergeToMainGraph={handleMergeToMainGraph}
                            locale={locale}
                        />
                    )}

                    {/* activeInsight 走旧 NodeDetailPanel 的 DrilldownView，作为 GraphStatsSidebar 的子流程，临时保留至 P5 收敛 */}
                    {!explainOpen && !analysisResult && !analysisLoading && activeInsight && (
                        <NodeDetailPanel
                            detail={null} activeInsight={activeInsight} drilldownData={drilldownData} drilldownLoading={drilldownLoading}
                            heatMode={heatMode} heatMap={heatMap} cfgLoading={cfgLoading} graphExpandedNodes={stateRef.current.expandedNodes}
                            onClose={hideNodeDetail}
                            onExpandNode={() => {}} onCollapseNode={() => {}} onFocusNode={() => {}}
                            onViewCFG={() => {}} onHideNode={() => {}}
                            onShowNode={(id) => showAndFocusNode(id)}
                            onShowNodeDetail={showNodeDetail} onHighlightNode={highlightNode} getNodeLabel={getNodeLabel}
                            t={t} locale={locale}
                        />
                    )}

                    {!explainOpen && insightsPanelOpen && !detail && !activeInsight && !analysisResult && !analysisLoading && (
                        <GraphStatsSidebar
                            projectId={projectId} graphReady={graphReady} stats={gs.stats} graphState={stateRef.current} insightsData={insightsData}
                            onHighlightNode={highlightNode} onShowNodeDetail={(id) => { setInsightsPanelOpen(false); showNodeDetail(id) }}
                            onFocusNode={(id) => graphRendererRef.current?.focusElement(id, { animation: true })}
                            onOpenInsight={(req) => { setInsightsPanelOpen(false); openInsight(req) }}
                            onSetPackage={setPackageFilter}
                            onShowAndFocusNode={(id) => { clearVisible(); showAndFocusNode(id, true) }}
                            onClose={() => setInsightsPanelOpen(false)}
                            t={t} locale={locale}
                        />
                    )}

                    {/* P2：通用右侧 Sidebar —— 360px Info | Files Tab，覆盖空闲态 / 选中节点 / 选中边 */}
                    {!explainOpen && !analysisResult && !analysisLoading && !insightsPanelOpen && !activeInsight && (
                        <Sidebar tab={sidebarTab} onTabChange={setSidebarTab} locale={locale}>
                            {sidebarTab === 'info' && edgeDetail && (
                                <EdgeInfo
                                    edgeDetail={edgeDetail}
                                    onClose={() => { setEdgeDetail(null); clearEdgeHighlight() }}
                                    onClickSource={() => { if (edgeDetail.sourceNode) { setEdgeDetail(null); highlightNode(edgeDetail.sourceNode.id); showNodeDetail(edgeDetail.sourceNode.id) } }}
                                    onClickTarget={() => { if (edgeDetail.targetNode) { setEdgeDetail(null); highlightNode(edgeDetail.targetNode.id); showNodeDetail(edgeDetail.targetNode.id) } }}
                                    locale={locale}
                                />
                            )}
                            {sidebarTab === 'info' && !edgeDetail && detail && (
                                <NodeInfo
                                    detail={detail}
                                    isExpandedInGraph={stateRef.current.expandedNodes.has(detail.node.id)}
                                    heatMode={heatMode} heatMap={heatMap} cfgLoading={cfgLoading}
                                    onClose={hideNodeDetail}
                                    onExpandNode={() => { expandNode(detail.node.id, 1); showNode(detail.node.id, false) }}
                                    onCollapseNode={() => collapseNode(detail.node.id)}
                                    onFocusNode={() => { clearVisible(); showAndFocusNode(detail.node.id, true) }}
                                    onViewCFG={() => { if (detail.node.raw?.id) handleViewCFG(detail.node.raw.id as string) }}
                                    onHideNode={() => { hideNode(detail.node.id); hideNodeDetail() }}
                                    onShowNode={(id) => showAndFocusNode(id)}
                                    onViewSource={(fp) => { setCodeViewerPath(fp); setCodeViewerExpanded(false) }}
                                    getNodeLabel={getNodeLabel}
                                    t={t} locale={locale}
                                />
                            )}
                            {sidebarTab === 'info' && !edgeDetail && !detail && (
                                <ProjectOverview
                                    projectName={project?.name || projectId}
                                    stats={gs.stats}
                                    packages={gs.packageOptions}
                                    onSelectPackage={setPackageFilter}
                                    locale={locale}
                                />
                            )}
                            {sidebarTab === 'files' && (
                                <FileTree
                                    nodes={stateRef.current.allNodes}
                                    selectedNodeId={detail?.node.id ?? null}
                                    onSelectFile={(entry) => {
                                        if (entry.nodeId) {
                                            showAndFocusNode(entry.nodeId, true)
                                            showNodeDetail(entry.nodeId)
                                            setSidebarTab('info')
                                        }
                                    }}
                                    locale={locale}
                                />
                            )}
                        </Sidebar>
                    )}
                </div>
            </div>

            {cfgData && <CFGModal cfgData={cfgData} onClose={() => setCfgData(null)} locale={locale} />}

            {/* P3：键盘快捷键速查表 */}
            <KeyboardShortcutsHelp
                open={keyboardHelpOpen}
                onClose={() => setKeyboardHelpOpen(false)}
                shortcuts={shortcuts}
                locale={locale}
            />
        </div>
    )
}
