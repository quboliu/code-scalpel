'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Boxes, ExternalLink, Filter, Layers, Link2, Loader2, Maximize2, RotateCcw, RotateCw, Route, Search, Trash2, Waypoints } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type CatalogEntity, type GraphNode, type GraphSearchItem } from '@/lib/api'
import { cn } from '@/lib/utils'

import { ContextMenu, type ContextMenuItem } from './components/ContextMenu'
import { ExplorerCanvas } from './components/ExplorerCanvas'
import { PathFinderDialog, type PathSlot } from './components/PathFinderDialog'
import { colorForType } from './lib/g6Config'
import { OVERLAY_LABELS, fetchOverlayData } from './lib/overlays'
import { useExplorerStore, type ExplorerOverlayKind } from './lib/explorerStore'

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
    const [panelOpen, setPanelOpen] = useState<'filter' | 'overlay' | null>(null)

    const typeOff = useExplorerStore((state) => state.typeOff)
    const filterMode = useExplorerStore((state) => state.filterMode)
    const overlayKind = useExplorerStore((state) => state.overlayKind)
    const toggleType = useExplorerStore((state) => state.toggleType)
    const setFilterMode = useExplorerStore((state) => state.setFilterMode)
    const setOverlay = useExplorerStore((state) => state.setOverlay)
    const removeNodes = useExplorerStore((state) => state.removeNodes)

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

    // 种子上图：总览模式先清空，再放种子。
    const seedEntity = (node: GraphNode) => {
        const state = useExplorerStore.getState()
        if (state.mode === 'overview') state.clear()
        addEntities([{ ...node, layout_x: jitter(), layout_y: jitter() }], [])
        useExplorerStore.getState().select(node.id)
        requestFit()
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
                        <h1 className="truncate text-sm font-semibold text-gray-950">Graph Explorer</h1>
                        {statisticsQuery.data ? (
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                                {statisticsQuery.data.total_nodes.toLocaleString()} nodes · {statisticsQuery.data.total_edges.toLocaleString()} edges
                            </span>
                        ) : null}
                    </div>
                    <p className="mt-1 text-xs text-gray-500">从社区总览或搜索种子出发，逐步拓展探索项目图谱。</p>
                </div>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-[260px_minmax(0,1fr)] overflow-hidden xl:grid-cols-[260px_minmax(0,1fr)_320px]">
                <LeftRail projectId={projectId} onSeed={seedEntity} />

                <section className="relative min-h-0 min-w-0 overflow-hidden bg-white">
                    <div className="absolute left-3 top-3 z-10 flex items-center gap-1 rounded-lg border border-gray-200 bg-white/95 p-1 shadow-sm">
                        <Button type="button" size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={backToOverview} data-testid="explorer-overview-btn">
                            <Waypoints className="h-3.5 w-3.5" /> 总览
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={requestFit} title="适应画布">
                            <Maximize2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={undo} title="撤销">
                            <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={redo} title="重做">
                            <RotateCw className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={completeEdges} title="补全一度边">
                            <Link2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant={panelOpen === 'filter' ? 'secondary' : 'ghost'} className="h-7 px-2" onClick={() => setPanelOpen(panelOpen === 'filter' ? null : 'filter')} title="类型过滤" data-testid="explorer-filter-btn">
                            <Filter className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant={panelOpen === 'overlay' ? 'secondary' : 'ghost'} className="h-7 px-2" onClick={() => setPanelOpen(panelOpen === 'overlay' ? null : 'overlay')} title="洞察叠加" data-testid="explorer-overlay-btn">
                            <Layers className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant={pathOpen ? 'secondary' : 'ghost'} className="h-7 px-2" onClick={() => setPathOpen(!pathOpen)} title="路径查找" data-testid="explorer-path-btn">
                            <Route className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-red-600 hover:text-red-700" onClick={clear} title="清空画布">
                            <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                        <span className="ml-1 border-l border-gray-200 pl-2 text-[11px] text-gray-500">
                            {mode === 'overview' ? '社区总览' : '探索'} · {nodeCount}N/{edgeCount}E
                        </span>
                        {expanding ? <Loader2 className="ml-1 h-3.5 w-3.5 animate-spin text-gray-400" /> : null}
                    </div>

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
                            <p className="mt-2 text-[10px] text-gray-400">置灰保留上下文，隐藏彻底移出画布（含关联边）。</p>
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

                    {pathOpen ? (
                        <PathFinderDialog projectId={projectId} from={pathFrom} to={pathTo} onClose={() => setPathOpen(false)} onMergePath={mergePath} />
                    ) : null}

                    {notice ? (
                        <div className="absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 shadow-sm" data-testid="explorer-notice">
                            {notice}
                        </div>
                    ) : null}

                    {communitiesQuery.isLoading && nodeCount === 0 ? (
                        <div className="flex h-full items-center justify-center">
                            <div className="flex items-center gap-2 text-sm text-gray-500">
                                <Loader2 className="h-4 w-4 animate-spin" /> 加载社区总览…
                            </div>
                        </div>
                    ) : (
                        <ExplorerCanvas onNodeDoubleClick={handleNodeDoubleClick} onNodeContextMenu={(id, x, y) => setMenu({ nodeId: id, x, y })} />
                    )}

                    {menu ? <ContextMenu x={menu.x} y={menu.y} items={buildMenuItems(menu.nodeId)} onClose={() => setMenu(null)} /> : null}
                </section>

                <InspectorPanel projectId={projectId} selectedNode={selectedNode} onDrill={drillCommunity} />
            </div>
        </div>
    )
}

function LeftRail({ projectId, onSeed }: { projectId: string; onSeed: (node: GraphNode) => void }) {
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
                        placeholder="全文搜索实体（≥2 字符）"
                        data-testid="explorer-search-input"
                    />
                </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
                {searching ? (
                    searchQuery.isLoading ? (
                        <RailSkeleton />
                    ) : (searchQuery.data?.items || []).length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-gray-500">没有匹配的实体。</p>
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
                                        上一页
                                    </Button>
                                    <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px]" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>
                                        下一页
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
    return (
        <button
            type="button"
            onClick={onSeed}
            className="flex w-full items-center gap-2 border-b border-gray-100 bg-white px-3 py-2 text-left transition-colors hover:bg-gray-50"
            title="点击上图为种子"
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
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Inspector</p>
                <h3 className="mt-1 truncate text-sm font-semibold text-gray-950">{selectedNode?.label || '未选中节点'}</h3>
                {selectedNode ? (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-600">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: selectedNode.color }} />
                        {selectedNode.type}
                    </span>
                ) : null}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {!selectedNode ? (
                    <div className="rounded-lg border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-xs leading-5 text-gray-500">
                        点击画布节点查看属性与关系；双击节点拓展邻居。
                    </div>
                ) : selectedNode.kind === 'community' ? (
                    <div className="rounded-lg border border-gray-200 bg-white p-3 text-xs text-gray-600">
                        <p>社区 {selectedNode.label}</p>
                        <p className="mt-1">规模权重：{selectedNode.nodeCount?.toLocaleString() ?? '—'}</p>
                        <Button type="button" size="sm" className="mt-3 h-7 w-full text-xs" onClick={() => onDrill(selectedNode.id)} data-testid="inspector-drill-btn">
                            展开成员（top-degree）
                        </Button>
                        <p className="mt-2 text-[11px] text-gray-400">或直接双击画布上的社区节点。</p>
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
                            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-gray-400">Relations</p>
                            {relationsQuery.isLoading ? (
                                <div className="space-y-2">
                                    {Array.from({ length: 5 }).map((_, index) => (
                                        <Skeleton key={index} className="h-12 rounded-lg" />
                                    ))}
                                </div>
                            ) : (relationsQuery.data?.relations || []).length === 0 ? (
                                <p className="rounded-lg border border-dashed border-gray-200 bg-white px-3 py-6 text-center text-xs text-gray-500">暂无关系数据。</p>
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
