'use client'

// V2GraphPage —— 知识图谱 React Flow 引擎完整版（默认前端架构）
//
// 设计原则（与 LegacyGraphPage 物理隔离）：
//   - 自带一套 Sidebar / CodeViewer / Keyboard / Theme / ExplainPanel 等 chrome
//   - 不 import 任何 _legacy/ 路径，不依赖 G6 / city-map / Snapshot / Analysis 等旧能力
//   - 全部 state 与 handler 限定在 V2 范式内（LayerTabs + Container 折叠 + 节点选中）
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Maximize2, Minimize2, Keyboard, ChevronsDownUp, ChevronsUpDown, ChevronRight, Sparkles, Star, Route, BarChart3 } from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { Badge } from '@/components/ui/badge'
import { GraphModuleNav } from '@/components/graph-module-nav'
import { useImmersive } from '@/components/layout/immersive-mode'

import type { KGNode, KGEdge, NodeDetail, EdgeDetailData, BreadcrumbItem, ViewLevel } from './lib/types'
import { derivePackage, deriveDisplayLabel } from './lib/types'
import { deriveGroups, type GraphGroup, type GraphViewMode } from './lib/graphGroup'
import { deriveContainers } from './lib/containers'

import { V2GraphView } from './components/V2GraphView'
import { LayerTabs } from './components/LayerTabs'
import { Sidebar, type SidebarTab } from './components/Sidebar'
import { ProjectOverview } from './components/ProjectOverview'
import { NodeInfo } from './components/NodeInfo'
import { EdgeInfo } from './components/EdgeInfo'
import { FileTree } from './components/FileTree'
import { CodeViewerDrawer } from './components/CodeViewerDrawer'
import { KeyboardShortcutsHelp } from './components/KeyboardShortcutsHelp'
import { ThemePicker, useGraphTheme } from './components/ThemePicker'
import { GraphExplainPanel } from './components/GraphExplainPanel'
import { SearchBox } from './components/SearchBox'
import { BookmarkPanel } from './components/BookmarkPanel'
import { AnalysisPanel } from './components/AnalysisPanel'
import { PathFinderPanel } from './components/PathFinderPanel'
import { InsightsPanel } from './components/InsightsPanel'
import { NodeContextMenu } from './components/NodeContextMenu'
import { getNodeFilePath } from './lib/buildFileTree'
import {
    type AnalysisDisplayResult, type AnalysisKind,
    normalizeCallers, normalizeCallees, normalizeImpact,
    normalizeImplementations, normalizeInterfacesOf, normalizeFieldAccess,
} from './lib/analysisAdapter'
import { useKeyboardShortcuts, type KeyboardShortcut } from './hooks/useKeyboardShortcuts'

export default function V2GraphPage() {
    const { t, locale } = useI18n()
    const { immersive, toggleImmersive } = useImmersive()
    const params = useParams()
    const projectId = params.id as string

    // 主题（dark-luxury / light），作用域限定在本页 <html> data-theme
    const { theme, setTheme } = useGraphTheme()

    // ── V2 chrome state（独立维护，不与 Legacy 共享）──
    const [sidebarTab, setSidebarTab] = useState<SidebarTab>('info')
    const [codeViewerPath, setCodeViewerPath] = useState<string | null>(null)
    const [codeViewerExpanded, setCodeViewerExpanded] = useState(false)
    const [keyboardHelpOpen, setKeyboardHelpOpen] = useState(false)
    const [explainOpen, setExplainOpen] = useState(false)
    const [bookmarkPanelOpen, setBookmarkPanelOpen] = useState(false)
    const queryClient = useQueryClient()

    // ── B3 Analysis ──
    const [analysisResult, setAnalysisResult] = useState<AnalysisDisplayResult | null>(null)
    const [analysisLoading, setAnalysisLoading] = useState(false)
    const [analysisError, setAnalysisError] = useState<string | null>(null)
    const [analysisPanelOpen, setAnalysisPanelOpen] = useState(false)

    // ── B4 PathFinder ──
    const [pathFinderOpen, setPathFinderOpen] = useState(false)
    // ── B6 Insights ──
    const [insightsPanelOpen, setInsightsPanelOpen] = useState(false)

    // ── B5 节点右键菜单 ──
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; nodeId: string } | null>(null)

    // ── V2 节点选中 / 边选中 state ──
    const [detail, setDetail] = useState<NodeDetail | null>(null)
    const [edgeDetail, setEdgeDetail] = useState<EdgeDetailData | null>(null)

    // ── V2 LOD state ──
    const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
    const [expandedContainers, setExpandedContainers] = useState<Set<string>>(new Set())
    const [v2Groups, setV2Groups] = useState<GraphGroup[]>([])

    // ── View mode：URL ?view=layer 切到启发式架构层；默认 'package' ──
    const searchParams = useSearchParams()
    const router = useRouter()
    const pathname = usePathname()
    const viewMode: GraphViewMode = searchParams?.get('view') === 'layer' ? 'layer' : 'package'
    const handleViewModeChange = useCallback((mode: GraphViewMode) => {
        const sp = new URLSearchParams(searchParams?.toString() ?? '')
        if (mode === 'package') sp.delete('view')          // 默认值不写入 URL，保持裸链接
        else sp.set('view', mode)
        const qs = sp.toString()
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
        // 切换 mode 时清空 activeLayerId（两种 mode 的 id namespace 不通用）
        setActiveLayerId(null)
        setExpandedContainers(new Set())
    }, [searchParams, router, pathname])

    // ── 数据获取 ──
    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })
    const { data: graphData, isLoading, error } = useQuery({
        queryKey: ['graph', projectId],
        queryFn: () => api.graph.get(projectId, 800),
    })
    const { data: layoutData } = useQuery({
        queryKey: ['graph-layout-communities', projectId],
        queryFn: () => api.graph.communities(projectId),
    })

    // ── B2 Bookmark ──
    const { data: bookmarksData, isLoading: bookmarksLoading, error: bookmarksError } = useQuery({
        queryKey: ['graph-bookmarks', projectId],
        queryFn: () => api.graph.bookmarks.list(projectId),
    })
    /** qualified_name → bookmark.id 反查；当前节点是否已收藏直接查这个 map */
    const bookmarkedQnames = useMemo(() => {
        const m = new Map<string, string>()
        bookmarksData?.items?.forEach(b => m.set(b.node_qname, b.id))
        return m
    }, [bookmarksData])
    /** KGNode → qualified_name：优先 raw.qualified_name，fallback label */
    const nodeQname = useCallback((node: { raw?: unknown; label: string }): string => {
        const raw = node.raw as { qualified_name?: unknown } | undefined
        const q = typeof raw?.qualified_name === 'string' ? raw.qualified_name : null
        return q || node.label
    }, [])

    // ── 派生：把 KGNode 形态全部装入内存（V2 没有 G6 的 useGraphState 复杂 state 容器）──
    const allNodes = useMemo<KGNode[]>(() => {
        if (!graphData?.nodes) return []
        return graphData.nodes.map(node => {
            const props = node.properties || {}
            const fullLabel = (typeof props.qualified_name === 'string' && props.qualified_name.trim()) || node.name || node.id
            const pkg = derivePackage(fullLabel, node.type, props)
            const displayLabel = deriveDisplayLabel(fullLabel, node.type, { ...props, name: node.name })
            return {
                id: node.id,
                label: fullLabel,
                displayLabel: displayLabel || fullLabel,
                package: pkg || 'unknown',
                type: node.type,
                raw: props,
                layoutX: typeof node.layout_x === 'number' ? node.layout_x : undefined,
                layoutY: typeof node.layout_y === 'number' ? node.layout_y : undefined,
                communityId: node.community_id || undefined,
                layoutVersion: node.layout_version || undefined,
            }
        })
    }, [graphData])

    const allEdges = useMemo<KGEdge[]>(() => {
        if (!graphData?.edges) return []
        const ids = new Set(allNodes.map(n => n.id))
        return graphData.edges
            .filter(e => ids.has(e.source) && ids.has(e.target))
            .map(e => ({ source: e.source, target: e.target, label: e.type || 'calls' }))
    }, [graphData, allNodes])

    const layoutReady = !!graphData?.graph_version
        && !!graphData?.layout_version
        && graphData.graph_version === graphData.layout_version
        && allNodes.some(n => typeof n.layoutX === 'number' && typeof n.layoutY === 'number')

    const graphReady = allNodes.length > 0

    // 节点 / 边查询 helper
    const getNode = useCallback((id: string) => allNodes.find(n => n.id === id), [allNodes])
    const getOutEdges = useCallback((id: string) => allEdges.filter(e => e.source === id), [allEdges])
    const getInEdges = useCallback((id: string) => allEdges.filter(e => e.target === id), [allEdges])
    const getNodeLabel = useCallback((id: string) => getNode(id)?.displayLabel || id, [getNode])

    // 统计（给 ProjectOverview 用）
    const stats = useMemo(() => {
        const typeMap = new Map<string, number>()
        const pkgs = new Set<string>()
        for (const n of allNodes) {
            const t = n.type || 'Unknown'
            typeMap.set(t, (typeMap.get(t) ?? 0) + 1)
            if (n.package) pkgs.add(n.package)
        }
        const nodeTypeDist = Array.from(typeMap.entries())
            .map(([type, count]) => ({ type, count, color: 'var(--color-text-secondary)' }))
            .sort((a, b) => b.count - a.count)
        return {
            totalNodes: allNodes.length,
            totalEdges: allEdges.length,
            visibleNodes: allNodes.length,
            visibleEdges: allEdges.length,
            nodeTypeDist,
            edgeTypeDist: [],
            packageDist: [],
            avgDegree: allNodes.length === 0 ? 0 : (allEdges.length * 2) / allNodes.length,
            maxInDegree: null,
            maxOutDegree: null,
            isolatedNodes: 0,
            density: allNodes.length <= 1 ? 0 : allEdges.length / (allNodes.length * (allNodes.length - 1)),
        }
    }, [allNodes, allEdges])
    const packageOptions = useMemo(() => {
        const s = new Set<string>()
        for (const n of allNodes) if (n.package) s.add(n.package)
        return Array.from(s).sort()
    }, [allNodes])

    // ── handlers ──
    const showNodeDetail = useCallback((nodeId: string) => {
        const node = getNode(nodeId)
        if (!node) return
        setEdgeDetail(null)
        setDetail({ node, outEdges: getOutEdges(nodeId), inEdges: getInEdges(nodeId) })
    }, [getNode, getOutEdges, getInEdges])

    const hideNodeDetail = useCallback(() => {
        setDetail(null)
        setEdgeDetail(null)
    }, [])

    const handleNodeClick = useCallback((nodeId: string) => {
        showNodeDetail(nodeId)
        setSidebarTab('info')
    }, [showNodeDetail])

    const handleCanvasClick = useCallback(() => {
        hideNodeDetail()
    }, [hideNodeDetail])

    const handleContainerToggle = useCallback((id: string) => {
        setExpandedContainers(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id); else next.add(id)
            return next
        })
    }, [])

    const handleLayerSelect = useCallback((id: string | null) => {
        setActiveLayerId(id)
        setExpandedContainers(new Set())
    }, [])

    /** B2: 添加 / 移除当前选中节点的书签 */
    const handleToggleBookmark = useCallback(async () => {
        if (!detail) return
        const q = nodeQname(detail.node)
        const existingId = bookmarkedQnames.get(q)
        try {
            if (existingId) {
                await api.graph.bookmarks.remove(projectId, existingId)
            } else {
                await api.graph.bookmarks.create(projectId, {
                    node_qname: q,
                    label: detail.node.displayLabel || detail.node.label,
                    tags: detail.node.type ? [detail.node.type] : [],
                })
            }
            queryClient.invalidateQueries({ queryKey: ['graph-bookmarks', projectId] })
        } catch (err) {
            console.error('[bookmark] toggle failed', err)
        }
    }, [detail, nodeQname, bookmarkedQnames, projectId, queryClient])

    /** B2: 删除指定 bookmark */
    const handleDeleteBookmark = useCallback(async (bookmarkId: string) => {
        try {
            await api.graph.bookmarks.remove(projectId, bookmarkId)
            queryClient.invalidateQueries({ queryKey: ['graph-bookmarks', projectId] })
        } catch (err) {
            console.error('[bookmark] delete failed', err)
        }
    }, [projectId, queryClient])

    /** Search 跳转的实际实现（被 SearchBox 和 BookmarkPanel 共用）：
     *  1. 检测节点所在 Layer → setActiveLayerId（让 LayerTabs 切到那一档）
     *  2. 在该 Layer 内 deriveContainers 找出节点所在 container → 仅展开这一个
     *  3. setDetail（Sidebar.NodeInfo 显示 + 节点在画布上高亮）
     *  4. Sidebar Tab 强切到 Info
     */
    const handleSearchSelect = useCallback((node: KGNode) => {
        // 用当前 viewMode 派生分组：从中找节点所在的 group + container
        const { groups } = deriveGroups(allNodes, viewMode)
        const inGroup = groups.find(g => g.nodeIds.includes(node.id))
        let containerToExpand: string | null = null
        if (inGroup) {
            const groupNodeIdSet = new Set(inGroup.nodeIds)
            const groupNodes = allNodes.filter(n => groupNodeIdSet.has(n.id))
            const groupEdges = allEdges.filter(e => groupNodeIdSet.has(e.source) && groupNodeIdSet.has(e.target))
            const { containers } = deriveContainers(groupNodes, groupEdges)
            const c = containers.find(c => c.nodeIds.includes(node.id))
            if (c) containerToExpand = c.id
        }
        setActiveLayerId(inGroup?.id ?? null)
        setExpandedContainers(containerToExpand ? new Set([containerToExpand]) : new Set())
        showNodeDetail(node.id)
        setSidebarTab('info')
    }, [allNodes, allEdges, viewMode, showNodeDetail])

    /** B2: 从 bookmark 列表跳到节点 —— 复用 search 的跳转链路（一次性展开 layer/container + 选中节点）*/
    const handleJumpBookmark = useCallback((qname: string) => {
        const node = allNodes.find(n => nodeQname(n) === qname)
        if (!node) {
            console.warn('[bookmark] node not found for qname:', qname)
            return
        }
        handleSearchSelect(node)
        setBookmarkPanelOpen(false)  // 跳过去之后关闭浮层
    }, [allNodes, nodeQname, handleSearchSelect])

    /** B3: 触发某种 analysis。后端 entity id 来自 KGNode.raw.id；若缺则报错。*/
    const handleRunAnalysis = useCallback(async (kind: AnalysisKind) => {
        if (!detail) return
        const entityId = (detail.node.raw as { id?: string } | undefined)?.id || detail.node.id
        const nodeName = detail.node.displayLabel || detail.node.label
        setAnalysisPanelOpen(true)
        setAnalysisLoading(true)
        setAnalysisError(null)
        setAnalysisResult(null)
        try {
            let normalized: AnalysisDisplayResult
            switch (kind) {
                case 'callers': {
                    const data = await api.graph.analysis.callers(projectId, entityId)
                    normalized = normalizeCallers(data, nodeName, locale)
                    break
                }
                case 'callees': {
                    const data = await api.graph.analysis.callees(projectId, entityId)
                    normalized = normalizeCallees(data, nodeName, locale)
                    break
                }
                case 'impact': {
                    const data = await api.graph.analysis.impact(projectId, entityId)
                    normalized = normalizeImpact(data, nodeName, locale)
                    break
                }
                case 'implementations': {
                    const data = await api.graph.analysis.implementations(projectId, entityId)
                    normalized = normalizeImplementations(data, nodeName, locale)
                    break
                }
                case 'interfacesOf': {
                    const data = await api.graph.analysis.interfacesOf(projectId, entityId)
                    normalized = normalizeInterfacesOf(data, nodeName, locale)
                    break
                }
                case 'fieldAccess': {
                    const data = await api.graph.analysis.fieldAccess(projectId, entityId)
                    normalized = normalizeFieldAccess(data, nodeName, locale)
                    break
                }
            }
            setAnalysisResult(normalized)
        } catch (err) {
            setAnalysisError(err instanceof Error ? err.message : String(err))
        } finally {
            setAnalysisLoading(false)
        }
    }, [detail, projectId, locale])

    /** B3: 从 analysis row 跳到对应节点（按 id / qname 反查 allNodes，复用 search 链路）*/
    const handleJumpAnalysisItem = useCallback((item: { id?: string; qualifiedName?: string; name: string }) => {
        const node = allNodes.find(n => {
            const raw = n.raw as { id?: string } | undefined
            return (item.id && raw?.id === item.id)
                || (item.qualifiedName && nodeQname(n) === item.qualifiedName)
                || nodeQname(n) === item.name
        })
        if (!node) {
            console.warn('[analysis] node not found for', item)
            return
        }
        handleSearchSelect(node)
        setAnalysisPanelOpen(false)
    }, [allNodes, nodeQname, handleSearchSelect])

    /** B5: 右键节点上抛到 page。在 V2GraphView 已经 preventDefault 浏览器原生菜单。
     *  同时把节点选中（setDetail）—— 让 NodeContextMenu 弹出时 Sidebar 也展示节点详情。*/
    const handleNodeContextMenu = useCallback((e: { clientX: number; clientY: number; nodeId: string }) => {
        setContextMenu({ x: e.clientX, y: e.clientY, nodeId: e.nodeId })
        showNodeDetail(e.nodeId)
        setSidebarTab('info')
    }, [showNodeDetail])

    /** 取得右键命中节点的当前 KGNode（用 useMemo 避免每次重渲染重算）*/
    const contextMenuNode = useMemo(() => {
        if (!contextMenu) return null
        return allNodes.find(n => n.id === contextMenu.nodeId) ?? null
    }, [contextMenu, allNodes])

    /** B4: 从 PathFinder 路径上跳节点（AnalysisEntity 通过 id / qname / name 反查 KGNode）*/
    const handleJumpPathEntity = useCallback((entity: { id: string; qualified_name?: string; name: string }) => {
        const node = allNodes.find(n => {
            const raw = n.raw as { id?: string } | undefined
            return raw?.id === entity.id
                || (entity.qualified_name && nodeQname(n) === entity.qualified_name)
                || nodeQname(n) === entity.name
        })
        if (!node) {
            console.warn('[pathfinder] node not found for', entity)
            return
        }
        handleSearchSelect(node)
        // 不关闭 PathFinder——用户可能继续看路径其他步骤
    }, [allNodes, nodeQname, handleSearchSelect])

    // ── B6 Insights：把 hotspot name/qname 解析回 KGNode 并 focus ──
    const handleJumpByInsightName = useCallback((name: string, qname?: string) => {
        const target = (qname || name).toLowerCase()
        // qname 精确匹配优先；否则按 name 模糊匹配（含 endsWith / suffix on qname）
        let node = allNodes.find(n => nodeQname(n).toLowerCase() === target)
        if (!node && qname) {
            node = allNodes.find(n => nodeQname(n).toLowerCase().endsWith(qname.toLowerCase()))
        }
        if (!node) {
            const lower = name.toLowerCase()
            node = allNodes.find(n => (n.displayLabel || n.label || '').toLowerCase() === lower)
                ?? allNodes.find(n => (n.label || '').toLowerCase().includes(lower))
        }
        if (!node) {
            console.warn('[insights] node not found for', { name, qname })
            return
        }
        handleSearchSelect(node)
        // 不关闭 InsightsPanel——用户可能继续浏览其他热点
    }, [allNodes, nodeQname, handleSearchSelect])

    // 当前 group 内的所有 container ids，用于"全部展开 / 全部折叠"按钮
    const v2ActiveLayerContainerIds = useMemo<string[]>(() => {
        if (!activeLayerId) return []
        const inGroup = v2Groups.find(g => g.id === activeLayerId)
        if (!inGroup) return []
        const groupNodeIdSet = new Set(inGroup.nodeIds)
        const groupNodes = allNodes.filter(n => groupNodeIdSet.has(n.id))
        const groupEdges = allEdges.filter(e => groupNodeIdSet.has(e.source) && groupNodeIdSet.has(e.target))
        const { containers } = deriveContainers(groupNodes, groupEdges)
        return containers.map(c => c.id)
    }, [activeLayerId, v2Groups, allNodes, allEdges])

    const v2AllExpanded = v2ActiveLayerContainerIds.length > 0
        && v2ActiveLayerContainerIds.every(id => expandedContainers.has(id))

    const handleToggleExpandAll = useCallback(() => {
        if (v2AllExpanded) setExpandedContainers(new Set())
        else setExpandedContainers(new Set(v2ActiveLayerContainerIds))
    }, [v2AllExpanded, v2ActiveLayerContainerIds])

    // Breadcrumb 派生
    const v2BreadcrumbItems = useMemo<BreadcrumbItem[]>(() => {
        const items: BreadcrumbItem[] = [{
            label: '🏛️ Architecture',
            level: 'packages' as ViewLevel,
            onClick: () => handleLayerSelect(null),
        }]
        if (activeLayerId) {
            const group = v2Groups.find(g => g.id === activeLayerId)
            items.push({
                label: `📦 ${group?.name ?? activeLayerId}`,
                level: 'package-detail' as ViewLevel,
            })
        }
        return items
    }, [activeLayerId, v2Groups, handleLayerSelect])

    // ── 键盘快捷键 ──
    const shortcuts = useMemo<KeyboardShortcut[]>(() => [
        {
            key: '?', shiftKey: true,
            description: locale === 'zh' ? '显示 / 关闭快捷键帮助' : 'Show / hide shortcuts',
            category: 'General',
            action: () => setKeyboardHelpOpen(v => !v),
        },
        {
            key: 'Escape',
            description: locale === 'zh' ? '分层关闭（抽屉 → 节点详情 → 浮层）' : 'Layered close',
            category: 'Navigation',
            action: () => {
                if (contextMenu) { setContextMenu(null); return }
                if (keyboardHelpOpen) { setKeyboardHelpOpen(false); return }
                if (codeViewerExpanded) { setCodeViewerExpanded(false); return }
                if (codeViewerPath) { setCodeViewerPath(null); return }
                if (analysisPanelOpen) { setAnalysisPanelOpen(false); return }
                if (pathFinderOpen) { setPathFinderOpen(false); return }
                if (insightsPanelOpen) { setInsightsPanelOpen(false); return }
                if (bookmarkPanelOpen) { setBookmarkPanelOpen(false); return }
                if (explainOpen) { setExplainOpen(false); return }
                if (detail || edgeDetail) { setDetail(null); setEdgeDetail(null); return }
                if (activeLayerId) { handleLayerSelect(null); return }
                if (immersive) { toggleImmersive(); return }
            },
        },
        {
            key: '/',
            description: locale === 'zh' ? '聚焦搜索框' : 'Focus search box',
            category: 'Navigation',
            action: () => {
                const el = document.querySelector<HTMLInputElement>('[data-testid="v2-search-input"]')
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
            key: 'e',
            description: locale === 'zh' ? 'AI 解释面板' : 'AI Explain panel',
            category: 'View',
            action: () => setExplainOpen(v => !v),
        },
        {
            key: 'b',
            description: locale === 'zh' ? '收藏书签面板' : 'Bookmarks panel',
            category: 'View',
            action: () => setBookmarkPanelOpen(v => !v),
        },
        {
            key: 'p',
            description: locale === 'zh' ? '路径分析面板' : 'Path Finder panel',
            category: 'View',
            action: () => setPathFinderOpen(v => !v),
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
    ], [locale, keyboardHelpOpen, codeViewerExpanded, codeViewerPath, explainOpen, detail, edgeDetail, activeLayerId, immersive, toggleImmersive, handleLayerSelect])
    useKeyboardShortcuts(shortcuts)

    const emptyTitle = isLoading ? t('graph.empty.loadingTitle') : error ? t('graph.empty.errorTitle') : graphData?.nodes.length === 0 ? t('graph.empty.noDataTitle') : t('graph.empty.preparingTitle')
    const emptyHint = isLoading ? t('graph.empty.loadingHint') : error ? t('graph.empty.errorHint') : graphData?.nodes.length === 0 ? t('graph.empty.noDataHint') : t('graph.empty.preparingHint')

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden" data-theme={theme}>
            <GraphModuleNav codesetId={projectId} />

            <div className="flex flex-1 flex-col overflow-hidden rounded-lg border bg-card">
                {/* V2 极简 header：标题 + 节点/边计数 + 主题切换 + 键盘帮助 + 沉浸 + Explain */}
                <header className="flex shrink-0 items-center justify-between border-b px-5 py-2">
                    <div>
                        <h1 className="font-serif text-xl leading-tight text-foreground">{t('graph.title')}</h1>
                        <p className="text-xs text-muted-foreground">{project?.name || projectId}</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <SearchBox nodes={allNodes} onSelect={handleSearchSelect} locale={locale} />
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Badge variant="outline">{stats.totalNodes} {t('graph.totalNodes')}</Badge>
                            <Badge variant="outline">{stats.totalEdges} {t('graph.totalEdges')}</Badge>
                            {!layoutReady && <Badge variant="outline">{locale === 'zh' ? '布局生成中' : 'Layout pending'}</Badge>}
                        </div>
                        <button
                            type="button"
                            onClick={() => setExplainOpen(v => !v)}
                            title={locale === 'zh' ? 'AI 解释' : 'AI Explain'}
                            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs transition-colors ${explainOpen ? 'bg-primary/15 text-foreground border-primary/40' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            {locale === 'zh' ? '解说' : 'Explain'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setPathFinderOpen(v => !v)}
                            title={locale === 'zh' ? '路径分析' : 'Path Finder'}
                            className={`inline-flex items-center rounded border p-1.5 transition-colors ${pathFinderOpen ? 'bg-primary/15 text-foreground border-primary/40' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                            <Route className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setInsightsPanelOpen(v => !v)}
                            title={locale === 'zh' ? '图谱洞察' : 'Graph Insights'}
                            className={`inline-flex items-center rounded border p-1.5 transition-colors ${insightsPanelOpen ? 'bg-primary/15 text-foreground border-primary/40' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                            <BarChart3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setBookmarkPanelOpen(v => !v)}
                            title={locale === 'zh' ? '收藏书签' : 'Bookmarks'}
                            className={`relative inline-flex items-center rounded border p-1.5 transition-colors ${bookmarkPanelOpen ? 'bg-primary/15 text-foreground border-primary/40' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                            <Star className="h-3.5 w-3.5" fill={bookmarkPanelOpen ? 'currentColor' : 'none'} />
                            {bookmarksData && bookmarksData.total > 0 && (
                                <span className="absolute -top-1 -right-1 inline-flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-white">
                                    {bookmarksData.total}
                                </span>
                            )}
                        </button>
                        <button
                            type="button"
                            onClick={() => setKeyboardHelpOpen(true)}
                            title={locale === 'zh' ? '键盘快捷键 (Shift + ?)' : 'Keyboard shortcuts (Shift + ?)'}
                            className="inline-flex items-center rounded border p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                        >
                            <Keyboard className="h-3.5 w-3.5" />
                        </button>
                        <ThemePicker theme={theme} onThemeChange={setTheme} locale={locale} />
                        <button
                            type="button"
                            onClick={toggleImmersive}
                            title={immersive ? 'Exit fullscreen (Esc)' : 'Fullscreen'}
                            className="inline-flex items-center rounded border p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                        >
                            {immersive ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                        </button>
                    </div>
                </header>

                <div className="relative flex flex-1 overflow-hidden">
                    <main className="graph-container relative flex flex-1 flex-col overflow-hidden bg-background">
                        <div className="relative flex flex-1 flex-col overflow-hidden">
                            {/* Breadcrumb + 全部展开/折叠 */}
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
                                                    <button type="button" onClick={item.onClick} className="text-muted-foreground transition-colors hover:text-foreground hover:underline">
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
                                        <span>{v2AllExpanded ? (locale === 'zh' ? '全部折叠' : 'Collapse all') : (locale === 'zh' ? '全部展开' : 'Expand all')}</span>
                                    </button>
                                )}
                            </div>

                            <LayerTabs
                                groups={v2Groups}
                                activeId={activeLayerId}
                                onChange={handleLayerSelect}
                                viewMode={viewMode}
                                onViewModeChange={handleViewModeChange}
                                locale={locale}
                            />

                            <div className="relative flex-1">
                                {graphReady ? (
                                    <V2GraphView
                                        nodes={allNodes}
                                        edges={allEdges}
                                        selectedNodeId={detail?.node.id ?? null}
                                        viewMode={viewMode}
                                        activeLayerId={activeLayerId}
                                        expandedContainers={expandedContainers}
                                        onLayerSelect={handleLayerSelect}
                                        onContainerToggle={handleContainerToggle}
                                        onNodeClick={handleNodeClick}
                                        onCanvasClick={handleCanvasClick}
                                        onNodeContextMenu={handleNodeContextMenu}
                                        onGroupsDerived={setV2Groups}
                                        graphVersion={graphData?.graph_version}
                                        layoutVersion={graphData?.layout_version}
                                        layoutCommunities={layoutData?.communities}
                                        layoutCommunityEdges={layoutData?.community_edges}
                                        layoutFallback={!layoutReady}
                                    />
                                ) : (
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
                            </div>

                            <CodeViewerDrawer
                                projectId={projectId}
                                filePath={codeViewerPath}
                                expanded={codeViewerExpanded}
                                onClose={() => { setCodeViewerPath(null); setCodeViewerExpanded(false) }}
                                onExpand={() => setCodeViewerExpanded(true)}
                                onCollapse={() => setCodeViewerExpanded(false)}
                                locale={locale}
                            />
                        </div>
                    </main>

                    {/* 右侧三种独占面板按优先级：Explain > Bookmark > Sidebar (默认) */}
                    {explainOpen && (
                        <GraphExplainPanel
                            projectId={projectId}
                            visibleNodes={allNodes}
                            visibleEdges={allEdges}
                            onClose={() => setExplainOpen(false)}
                            locale={locale}
                        />
                    )}

                    {!explainOpen && bookmarkPanelOpen && (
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

                    {!explainOpen && !bookmarkPanelOpen && analysisPanelOpen && (
                        <AnalysisPanel
                            result={analysisResult}
                            loading={analysisLoading}
                            error={analysisError}
                            onJumpItem={handleJumpAnalysisItem}
                            onClose={() => { setAnalysisPanelOpen(false); setAnalysisResult(null); setAnalysisError(null) }}
                            locale={locale}
                        />
                    )}

                    {!explainOpen && !bookmarkPanelOpen && !analysisPanelOpen && pathFinderOpen && (
                        <PathFinderPanel
                            projectId={projectId}
                            allNodes={allNodes}
                            onJumpEntity={handleJumpPathEntity}
                            onClose={() => setPathFinderOpen(false)}
                            locale={locale}
                        />
                    )}

                    {!explainOpen && !bookmarkPanelOpen && !analysisPanelOpen && !pathFinderOpen && insightsPanelOpen && (
                        <InsightsPanel
                            projectId={projectId}
                            onJumpByName={handleJumpByInsightName}
                            onClose={() => setInsightsPanelOpen(false)}
                            locale={locale}
                        />
                    )}

                    {!explainOpen && !bookmarkPanelOpen && !analysisPanelOpen && !pathFinderOpen && !insightsPanelOpen && (
                        <Sidebar tab={sidebarTab} onTabChange={setSidebarTab} locale={locale}>
                            {sidebarTab === 'info' && edgeDetail && (
                                <EdgeInfo
                                    edgeDetail={edgeDetail}
                                    onClose={() => setEdgeDetail(null)}
                                    onClickSource={() => { if (edgeDetail.sourceNode) { setEdgeDetail(null); showNodeDetail(edgeDetail.sourceNode.id) } }}
                                    onClickTarget={() => { if (edgeDetail.targetNode) { setEdgeDetail(null); showNodeDetail(edgeDetail.targetNode.id) } }}
                                    locale={locale}
                                />
                            )}
                            {sidebarTab === 'info' && !edgeDetail && detail && (
                                <NodeInfo
                                    detail={detail}
                                    isExpandedInGraph={false}
                                    heatMode={false}
                                    heatMap={new Map()}
                                    cfgLoading={false}
                                    onClose={hideNodeDetail}
                                    onExpandNode={() => {}}
                                    onCollapseNode={() => {}}
                                    onFocusNode={() => {}}
                                    onViewCFG={() => {}}
                                    onHideNode={() => {}}
                                    onShowNode={(id) => showNodeDetail(id)}
                                    onViewSource={(fp) => { setCodeViewerPath(fp); setCodeViewerExpanded(false) }}
                                    isBookmarked={bookmarkedQnames.has(nodeQname(detail.node))}
                                    onToggleBookmark={handleToggleBookmark}
                                    onRunAnalysis={handleRunAnalysis}
                                    getNodeLabel={getNodeLabel}
                                    t={t} locale={locale}
                                />
                            )}
                            {sidebarTab === 'info' && !edgeDetail && !detail && (
                                <ProjectOverview
                                    projectName={project?.name || projectId}
                                    stats={stats}
                                    packages={packageOptions}
                                    locale={locale}
                                />
                            )}
                            {sidebarTab === 'files' && (
                                <FileTree
                                    nodes={allNodes}
                                    selectedNodeId={detail?.node.id ?? null}
                                    onSelectFile={(entry) => {
                                        if (entry.nodeId) {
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

            <KeyboardShortcutsHelp
                open={keyboardHelpOpen}
                onClose={() => setKeyboardHelpOpen(false)}
                shortcuts={shortcuts}
                locale={locale}
            />

            {/* B5: 节点右键菜单 —— fixed 屏幕坐标，挂在最外层避免被容器 clip */}
            {contextMenu && contextMenuNode && (
                <NodeContextMenu
                    x={contextMenu.x}
                    y={contextMenu.y}
                    node={contextMenuNode}
                    filePath={getNodeFilePath(contextMenuNode)}
                    isBookmarked={bookmarkedQnames.has(nodeQname(contextMenuNode))}
                    onFocus={() => {
                        // 触发"focus"——切到节点所在 layer + 展开 container + 高亮
                        handleSearchSelect(contextMenuNode)
                    }}
                    onViewSource={(fp) => { setCodeViewerPath(fp); setCodeViewerExpanded(false) }}
                    onToggleBookmark={async () => {
                        const q = nodeQname(contextMenuNode)
                        const existingId = bookmarkedQnames.get(q)
                        try {
                            if (existingId) {
                                await api.graph.bookmarks.remove(projectId, existingId)
                            } else {
                                await api.graph.bookmarks.create(projectId, {
                                    node_qname: q,
                                    label: contextMenuNode.displayLabel || contextMenuNode.label,
                                    tags: contextMenuNode.type ? [contextMenuNode.type] : [],
                                })
                            }
                            queryClient.invalidateQueries({ queryKey: ['graph-bookmarks', projectId] })
                        } catch (err) {
                            console.error('[ctx-menu] toggle bookmark failed', err)
                        }
                    }}
                    onRunAnalysis={(kind) => {
                        // 右键 → analysis 必须先 setDetail（handleRunAnalysis 依赖 detail）
                        // contextMenu 上抛时已经 showNodeDetail 了，这里直接调
                        handleRunAnalysis(kind)
                    }}
                    onExplain={() => setExplainOpen(true)}
                    onClose={() => setContextMenu(null)}
                    locale={locale}
                />
            )}
        </div>
    )
}
