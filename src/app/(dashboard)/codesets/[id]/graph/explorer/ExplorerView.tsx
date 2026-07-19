'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslations } from 'next-intl'
import { Boxes, Camera, Download, ExternalLink, Filter, Layers, LayoutGrid, Link2, Loader2, Maximize2, RotateCcw, RotateCw, Route, ScanSearch, Search, TerminalSquare, Trash2, Waypoints } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type CatalogEntity, type GraphNode, type GraphSearchItem } from '@/lib/api'
import { cn } from '@/lib/utils'

import { ConsoleDrawer } from './components/ConsoleDrawer'
import { ContextMenu, type ContextMenuItem } from './components/ContextMenu'
import { ExplorerCanvas, type ExplorerCanvasAPI } from './components/ExplorerCanvas'
import { PathFinderDialog, type PathSlot } from './components/PathFinderDialog'
import { colorForType } from './lib/g6Config'
import { detectAnomalies } from './lib/graphAlgos'
import { OVERLAY_LABELS, fetchOverlayData } from './lib/overlays'
import { deleteSnapshot, downloadDataURL, exportCanvasCSV, exportSnapshotJSON, listSnapshots, parseSnapshotJSON, saveSnapshot, type ExplorerSnapshot } from './lib/snapshots'
import { parseExplorerURL, writeExplorerURL } from './lib/urlState'
import { useExplorerStore, type ExplorerLayoutMode, type ExplorerOverlayKind, type ExplorerPropFilter } from './lib/explorerStore'

const PAGE_SIZE = 20

function jitter(range = 120): number {
    return Math.round((Math.random() - 0.5) * 2 * range)
}

// 后端固化坐标跨度可达数千；成批上图（社区成员）时归一化到画布友好跨度。
function normalizePositions(nodes: GraphNode[], span = 900): GraphNode[] {
    const positioned = nodes.filter((node) => typeof node.layout_x === 'number' && typeof node.layout_y === 'number')
    if (positioned.length < 2) {
        return nodes.map((node) => ({ ...node, layout_x: node.layout_x ?? jitter(280), layout_y: node.layout_y ?? jitter(280) }))
    }
    const xs = positioned.map((node) => node.layout_x as number)
    const ys = positioned.map((node) => node.layout_y as number)
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const scale = span / Math.max(maxX - minX, maxY - minY, 1)
    const centerX = (minX + maxX) / 2
    const centerY = (minY + maxY) / 2
    return nodes.map((node) =>
        typeof node.layout_x === 'number' && typeof node.layout_y === 'number'
            ? { ...node, layout_x: (node.layout_x - centerX) * scale, layout_y: (node.layout_y - centerY) * scale }
            : { ...node, layout_x: jitter(280), layout_y: jitter(280) },
    )
}

function seedNodeFromSearch(item: GraphSearchItem): GraphNode {
    return { id: item.element_id, type: item.type, name: item.name, properties: { qualified_name: item.qualified_name, file: item.file, start_line: item.start_line } }
}

function seedNodeFromCatalog(entity: CatalogEntity, type: string): GraphNode {
    return { id: entity.element_id, type, name: entity.name, properties: { qualified_name: entity.qualified_name, file: entity.file, start_line: entity.start_line } }
}

export function ExplorerView({ projectId }: { projectId: string }) {
    const t = useTranslations('graph')
    const mode = useExplorerStore((state) => state.mode)
    const nodes = useExplorerStore((state) => state.nodes)
    const edges = useExplorerStore((state) => state.edges)
    const selectedId = useExplorerStore((state) => state.selectedId)
    const setOverview = useExplorerStore((state) => state.setOverview)
    const addEntities = useExplorerStore((state) => state.addEntities)
    const clear = useExplorerStore((state) => state.clear)
    const undo = useExplorerStore((state) => state.undo)
    const redo = useExplorerStore((state) => state.redo)
    const requestFit = useExplorerStore((state) => state.requestFit)

    const [expanding, setExpanding] = useState(false)
    const [notice, setNotice] = useState<string | null>(null)
    const [menu, setMenu] = useState<{ x: number; y: number; nodeId: string } | null>(null)
    const [pathOpen, setPathOpen] = useState(false)
    const [pathFrom, setPathFrom] = useState<PathSlot | null>(null)
    const [pathTo, setPathTo] = useState<PathSlot | null>(null)
    const [panelOpen, setPanelOpen] = useState<'filter' | 'overlay' | 'snapshot' | 'export' | 'layout' | null>(null)
    const [consoleOpen, setConsoleOpen] = useState(false)
    const [snapshots, setSnapshots] = useState<ExplorerSnapshot[]>([])
    const canvasApi = useRef<ExplorerCanvasAPI | null>(null)
    const urlApplied = useRef(false)

    const typeOff = useExplorerStore((state) => state.typeOff)
    const filterMode = useExplorerStore((state) => state.filterMode)
    const overlayKind = useExplorerStore((state) => state.overlayKind)
    const toggleType = useExplorerStore((state) => state.toggleType)
    const setFilterMode = useExplorerStore((state) => state.setFilterMode)
    const setOverlay = useExplorerStore((state) => state.setOverlay)
    const removeNodes = useExplorerStore((state) => state.removeNodes)
    const layoutMode = useExplorerStore((state) => state.layoutMode)
    const setLayoutMode = useExplorerStore((state) => state.setLayoutMode)
    const propFilters = useExplorerStore((state) => state.propFilters)
    const setPropFilters = useExplorerStore((state) => state.setPropFilters)

    const communitiesQuery = useQuery({
        queryKey: ['explorer-communities', projectId],
        queryFn: () => api.graph.communities(projectId),
    })
    const statisticsQuery = useQuery({
        queryKey: ['explorer-statistics', projectId],
        queryFn: () => api.graph.statistics(projectId),
    })

    // 冷启动：社区总览开局。
    useEffect(() => {
        if (communitiesQuery.data && useExplorerStore.getState().mode === 'overview' && Object.keys(useExplorerStore.getState().nodes).length === 0) {
            setOverview(communitiesQuery.data)
        }
    }, [communitiesQuery.data, setOverview])

    // 种子上图：总览模式先清空，再放种子；同步写 URL 深链接。
    const seedEntity = (node: GraphNode) => {
        const state = useExplorerStore.getState()
        if (state.mode === 'overview') state.clear()
        addEntities([{ ...node, layout_x: jitter(), layout_y: jitter() }], [])
        useExplorerStore.getState().select(node.id)
        requestFit()
        writeExplorerURL({ seed: node.id })
    }

    // 社区钻取：布局社区是文件级聚类（community_id 只在 File 节点上），钻取先取
    // 成员文件，再自动做一跳 neighbors 把文件内符号与关系一并铺出，画面即刻可读。
    const drillCommunity = (nodeId: string) => {
        const communityId = nodeId.replace(/^community:/, '')
        setExpanding(true)
        api.graph
            .communityMembers(projectId, communityId)
            .then(async (data) => {
                if (data.nodes.length === 0) {
                    setNotice('该社区没有成员数据。')
                    return
                }
                const state = useExplorerStore.getState()
                state.clear()
                state.addEntities(normalizePositions(data.nodes), data.edges)
                if (data.edges.length === 0 && data.nodes.length <= 20) {
                    const enriched = await api.graph
                        .neighbors(projectId, { ids: data.nodes.map((node) => node.id), direction: 'both', limitPerNode: 10 })
                        .catch(() => null)
                    if (enriched && enriched.nodes.length > 0) {
                        useExplorerStore.getState().addEntities(
                            enriched.nodes.map((node) => ({ ...node, layout_x: node.layout_x ?? jitter(320), layout_y: node.layout_y ?? jitter(320) })),
                            enriched.edges,
                        )
                    }
                }
                useExplorerStore.getState().select(null)
                requestFit()
            })
            .catch((error: unknown) => setNotice(error instanceof Error ? error.message : '社区钻取失败'))
            .finally(() => setExpanding(false))
    }

    // 定向拓展：方向 / 边类型 / 单节点上限可控（Nebula Expand 范式）。
    const expandDirected = (id: string, direction: 'both' | 'in' | 'out', types?: string[]) => {
        setExpanding(true)
        api.graph
            .neighbors(projectId, { ids: [id], direction, types, limitPerNode: 15 })
            .then((data) => {
                if (data.nodes.length <= 1 && data.edges.length === 0) {
                    setNotice('该方向没有相邻关系。')
                    return
                }
                addEntities(
                    data.nodes.map((node) => ({ ...node, layout_x: node.layout_x ?? jitter(240), layout_y: node.layout_y ?? jitter(240) })),
                    data.edges,
                )
                if (data.truncated) setNotice('邻居数超上限，已截断显示。')
            })
            .catch((error: unknown) => setNotice(error instanceof Error ? error.message : '拓展失败'))
            .finally(() => setExpanding(false))
    }

    // 双击拓展：entity 节点沿双向拉一跳邻居；community 节点钻取成员。
    const handleNodeDoubleClick = (id: string) => {
        if (id.startsWith('community:')) {
            drillCommunity(id)
            return
        }
        expandDirected(id, 'both')
    }

    // 补全一度边：把画布现有实体节点之间实际存在的全部关系补齐（Nebula 精髓）。
    const completeEdges = () => {
        const entityIds = Object.values(useExplorerStore.getState().nodes)
            .filter((node) => node.kind === 'entity')
            .map((node) => node.id)
            .slice(0, 200)
        if (entityIds.length < 2) {
            setNotice('画布上至少需要两个实体节点。')
            return
        }
        setExpanding(true)
        api.graph
            .subgraph(projectId, entityIds)
            .then((data) => {
                const before = Object.keys(useExplorerStore.getState().edges).length
                addEntities([], data.edges)
                const added = Object.keys(useExplorerStore.getState().edges).length - before
                setNotice(added > 0 ? `补全 ${added} 条关系。` : '没有可补的关系。')
            })
            .catch((error: unknown) => setNotice(error instanceof Error ? error.message : '补边失败'))
            .finally(() => setExpanding(false))
    }

    // QA/text2graph：LLM 生成 Cypher 抽取的子图直接合并上图（节点已是 elementId 空间）。
    const mergeGraphData = (graphNodes: GraphNode[], graphEdges: import('@/lib/api').GraphEdge[]) => {
        if (graphNodes.length === 0) return
        const state = useExplorerStore.getState()
        if (state.mode === 'overview') state.clear()
        useExplorerStore.getState().addEntities(
            graphNodes.map((node) => ({ ...node, layout_x: node.layout_x ?? jitter(320), layout_y: node.layout_y ?? jitter(320) })),
            graphEdges,
        )
        requestFit()
    }

    // 路径合并上图：all-paths 结果节点带 element_id，经 subgraph 取全详情。
    const mergePath = (elementIds: string[]) => {
        if (elementIds.length === 0) {
            setNotice('该路径缺少 element_id（后端版本过旧）。')
            return
        }
        setExpanding(true)
        api.graph
            .subgraph(projectId, elementIds)
            .then((data) => {
                const state = useExplorerStore.getState()
                if (state.mode === 'overview') state.clear()
                useExplorerStore.getState().addEntities(
                    data.nodes.map((node) => ({ ...node, layout_x: node.layout_x ?? jitter(300), layout_y: node.layout_y ?? jitter(300) })),
                    data.edges,
                )
                requestFit()
            })
            .catch((error: unknown) => setNotice(error instanceof Error ? error.message : '路径上图失败'))
            .finally(() => setExpanding(false))
    }

    // 共同邻居：两节点邻居交集（前端纯计算），连同两端上图。
    const commonNeighbors = (idA: string, idB: string) => {
        setExpanding(true)
        Promise.all([
            api.graph.neighbors(projectId, { ids: [idA], direction: 'both', limitPerNode: 100 }),
            api.graph.neighbors(projectId, { ids: [idB], direction: 'both', limitPerNode: 100 }),
        ])
            .then(([a, b]) => {
                const setA = new Set(a.nodes.map((node) => node.id))
                const shared = b.nodes.map((node) => node.id).filter((id) => setA.has(id) && id !== idA && id !== idB)
                if (shared.length === 0) {
                    setNotice('两节点没有共同邻居。')
                    return
                }
                return api.graph.subgraph(projectId, [idA, idB, ...shared].slice(0, 200)).then((data) => {
                    addEntities(
                        data.nodes.map((node) => ({ ...node, layout_x: node.layout_x ?? jitter(300), layout_y: node.layout_y ?? jitter(300) })),
                        data.edges,
                    )
                    setNotice(`共同邻居 ${shared.length} 个。`)
                })
            })
            .catch((error: unknown) => setNotice(error instanceof Error ? error.message : '共同邻居查询失败'))
            .finally(() => setExpanding(false))
    }

    // 洞察叠加层：analysis 结果映射为画布视觉补丁。
    const applyOverlay = (kind: ExplorerOverlayKind) => {
        setPanelOpen(null)
        if (kind === 'none') {
            setOverlay('none', {})
            return
        }
        setExpanding(true)
        fetchOverlayData(kind, projectId, useExplorerStore.getState().nodes)
            .then((data) => {
                setOverlay(kind, data)
                setNotice(Object.keys(data).length === 0 ? '当前画布上没有该叠加层的命中节点。' : `叠加层命中 ${Object.keys(data).length} 个节点。`)
            })
            .catch((error: unknown) => setNotice(error instanceof Error ? error.message : '叠加层加载失败'))
            .finally(() => setExpanding(false))
    }

    // 异常探测：画布内孤立点 + 有向环（Tarjan），复用 cycles 叠加的红描边视觉。
    const runAnomalyDetection = () => {
        const state = useExplorerStore.getState()
        const { isolated, cyclic } = detectAnomalies(state.nodes, state.edges)
        const data: Record<string, number> = {}
        for (const id of isolated) data[id] = 1
        for (const id of cyclic) data[id] = 1
        setOverlay('cycles', data)
        setNotice(`孤立点 ${isolated.length} 个 · 环上节点 ${cyclic.length} 个（红描边标记）。`)
    }

    // 快照。
    const refreshSnapshots = () => setSnapshots(listSnapshots(projectId))
    const handleSaveSnapshot = () => {
        const state = useExplorerStore.getState()
        if (Object.keys(state.nodes).length === 0) {
            setNotice('画布为空，无可保存内容。')
            return
        }
        const name = window.prompt('快照名称：', `探索现场 ${new Date().toLocaleTimeString()}`)
        if (name === null) return
        saveSnapshot(projectId, name, state.nodes, state.edges)
        refreshSnapshots()
        setNotice('快照已保存（localStorage）。')
    }
    const restoreSnapshot = (snapshot: ExplorerSnapshot) => {
        useExplorerStore.setState({ nodes: snapshot.nodes, edges: snapshot.edges, mode: 'explore', selectedId: null, past: [], future: [] })
        requestFit()
        setPanelOpen(null)
    }
    const importSnapshotFile = (file: File) => {
        void file.text().then((text) => {
            const parsed = parseSnapshotJSON(text)
            if (!parsed) {
                setNotice('JSON 解析失败，不是有效的快照文件。')
                return
            }
            restoreSnapshot(parsed)
            setNotice(`已导入快照「${parsed.name}」。`)
        })
    }

    // 导出。
    const exportPNG = () => {
        setPanelOpen(null)
        void canvasApi.current
            ?.toDataURL()
            .then((dataURL) => downloadDataURL('explorer.png', dataURL))
            .catch(() => setNotice('PNG 导出失败。'))
    }
    const exportCSV = () => {
        setPanelOpen(null)
        const state = useExplorerStore.getState()
        exportCanvasCSV(state.nodes, state.edges)
    }

    // URL 深链接：进页重放 seed/overlay 指令（一次性）。
    useEffect(() => {
        if (urlApplied.current) return
        urlApplied.current = true
        const params = new URLSearchParams(window.location.search)
        const urlState = parseExplorerURL(params)
        // seedq：按名字搜索并以首个命中为种子（地图右键「在探索器中打开」入口）。
        const seedQuery = params.get('seedq')
        if (!urlState.seed && seedQuery) {
            api.graph
                .searchEntities(projectId, { q: seedQuery, limit: 1 })
                .then((data) => {
                    const first = data.items[0]
                    if (first) seedEntity(seedNodeFromSearch(first))
                    else setNotice(`没有找到「${seedQuery}」。`)
                })
                .catch(() => setNotice('seedq 搜索失败。'))
            return
        }
        if (!urlState.seed) return
        const seedId = urlState.seed
        api.graph
            .subgraph(projectId, [seedId])
            .then((data) => {
                if (data.nodes.length === 0) return
                const state = useExplorerStore.getState()
                state.clear()
                state.addEntities(normalizePositions(data.nodes), data.edges)
                requestFit()
                if (urlState.depth) expandDirected(seedId, 'both')
                if (urlState.overlay) applyOverlay(urlState.overlay)
            })
            .catch(() => setNotice('深链接种子加载失败。'))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [projectId])

    // 右键菜单项按节点种类组装。
    const buildMenuItems = (nodeId: string): ContextMenuItem[] => {
        const node = useExplorerStore.getState().nodes[nodeId]
        if (!node) return []
        if (node.kind === 'community') {
            return [
                { key: 'drill', label: '展开成员', onClick: () => drillCommunity(nodeId) },
                { key: 'hide', label: '隐藏该节点', danger: true, onClick: () => removeNodes([nodeId]) },
            ]
        }
        const slot: PathSlot = { id: nodeId, label: node.label }
        const items: ContextMenuItem[] = [
            { key: 'expand-both', label: '拓展全部邻居', onClick: () => expandDirected(nodeId, 'both') },
            { key: 'expand-out', label: '拓展出边（CALLS）', onClick: () => expandDirected(nodeId, 'out', ['CALLS']) },
            { key: 'expand-in', label: '拓展入边（CALLS）', onClick: () => expandDirected(nodeId, 'in', ['CALLS']) },
            { key: 'path-from', label: '设为路径起点', onClick: () => { setPathFrom(slot); setPathOpen(true) } },
            { key: 'path-to', label: '设为路径终点', onClick: () => { setPathTo(slot); setPathOpen(true) } },
        ]
        if (pathFrom && pathFrom.id !== nodeId) {
            items.push({ key: 'common', label: `与「${pathFrom.label}」查共同邻居`, onClick: () => commonNeighbors(pathFrom.id, nodeId) })
        }
        const nodeFile = typeof node.raw?.properties?.file === 'string' ? node.raw.properties.file : ''
        if (nodeFile) {
            items.push({ key: 'map', label: '在地图上查看', onClick: () => { window.location.href = `/codesets/${projectId}/graph?view=map&focus=${encodeURIComponent(nodeFile)}` } })
        }
        items.push({ key: 'hide', label: '隐藏该节点', danger: true, onClick: () => removeNodes([nodeId]) })
        return items
    }

    const backToOverview = () => {
        if (communitiesQuery.data) setOverview(communitiesQuery.data)
    }

    useEffect(() => {
        if (!notice) return
        const timer = window.setTimeout(() => setNotice(null), 4000)
        return () => window.clearTimeout(timer)
    }, [notice])

    // 验证钩子（沿用 map 视图 window.__csmap 的先例）：frontend-verify 用，非产品 API。
    useEffect(() => {
        const target = window as unknown as Record<string, unknown>
        target.__csxp = {
            drillCommunity,
            expandNode: handleNodeDoubleClick,
            snapshot: () => {
                const state = useExplorerStore.getState()
                return { mode: state.mode, nodeIds: Object.keys(state.nodes), edgeCount: Object.keys(state.edges).length }
            },
        }
        return () => {
            delete target.__csxp
        }
    })

    const nodeCount = Object.keys(nodes).length
    const edgeCount = Object.keys(edges).length
    const selectedNode = selectedId ? nodes[selectedId] : null

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col bg-background">
            <div className="flex min-h-[56px] items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-3">
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <Boxes className="h-4 w-4 text-gray-700" />
                        <h1 className="truncate text-sm font-semibold text-gray-950">{t('title')}</h1>
                        {statisticsQuery.data ? (
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                                {t('statsBadge', { nodes: statisticsQuery.data.total_nodes.toLocaleString(), edges: statisticsQuery.data.total_edges.toLocaleString() })}
                            </span>
                        ) : null}
                    </div>
                    <p className="mt-1 text-xs text-gray-500">{t('subtitle')}</p>
                </div>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-[260px_minmax(0,1fr)] overflow-hidden xl:grid-cols-[260px_minmax(0,1fr)_320px]">
                <LeftRail projectId={projectId} onSeed={seedEntity} />

                <section className="relative min-h-0 min-w-0 overflow-hidden bg-white">
                    <div className="absolute left-3 top-3 z-10 flex items-center gap-1 rounded-lg border border-gray-200 bg-white/95 p-1 shadow-sm">
                        <Button type="button" size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={backToOverview} data-testid="explorer-overview-btn">
                            <Waypoints className="h-3.5 w-3.5" /> {t('toolbarOverview')}
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={requestFit} title={t('toolbarFit')}>
                            <Maximize2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant={panelOpen === 'layout' ? 'secondary' : 'ghost'} className="h-7 px-2" onClick={() => setPanelOpen(panelOpen === 'layout' ? null : 'layout')} title="布局切换" data-testid="explorer-layout-btn">
                            <LayoutGrid className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={undo} title={t('toolbarUndo')}>
                            <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={redo} title={t('toolbarRedo')}>
                            <RotateCw className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={completeEdges} title={t('toolbarCompleteEdges')}>
                            <Link2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant={panelOpen === 'filter' ? 'secondary' : 'ghost'} className="h-7 px-2" onClick={() => setPanelOpen(panelOpen === 'filter' ? null : 'filter')} title={t('toolbarFilter')} data-testid="explorer-filter-btn">
                            <Filter className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant={panelOpen === 'overlay' ? 'secondary' : 'ghost'} className="h-7 px-2" onClick={() => setPanelOpen(panelOpen === 'overlay' ? null : 'overlay')} title={t('toolbarOverlay')} data-testid="explorer-overlay-btn">
                            <Layers className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant={pathOpen ? 'secondary' : 'ghost'} className="h-7 px-2" onClick={() => setPathOpen(!pathOpen)} title={t('toolbarPath')} data-testid="explorer-path-btn">
                            <Route className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={runAnomalyDetection} title={t('toolbarAnomaly')} data-testid="explorer-anomaly-btn">
                            <ScanSearch className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant={panelOpen === 'snapshot' ? 'secondary' : 'ghost'} className="h-7 px-2" onClick={() => { refreshSnapshots(); setPanelOpen(panelOpen === 'snapshot' ? null : 'snapshot') }} title={t('toolbarSnapshot')} data-testid="explorer-snapshot-btn">
                            <Camera className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant={panelOpen === 'export' ? 'secondary' : 'ghost'} className="h-7 px-2" onClick={() => setPanelOpen(panelOpen === 'export' ? null : 'export')} title={t('toolbarExport')}>
                            <Download className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant={consoleOpen ? 'secondary' : 'ghost'} className="h-7 px-2" onClick={() => setConsoleOpen(!consoleOpen)} title={t('toolbarConsole')} data-testid="explorer-console-btn">
                            <TerminalSquare className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-red-600 hover:text-red-700" onClick={clear} title={t('toolbarClear')}>
                            <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                        <span className="ml-1 border-l border-gray-200 pl-2 text-[11px] text-gray-500">
                            {mode === 'overview' ? t('modeOverview') : t('modeExplore')} · {nodeCount}N/{edgeCount}E
                        </span>
                        {expanding ? <Loader2 className="ml-1 h-3.5 w-3.5 animate-spin text-gray-400" /> : null}
                    </div>

                    {panelOpen === 'layout' ? (
                        <div className="absolute left-3 top-14 z-20 w-[170px] rounded-xl border border-gray-200 bg-white p-2 shadow-lg" data-testid="explorer-layout-panel">
                            {([['preset', '预设（固化坐标）'], ['force', '力导向 Force'], ['dagre', '层级 Dagre'], ['circular', '环形 Circular'], ['radial', '辐射 Radial'], ['grid', '网格 Grid']] as Array<[ExplorerLayoutMode, string]>).map(([modeKey, label]) => (
                                <button
                                    key={modeKey}
                                    type="button"
                                    onClick={() => { setLayoutMode(modeKey); setPanelOpen(null) }}
                                    className={cn('block w-full rounded-md px-2 py-1.5 text-left text-xs hover:bg-gray-100', layoutMode === modeKey ? 'bg-gray-950 text-white hover:bg-gray-950' : 'text-gray-700')}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    ) : null}

                    {panelOpen === 'filter' ? (
                        <div className="absolute left-3 top-14 z-20 w-[260px] rounded-xl border border-gray-200 bg-white p-3 shadow-lg" data-testid="explorer-filter-panel">
                            <div className="mb-2 flex items-center justify-between">
                                <span className="text-xs font-semibold text-gray-950">类型过滤</span>
                                <span className="flex gap-1 text-[11px]">
                                    {(['dim', 'hide'] as const).map((modeOption) => (
                                        <button
                                            key={modeOption}
                                            type="button"
                                            onClick={() => setFilterMode(modeOption)}
                                            className={cn('rounded-full px-2 py-0.5', filterMode === modeOption ? 'bg-gray-950 text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200')}
                                        >
                                            {modeOption === 'dim' ? '置灰' : '隐藏'}
                                        </button>
                                    ))}
                                </span>
                            </div>
                            <div className="flex flex-wrap gap-1">
                                {(statisticsQuery.data?.nodes_by_type || [])
                                    .filter((item) => item.type !== 'Entity')
                                    .map((item) => (
                                        <button
                                            key={item.type}
                                            type="button"
                                            onClick={() => toggleType(item.type)}
                                            className={cn(
                                                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]',
                                                typeOff[item.type] ? 'border-gray-200 bg-gray-100 text-gray-400 line-through' : 'border-gray-200 bg-white text-gray-700',
                                            )}
                                        >
                                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorForType(item.type), opacity: typeOff[item.type] ? 0.3 : 1 }} />
                                            {item.type}
                                        </button>
                                    ))}
                            </div>
                            <PropFilterEditor filters={propFilters} onChange={setPropFilters} />
                            <p className="mt-2 text-[10px] text-gray-400">置灰保留上下文，隐藏彻底移出画布（含关联边）；属性条件为 AND 组合。</p>
                        </div>
                    ) : null}

                    {panelOpen === 'overlay' ? (
                        <div className="absolute left-3 top-14 z-20 w-[200px] rounded-xl border border-gray-200 bg-white p-2 shadow-lg" data-testid="explorer-overlay-panel">
                            {(Object.keys(OVERLAY_LABELS) as Array<keyof typeof OVERLAY_LABELS>).map((kind) => (
                                <button
                                    key={kind}
                                    type="button"
                                    onClick={() => applyOverlay(kind)}
                                    className={cn('block w-full rounded-md px-2 py-1.5 text-left text-xs hover:bg-gray-100', overlayKind === kind ? 'bg-gray-950 text-white hover:bg-gray-950' : 'text-gray-700')}
                                >
                                    {OVERLAY_LABELS[kind]}
                                </button>
                            ))}
                            <button type="button" onClick={() => applyOverlay('none')} className="mt-1 block w-full rounded-md border-t border-gray-100 px-2 py-1.5 text-left text-xs text-gray-400 hover:bg-gray-100">
                                关闭叠加层
                            </button>
                        </div>
                    ) : null}

                    {panelOpen === 'snapshot' ? (
                        <div className="absolute left-3 top-14 z-20 w-[280px] rounded-xl border border-gray-200 bg-white p-2 shadow-lg" data-testid="explorer-snapshot-panel">
                            <div className="flex items-center gap-1.5 border-b border-gray-100 pb-2">
                                <Button type="button" size="sm" className="h-7 flex-1 text-xs" onClick={handleSaveSnapshot}>保存当前画布</Button>
                                <label className="flex h-7 cursor-pointer items-center rounded-md border border-gray-200 px-2 text-[11px] text-gray-600 hover:bg-gray-100">
                                    导入 JSON
                                    <input type="file" accept="application/json" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) importSnapshotFile(file); event.target.value = '' }} />
                                </label>
                            </div>
                            <div className="max-h-[240px] overflow-y-auto pt-1.5">
                                {snapshots.length === 0 ? (
                                    <p className="px-2 py-4 text-center text-[11px] text-gray-400">暂无快照。</p>
                                ) : (
                                    snapshots.map((snapshot) => (
                                        <div key={snapshot.id} className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] hover:bg-gray-50">
                                            <button type="button" className="min-w-0 flex-1 truncate text-left text-gray-700 hover:text-gray-950" onClick={() => restoreSnapshot(snapshot)} title="恢复到画布">
                                                {snapshot.name}
                                                <span className="ml-1 text-[10px] text-gray-400">{Object.keys(snapshot.nodes).length}N</span>
                                            </button>
                                            <button type="button" className="text-gray-400 hover:text-gray-700" onClick={() => exportSnapshotJSON(snapshot)} title="导出 JSON">↓</button>
                                            <button type="button" className="text-gray-400 hover:text-red-600" onClick={() => { deleteSnapshot(snapshot.id); refreshSnapshots() }} title="删除">×</button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    ) : null}

                    {panelOpen === 'export' ? (
                        <div className="absolute left-3 top-14 z-20 w-[160px] rounded-xl border border-gray-200 bg-white p-2 shadow-lg">
                            <button type="button" onClick={exportPNG} className="block w-full rounded-md px-2 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-100">导出 PNG</button>
                            <button type="button" onClick={exportCSV} className="block w-full rounded-md px-2 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-100">导出 CSV（点/边）</button>
                        </div>
                    ) : null}

                    {pathOpen ? (
                        <PathFinderDialog projectId={projectId} from={pathFrom} to={pathTo} onClose={() => setPathOpen(false)} onMergePath={mergePath} />
                    ) : null}

                    {consoleOpen ? (
                        <ConsoleDrawer projectId={projectId} onClose={() => setConsoleOpen(false)} onMergeElements={mergePath} onMergeGraph={mergeGraphData} />
                    ) : null}

                    {notice ? (
                        <div className="absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 shadow-sm" data-testid="explorer-notice">
                            {notice}
                        </div>
                    ) : null}

                    {communitiesQuery.isLoading && nodeCount === 0 ? (
                        <div className="flex h-full items-center justify-center">
                            <div className="flex items-center gap-2 text-sm text-gray-500">
                                <Loader2 className="h-4 w-4 animate-spin" /> {t('loadingOverview')}
                            </div>
                        </div>
                    ) : (
                        <ExplorerCanvas apiRef={canvasApi} onNodeDoubleClick={handleNodeDoubleClick} onNodeContextMenu={(id, x, y) => setMenu({ nodeId: id, x, y })} />
                    )}

                    {menu ? <ContextMenu x={menu.x} y={menu.y} items={buildMenuItems(menu.nodeId)} onClose={() => setMenu(null)} /> : null}
                </section>

                <InspectorPanel projectId={projectId} selectedNode={selectedNode} onDrill={drillCommunity} />
            </div>
        </div>
    )
}

function LeftRail({ projectId, onSeed }: { projectId: string; onSeed: (node: GraphNode) => void }) {
    const t = useTranslations('graph')
    const [selectedType, setSelectedType] = useState('')
    const [page, setPage] = useState(1)
    const [search, setSearch] = useState('')
    const [debounced, setDebounced] = useState('')

    useEffect(() => {
        const timer = window.setTimeout(() => setDebounced(search.trim()), 300)
        return () => window.clearTimeout(timer)
    }, [search])

    const schemaQuery = useQuery({
        queryKey: ['explorer-schema', projectId],
        queryFn: () => api.graph.schema(projectId),
    })
    const summaryQuery = useQuery({
        queryKey: ['explorer-catalog-summary', projectId],
        queryFn: () => api.graph.catalogSummary(projectId),
    })

    const activeType = selectedType || summaryQuery.data?.counts[0]?.type || ''
    const searching = debounced.length >= 2

    const searchQuery = useQuery({
        queryKey: ['explorer-search', projectId, debounced],
        queryFn: () => api.graph.searchEntities(projectId, { q: debounced, limit: 20 }),
        enabled: searching,
    })
    const entitiesQuery = useQuery({
        queryKey: ['explorer-entities', projectId, activeType, page],
        queryFn: () => api.graph.catalogEntities(projectId, { type: activeType, page, page_size: PAGE_SIZE }),
        enabled: !!activeType && !searching,
    })

    useEffect(() => {
        setPage(1)
    }, [activeType])

    const labels = useMemo(
        () => (schemaQuery.data?.labels || []).filter((label) => label.name !== 'Entity'),
        [schemaQuery.data?.labels],
    )
    const relationTypes = schemaQuery.data?.relationship_types || []
    const totalPages = Math.max(1, Math.ceil((entitiesQuery.data?.total || 0) / PAGE_SIZE))

    return (
        <aside className="flex min-h-0 flex-col overflow-hidden border-r border-gray-200 bg-gray-50/80">
            {/* Schema 面板：零查询冷启动入口 */}
            <div className="border-b border-gray-200 bg-white px-3 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Schema</p>
                {schemaQuery.isLoading ? (
                    <Skeleton className="mt-2 h-16 rounded-lg" />
                ) : schemaQuery.isError ? (
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-dashed border-gray-200 px-2.5 py-2">
                        <p className="text-[11px] text-gray-400">{t('schemaLoadFailed')}</p>
                        <button
                            type="button"
                            onClick={() => schemaQuery.refetch()}
                            className="text-[11px] font-medium text-gray-600 underline-offset-2 hover:text-gray-950 hover:underline"
                        >
                            {t('schemaRetry')}
                        </button>
                    </div>
                ) : labels.length === 0 && relationTypes.length === 0 ? (
                    <p className="mt-2 rounded-lg border border-dashed border-gray-200 px-2.5 py-2 text-[11px] text-gray-400">
                        {t('schemaEmpty')}
                    </p>
                ) : (
                    <>
                        <div className="mt-2 flex flex-wrap gap-1">
                            {labels.map((label) => (
                                <button
                                    key={label.name}
                                    type="button"
                                    onClick={() => setSelectedType(label.name)}
                                    className={cn(
                                        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-colors',
                                        activeType === label.name
                                            ? 'border-gray-950 bg-gray-950 text-white'
                                            : 'border-gray-200 bg-white text-gray-600 hover:border-gray-400',
                                    )}
                                    data-testid={`schema-label-${label.name}`}
                                >
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorForType(label.name) }} />
                                    {label.name}
                                    <span className="font-mono text-[10px] text-current opacity-60">{label.count.toLocaleString()}</span>
                                </button>
                            ))}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">
                            {relationTypes.map((relation) => (
                                <span key={relation.name} className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500">
                                    {relation.name} {relation.count}
                                </span>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* 实体目录 + 搜索 */}
            <div className="border-b border-gray-200 bg-white px-3 py-2">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        className="h-8 rounded-lg border-gray-200 bg-gray-50 pl-8 text-xs"
                        placeholder={t('searchPlaceholder')}
                        data-testid="explorer-search-input"
                    />
                </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
                {searching ? (
                    searchQuery.isLoading ? (
                        <RailSkeleton />
                    ) : (searchQuery.data?.items || []).length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-gray-500">{t('noMatches')}</p>
                    ) : (
                        (searchQuery.data?.items || []).map((item) => (
                            <RailRow
                                key={item.element_id}
                                name={item.name}
                                sub={item.qualified_name || item.file}
                                type={item.type}
                                onSeed={() => onSeed(seedNodeFromSearch(item))}
                            />
                        ))
                    )
                ) : entitiesQuery.isLoading ? (
                    <RailSkeleton />
                ) : (
                    <>
                        {(entitiesQuery.data?.items || []).map((entity) => (
                            <RailRow
                                key={entity.element_id}
                                name={entity.name}
                                sub={entity.qualified_name || entity.file}
                                type={activeType}
                                onSeed={() => onSeed(seedNodeFromCatalog(entity, activeType))}
                            />
                        ))}
                        {(entitiesQuery.data?.total || 0) > PAGE_SIZE ? (
                            <div className="flex items-center justify-between px-3 py-2 text-[11px] text-gray-500">
                                <span>
                                    {page}/{totalPages}
                                </span>
                                <span className="flex gap-1">
                                    <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px]" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                                        {t('prevPage')}
                                    </Button>
                                    <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px]" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>
                                        {t('nextPage')}
                                    </Button>
                                </span>
                            </div>
                        ) : null}
                    </>
                )}
            </div>
        </aside>
    )
}

function RailSkeleton() {
    return (
        <div className="space-y-1 p-2">
            {Array.from({ length: 10 }).map((_, index) => (
                <Skeleton key={index} className="h-10 rounded-lg" />
            ))}
        </div>
    )
}

function RailRow({ name, sub, type, onSeed }: { name: string; sub?: string; type: string; onSeed: () => void }) {
    const hint = useTranslations('graph')('seedHint')
    return (
        <button
            type="button"
            onClick={onSeed}
            className="flex w-full items-center gap-2 border-b border-gray-100 bg-white px-3 py-2 text-left transition-colors hover:bg-gray-50"
            title={hint}
        >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colorForType(type) }} />
            <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-gray-950">{name}</span>
                {sub ? <span className="block truncate text-[11px] text-gray-500">{sub}</span> : null}
            </span>
            <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500">{type}</span>
        </button>
    )
}

function InspectorPanel({ projectId, selectedNode, onDrill }: { projectId: string; selectedNode: ReturnType<typeof useExplorerStore.getState>['nodes'][string] | null; onDrill: (id: string) => void }) {
    const t = useTranslations('graph')
    const isEntity = selectedNode?.kind === 'entity'
    const relationsQuery = useQuery({
        queryKey: ['explorer-relations', projectId, selectedNode?.id],
        queryFn: () => api.graph.entityRelations(projectId, selectedNode!.id),
        enabled: !!selectedNode && isEntity,
    })

    const raw = selectedNode?.raw
    const qualifiedName = typeof raw?.properties?.qualified_name === 'string' ? raw.properties.qualified_name : ''
    const file = typeof raw?.properties?.file === 'string' ? raw.properties.file : ''
    const startLine = typeof raw?.properties?.start_line === 'number' ? raw.properties.start_line : 0

    return (
        <aside className="hidden min-h-0 shrink-0 flex-col border-l border-gray-200 bg-gray-50/80 xl:flex">
            <div className="border-b border-gray-200 bg-white px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{t('inspectorHeading')}</p>
                <h3 className="mt-1 truncate text-sm font-semibold text-gray-950">{selectedNode?.label || t('inspectorEmptyTitle')}</h3>
                {selectedNode ? (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-600">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: selectedNode.color }} />
                        {selectedNode.type}
                    </span>
                ) : null}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {!selectedNode ? (
                    <div className="flex flex-col items-center rounded-lg border border-dashed border-gray-200 bg-white px-4 py-10 text-center">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-100 text-gray-400">
                            <ScanSearch className="h-4 w-4" />
                        </span>
                        <p className="mt-3 max-w-[200px] text-xs leading-5 text-gray-500">{t('inspectorEmptyBody')}</p>
                    </div>
                ) : selectedNode.kind === 'community' ? (
                    <div className="rounded-lg border border-gray-200 bg-white p-3 text-xs text-gray-600">
                        <p>社区 {selectedNode.label}</p>
                        <p className="mt-1">{t('communityWeight', { count: selectedNode.nodeCount?.toLocaleString() ?? '—' })}</p>
                        <Button type="button" size="sm" className="mt-3 h-7 w-full text-xs" onClick={() => onDrill(selectedNode.id)} data-testid="inspector-drill-btn">
                            {t('communityDrill')}
                        </Button>
                        <p className="mt-2 text-[11px] text-gray-400">{t('communityDrillHint')}</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {qualifiedName ? (
                            <div className="rounded-lg border border-gray-200 bg-white p-3">
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">Qualified Name</p>
                                <p className="mt-1 break-all font-mono text-[11px] text-gray-700">{qualifiedName}</p>
                            </div>
                        ) : null}
                        {file ? (
                            <Link
                                href={`/codesets/${projectId}/files?path=${encodeURIComponent(file)}${startLine ? `&line=${startLine}` : ''}`}
                                className="inline-flex max-w-full items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] text-gray-600 hover:bg-gray-100 hover:text-gray-950"
                            >
                                <ExternalLink className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                    {file}
                                    {startLine ? `:${startLine}` : ''}
                                </span>
                            </Link>
                        ) : null}
                        <div>
                            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-gray-400">{t('inspectorRelations')}</p>
                            {relationsQuery.isLoading ? (
                                <div className="space-y-2">
                                    {Array.from({ length: 5 }).map((_, index) => (
                                        <Skeleton key={index} className="h-12 rounded-lg" />
                                    ))}
                                </div>
                            ) : (relationsQuery.data?.relations || []).length === 0 ? (
                                <p className="rounded-lg border border-dashed border-gray-200 bg-white px-3 py-6 text-center text-xs text-gray-500">{t('inspectorNoRelations')}</p>
                            ) : (
                                <div className="space-y-2">
                                    {(relationsQuery.data?.relations || []).map((relation) => (
                                        <div key={`${relation.relation_type}-${relation.target_element_id}-${relation.direction}`} className="rounded-lg border border-gray-200 bg-white p-2.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">{relation.relation_type}</span>
                                                <span className="text-[10px] text-gray-400">{relation.direction}</span>
                                            </div>
                                            <p className="mt-1.5 truncate text-xs font-semibold text-gray-950">{relation.target_name}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </aside>
    )
}


// 属性条件过滤编辑器：字段 × 操作符 × 值 的 AND 管道（Nebula Vertex Filter 范式）。
function PropFilterEditor({ filters, onChange }: { filters: ExplorerPropFilter[]; onChange: (filters: ExplorerPropFilter[]) => void }) {
    const [draft, setDraft] = useState<ExplorerPropFilter>({ field: 'complexity', op: '>', value: '' })
    return (
        <div className="mt-2 border-t border-gray-100 pt-2" data-testid="explorer-prop-filter">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-400">属性条件</p>
            {filters.map((filter, index) => (
                <div key={index} className="mb-1 flex items-center gap-1 text-[11px] text-gray-700">
                    <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono">{filter.field} {filter.op} {filter.value}</span>
                    <button type="button" className="text-gray-400 hover:text-red-600" onClick={() => onChange(filters.filter((_, filterIndex) => filterIndex !== index))}>×</button>
                </div>
            ))}
            <div className="flex items-center gap-1">
                <select value={draft.field} onChange={(event) => setDraft({ ...draft, field: event.target.value as ExplorerPropFilter['field'] })} className="h-6 rounded border border-gray-200 bg-gray-50 px-1 text-[11px]">
                    {['complexity', 'line_count', 'name', 'file', 'qualified_name'].map((field) => <option key={field} value={field}>{field}</option>)}
                </select>
                <select value={draft.op} onChange={(event) => setDraft({ ...draft, op: event.target.value as ExplorerPropFilter['op'] })} className="h-6 rounded border border-gray-200 bg-gray-50 px-1 text-[11px]">
                    {['>', '>=', '<', '<=', '=', 'contains'].map((op) => <option key={op} value={op}>{op}</option>)}
                </select>
                <input value={draft.value} onChange={(event) => setDraft({ ...draft, value: event.target.value })} placeholder="值" className="h-6 w-16 rounded border border-gray-200 bg-white px-1.5 text-[11px]" />
                <button
                    type="button"
                    className="h-6 rounded border border-gray-200 px-1.5 text-[11px] text-gray-600 hover:bg-gray-100"
                    onClick={() => { if (draft.value.trim()) { onChange([...filters, { ...draft, value: draft.value.trim() }]); setDraft({ ...draft, value: '' }) } }}
                >
                    加
                </button>
            </div>
        </div>
    )
}
