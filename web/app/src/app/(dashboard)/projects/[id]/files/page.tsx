'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
    ChevronDown,
    ChevronRight,
    ChevronUp,
    Code2,
    FileCode2,
    FileText,
    Folder,
    FolderOpen,
    GitBranch,
    Moon,
    PanelLeftClose,
    PanelLeftOpen,
    RotateCcw,
    Search,
    Sun,
    Table2,
} from 'lucide-react'
import { api, type FileNode, type FileGraphResponse, type FileGraphNode as FGNode, type FileGraphEdge as FGEdge } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'

// ─── Utility functions ───────────────────────────────────────────────

function nodeMatchesFilter(node: FileNode, filter: string): boolean {
    if (!filter) return true
    const target = filter.toLowerCase()
    if (node.name.toLowerCase().includes(target)) return true
    if (node.children && node.children.length > 0) {
        return node.children.some((child) => nodeMatchesFilter(child, filter))
    }
    return false
}

function findFirstBrowsableFile(node: FileNode | null): string | null {
    if (!node) return null
    if (node.type === 'file') return node.path
    for (const child of node.children || []) {
        const found = findFirstBrowsableFile(child)
        if (found) return found
    }
    return null
}

function collectAncestorPaths(filePath: string | null): string[] {
    if (!filePath) return []
    const parts = filePath.split('/').filter(Boolean)
    const ancestors: string[] = []
    let current = ''
    for (let index = 0; index < parts.length - 1; index += 1) {
        current = current ? `${current}/${parts[index]}` : parts[index]
        ancestors.push(current)
    }
    return ancestors
}

function collectAllFilePaths(node: FileNode | null, result: Set<string>): void {
    if (!node) return
    if (node.type === 'file' && node.path) result.add(node.path)
    for (const child of node.children || []) {
        collectAllFilePaths(child, result)
    }
}

function resolveRelativePath(absolutePath: string, knownPaths: Set<string>): string | null {
    if (!absolutePath) return null
    const p = absolutePath.replace(/^\/+/, '')
    if (knownPaths.has(p)) return p
    const segments = p.split('/')
    for (let i = 1; i < segments.length; i++) {
        const candidate = segments.slice(i).join('/')
        if (knownPaths.has(candidate)) return candidate
    }
    return null
}

function countVisibleNodes(node: FileNode | null): number {
    if (!node) return 0
    return 1 + (node.children || []).reduce((sum, child) => sum + countVisibleNodes(child), 0)
}

function humanizeBytes(size: number): string {
    if (!Number.isFinite(size) || size < 1024) return `${size} B`
    const units = ['KB', 'MB', 'GB']
    let value = size
    let unitIndex = -1
    while (value >= 1024 && unitIndex < units.length - 1) {
        value /= 1024
        unitIndex += 1
    }
    return `${value.toFixed(value >= 10 || unitIndex === 0 ? 1 : 2)} ${units[unitIndex]}`
}

function splitLines(content: string): string[] {
    if (!content) return []
    const normalized = content.replace(/\r\n/g, '\n')
    const lines = normalized.split('\n')
    if (normalized.endsWith('\n')) {
        lines.pop()
    }
    return lines
}

function extensionTone(extension: string): string {
    switch (extension) {
        case '.go': return 'bg-cyan-100 text-cyan-800'
        case '.ts': case '.tsx': return 'bg-sky-100 text-sky-800'
        case '.js': case '.jsx': return 'bg-amber-100 text-amber-800'
        case '.java': return 'bg-orange-100 text-orange-800'
        case '.rs': return 'bg-stone-200 text-stone-800'
        case '.py': return 'bg-indigo-100 text-indigo-800'
        case '.md': return 'bg-emerald-100 text-emerald-800'
        default: return 'bg-slate-100 text-slate-700'
    }
}

// ─── Style constants ─────────────────────────────────────────────────

type CodeTheme = 'dark' | 'light'
type ViewMode = 'code' | 'analysis'

const NODE_STYLES: Record<string, { color: string; label: string }> = {
    Package:   { color: '#7c3aed', label: 'Package' },
    File:      { color: '#64748b', label: 'File' },
    Class:     { color: '#2563eb', label: 'Class' },
    Struct:    { color: '#0891b2', label: 'Struct' },
    Interface: { color: '#8b5cf6', label: 'Interface' },
    Function:  { color: '#22c55e', label: 'Function' },
    Method:    { color: '#16a34a', label: 'Method' },
    Variable:  { color: '#d97706', label: 'Variable' },
    Constant:  { color: '#ea580c', label: 'Constant' },
    TypeAlias: { color: '#6366f1', label: 'TypeAlias' },
    Field:     { color: '#f59e0b', label: 'Field' },
}
const DEFAULT_NODE_STYLE = { color: '#94a3b8', label: 'Entity' }

const EDGE_STYLES: Record<string, { color: string; dash?: number[] }> = {
    CALLS:      { color: '#94a3b8' },
    CONTAINS:   { color: '#7c3aed', dash: [6, 3] },
    DEFINES:    { color: '#0891b2', dash: [4, 4] },
    IMPORTS:    { color: '#f59e0b', dash: [8, 4] },
    IMPLEMENTS: { color: '#22c55e', dash: [3, 3] },
    EMBEDS:     { color: '#ea580c', dash: [5, 5] },
    REFERENCES: { color: '#6366f1', dash: [2, 2] },
}

const MAX_DEFAULT_EXTERNAL = 20

/** Compute default visible node IDs: all internal + top N external by edge count */
function computeDefaultVisible(nodes: FGNode[], edges: FGEdge[]): Set<string> {
    const ids = new Set<string>()
    const internalIds: string[] = []
    const externalIds: string[] = []
    for (const n of nodes) {
        if (n.internal) { ids.add(n.id); internalIds.push(n.id) }
        else externalIds.push(n.id)
    }
    if (externalIds.length <= MAX_DEFAULT_EXTERNAL) {
        externalIds.forEach(id => ids.add(id))
    } else {
        const degreeMap = new Map<string, number>()
        for (const e of edges) {
            degreeMap.set(e.source, (degreeMap.get(e.source) || 0) + 1)
            degreeMap.set(e.target, (degreeMap.get(e.target) || 0) + 1)
        }
        externalIds
            .sort((a, b) => (degreeMap.get(b) || 0) - (degreeMap.get(a) || 0))
            .slice(0, MAX_DEFAULT_EXTERNAL)
            .forEach(id => ids.add(id))
    }
    return ids
}

// ─── FileGraphView ───────────────────────────────────────────────────

function FileGraphView({
    allNodes,
    allEdges,
    visibleNodeIds,
    locale,
    onNodeClick,
}: {
    allNodes: FGNode[]
    allEdges: FGEdge[]
    visibleNodeIds: Set<string>
    locale: string
    onNodeClick?: (node: FGNode) => void
}) {
    const containerRef = useRef<HTMLDivElement>(null)
    const graphRef = useRef<any>(null)

    const renderNodes = useMemo(() => allNodes.filter(n => visibleNodeIds.has(n.id)), [allNodes, visibleNodeIds])
    const renderEdges = useMemo(() => allEdges.filter(e => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)), [allEdges, visibleNodeIds])

    useEffect(() => {
        if (!containerRef.current || !renderNodes.length) return

        let mounted = true
        const init = async () => {
            const { Graph } = await import('@antv/g6')
            if (!mounted || !containerRef.current) return

            if (graphRef.current) {
                try { graphRef.current.destroy() } catch (_) {}
                graphRef.current = null
            }

            const width = containerRef.current.clientWidth || 800
            const height = containerRef.current.clientHeight || 400

            const nodes = renderNodes.map((n) => {
                const style = NODE_STYLES[n.type] || DEFAULT_NODE_STYLE
                const isInternal = n.internal
                return {
                    id: n.id,
                    data: { ...n },
                    style: {
                        fill: style.color,
                        fillOpacity: isInternal ? 1 : 0.4,
                        stroke: isInternal ? '#fff' : style.color,
                        lineWidth: isInternal ? 2 : 1.5,
                        lineDash: isInternal ? undefined : [4, 3],
                        size: isInternal ? 28 : 22,
                        labelText: n.name.length > 18 ? n.name.slice(0, 16) + '\u2026' : n.name,
                    },
                }
            })

            const edges = renderEdges.map((e, i) => {
                const edgeStyle = EDGE_STYLES[e.type] || { color: '#d1d5db' }
                const srcNode = allNodes.find(nd => nd.id === e.source)
                const tgtNode = allNodes.find(nd => nd.id === e.target)
                const isCross = srcNode?.internal !== tgtNode?.internal
                return {
                    id: `e-${i}`,
                    source: e.source,
                    target: e.target,
                    data: { type: e.type },
                    style: {
                        stroke: edgeStyle.color,
                        lineDash: isCross ? [6, 4] : edgeStyle.dash,
                        lineWidth: isCross ? 1.5 : 1,
                    },
                }
            })

            const graph = new Graph({
                container: containerRef.current,
                width,
                height,
                autoFit: 'view',
                padding: 30,
                behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
                layout: {
                    type: 'antv-dagre',
                    rankdir: 'TB',
                    nodesep: 35,
                    ranksep: 55,
                    preventOverlap: true,
                },
                node: {
                    style: {
                        size: (d: any) => d.style?.size || 28,
                        fill: (d: any) => d.style?.fill || '#94a3b8',
                        fillOpacity: (d: any) => d.style?.fillOpacity ?? 1,
                        stroke: (d: any) => d.style?.stroke || '#fff',
                        lineWidth: (d: any) => d.style?.lineWidth || 2,
                        lineDash: (d: any) => d.style?.lineDash,
                        labelText: (d: any) => d.style?.labelText || '',
                        labelPlacement: 'bottom',
                        labelFontSize: 9,
                        labelFill: '#374151',
                    },
                    state: {
                        selected: { stroke: '#f59e0b', lineWidth: 3, shadowColor: '#f59e0b', shadowBlur: 12 },
                    },
                },
                edge: {
                    style: {
                        stroke: (d: any) => d.style?.stroke || '#d1d5db',
                        lineWidth: (d: any) => d.style?.lineWidth || 1,
                        lineDash: (d: any) => d.style?.lineDash,
                        endArrow: true,
                    },
                },
            })

            graph.on('node:click', (e: any) => {
                const nodeId = e?.target?.id
                if (!nodeId) return
                const found = allNodes.find(n => n.id === nodeId)
                if (found) onNodeClick?.(found)
                try {
                    renderNodes.forEach(n => { try { graph.setElementState(n.id, []) } catch (_) {} })
                    graph.setElementState(nodeId, ['selected'])
                } catch (_) {}
            })

            graph.on('canvas:click', () => {
                onNodeClick?.(null as any)
                renderNodes.forEach(n => { try { graph.setElementState(n.id, []) } catch (_) {} })
            })

            graph.setData({ nodes, edges })
            graph.render()
            graphRef.current = graph

            setTimeout(() => {
                if (graph && typeof graph.stopLayout === 'function') graph.stopLayout()
            }, 2000)
        }

        init()

        return () => {
            mounted = false
            if (graphRef.current) {
                try { graphRef.current.destroy() } catch (_) {}
                graphRef.current = null
            }
        }
    }, [renderNodes, renderEdges, allNodes, locale, onNodeClick])

    useEffect(() => {
        const handleResize = () => {
            if (!containerRef.current || !graphRef.current) return
            graphRef.current.setSize([containerRef.current.clientWidth, containerRef.current.clientHeight])
        }
        window.addEventListener('resize', handleResize)
        return () => window.removeEventListener('resize', handleResize)
    }, [])

    const visibleTypes = useMemo(() => {
        const types = new Set<string>()
        renderNodes.forEach(n => types.add(n.type))
        return Array.from(types).sort()
    }, [renderNodes])

    if (!renderNodes.length) {
        return (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                {locale === 'zh' ? '没有选中任何节点。请在下方表格中勾选。' : 'No nodes selected. Check nodes in the table below.'}
            </div>
        )
    }

    return (
        <div className="flex h-full flex-col">
            {/* Legend bar */}
            <div className="shrink-0 flex flex-wrap items-center gap-2 border-b bg-muted/30 px-3 py-1.5">
                <span className="text-[10px] font-medium text-muted-foreground">
                    {locale === 'zh' ? '图例' : 'Legend'}:
                </span>
                {visibleTypes.map(type => {
                    const s = NODE_STYLES[type] || DEFAULT_NODE_STYLE
                    return (
                        <span key={type} className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                            {s.label}
                        </span>
                    )
                })}
                <span className="mx-0.5 text-muted-foreground/40">|</span>
                <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                    <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-blue-500 bg-blue-500" />
                    {locale === 'zh' ? '内部' : 'Internal'}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                    <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-dashed border-slate-400 bg-slate-400/40" />
                    {locale === 'zh' ? '外部' : 'External'}
                </span>
                <span className="ml-auto text-[10px] text-muted-foreground">
                    {renderNodes.length} / {allNodes.length} {locale === 'zh' ? '节点' : 'nodes'} · {renderEdges.length} {locale === 'zh' ? '边' : 'edges'}
                </span>
            </div>
            <div className="relative min-h-0 flex-1">
                <div ref={containerRef} className="h-full w-full" />
            </div>
        </div>
    )
}

// ─── NodeTable ───────────────────────────────────────────────────────

function NodeTable({
    nodes,
    visibleNodeIds,
    selectedNodeId,
    tableFilter,
    locale,
    onToggle,
    onSelectAll,
    onClearAll,
    onRowClick,
}: {
    nodes: FGNode[]
    visibleNodeIds: Set<string>
    selectedNodeId: string | null
    tableFilter: string
    locale: string
    onToggle: (id: string) => void
    onSelectAll: () => void
    onClearAll: () => void
    onRowClick: (node: FGNode) => void
}) {
    const scrollRef = useRef<HTMLDivElement>(null)
    const filtered = useMemo(() => {
        if (!tableFilter) return nodes
        const t = tableFilter.toLowerCase()
        return nodes.filter(n => n.name.toLowerCase().includes(t) || n.type.toLowerCase().includes(t) || n.qualified_name.toLowerCase().includes(t))
    }, [nodes, tableFilter])

    const checkedCount = useMemo(() => filtered.filter(n => visibleNodeIds.has(n.id)).length, [filtered, visibleNodeIds])

    // Scroll selected row into view
    useEffect(() => {
        if (!selectedNodeId || !scrollRef.current) return
        const row = scrollRef.current.querySelector(`[data-node-id="${selectedNodeId}"]`)
        if (row) row.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, [selectedNodeId])

    return (
        <div className="flex h-full flex-col">
            {/* Toolbar */}
            <div className="shrink-0 flex items-center gap-2 border-b px-3 py-1.5">
                <span className="text-[10px] text-muted-foreground">
                    {checkedCount}/{filtered.length} {locale === 'zh' ? '已选' : 'selected'}
                </span>
                <button type="button" onClick={onSelectAll} className="text-[10px] text-primary hover:underline">
                    {locale === 'zh' ? '全选' : 'All'}
                </button>
                <button type="button" onClick={onClearAll} className="text-[10px] text-primary hover:underline">
                    {locale === 'zh' ? '清空' : 'None'}
                </button>
            </div>
            {/* Table */}
            <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto">
                <table className="w-full text-[11px]">
                    <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-sm">
                        <tr className="border-b text-left text-muted-foreground">
                            <th className="w-8 px-2 py-1.5"></th>
                            <th className="px-2 py-1.5">{locale === 'zh' ? '类型' : 'Type'}</th>
                            <th className="px-2 py-1.5">{locale === 'zh' ? '名称' : 'Name'}</th>
                            <th className="hidden px-2 py-1.5 lg:table-cell">{locale === 'zh' ? '限定名' : 'Qualified'}</th>
                            <th className="px-2 py-1.5">{locale === 'zh' ? '行' : 'Lines'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filtered.map(n => {
                            const isVisible = visibleNodeIds.has(n.id)
                            const isSelected = selectedNodeId === n.id
                            return (
                                <tr
                                    key={n.id}
                                    data-node-id={n.id}
                                    className={`border-b border-border/50 cursor-pointer transition-colors ${
                                        isSelected ? 'bg-amber-100/60 dark:bg-amber-500/15' :
                                        isVisible ? 'bg-primary/5' : 'hover:bg-muted/50'
                                    }`}
                                    onClick={() => onRowClick(n)}
                                >
                                    <td className="px-2 py-1" onClick={(e) => e.stopPropagation()}>
                                        <input
                                            type="checkbox"
                                            checked={isVisible}
                                            onChange={() => onToggle(n.id)}
                                            className="h-3.5 w-3.5 rounded border-gray-300 accent-primary"
                                        />
                                    </td>
                                    <td className="px-2 py-1">
                                        <span className="inline-flex items-center gap-1">
                                            <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: (NODE_STYLES[n.type] || DEFAULT_NODE_STYLE).color }} />
                                            <span className="font-medium">{n.type}</span>
                                        </span>
                                    </td>
                                    <td className="px-2 py-1 font-mono max-w-[180px] truncate">{n.name}</td>
                                    <td className="hidden px-2 py-1 font-mono text-muted-foreground max-w-[200px] truncate lg:table-cell">{n.qualified_name}</td>
                                    <td className="px-2 py-1 text-muted-foreground">{n.start_line > 0 ? `${n.start_line}–${n.end_line}` : '–'}</td>
                                </tr>
                            )
                        })}
                        {filtered.length === 0 && (
                            <tr><td colSpan={5} className="px-3 py-4 text-center text-muted-foreground">{locale === 'zh' ? '无匹配结果' : 'No results'}</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    )
}

// ─── EdgeTable ───────────────────────────────────────────────────────

function EdgeTable({
    edges,
    nodeMap,
    visibleNodeIds,
    tableFilter,
    locale,
}: {
    edges: FGEdge[]
    nodeMap: Map<string, FGNode>
    visibleNodeIds: Set<string>
    tableFilter: string
    locale: string
}) {
    const filtered = useMemo(() => {
        if (!tableFilter) return edges
        const t = tableFilter.toLowerCase()
        return edges.filter(e => {
            const src = nodeMap.get(e.source)
            const tgt = nodeMap.get(e.target)
            return e.type.toLowerCase().includes(t)
                || (src?.name || '').toLowerCase().includes(t)
                || (tgt?.name || '').toLowerCase().includes(t)
        })
    }, [edges, nodeMap, tableFilter])

    return (
        <div className="flex h-full flex-col">
            <div className="shrink-0 border-b px-3 py-1.5">
                <span className="text-[10px] text-muted-foreground">
                    {filtered.length} {locale === 'zh' ? '条关系' : 'relationships'}
                </span>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full text-[11px]">
                    <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-sm">
                        <tr className="border-b text-left text-muted-foreground">
                            <th className="px-2 py-1.5">{locale === 'zh' ? '来源' : 'Source'}</th>
                            <th className="px-2 py-1.5">{locale === 'zh' ? '关系' : 'Rel'}</th>
                            <th className="px-2 py-1.5">{locale === 'zh' ? '目标' : 'Target'}</th>
                            <th className="px-2 py-1.5">{locale === 'zh' ? '跨文件' : 'Cross'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filtered.map((e, i) => {
                            const src = nodeMap.get(e.source)
                            const tgt = nodeMap.get(e.target)
                            const bothVisible = visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)
                            const isCross = src?.internal !== tgt?.internal
                            return (
                                <tr key={`${e.source}-${e.target}-${e.type}-${i}`} className={`border-b border-border/50 ${bothVisible ? 'bg-primary/5' : ''}`}>
                                    <td className="px-2 py-1 font-mono max-w-[140px] truncate">{src?.name || e.source}</td>
                                    <td className="px-2 py-1">
                                        <span className="inline-block rounded px-1.5 py-0.5 text-[10px] font-medium" style={{
                                            backgroundColor: (EDGE_STYLES[e.type]?.color || '#d1d5db') + '20',
                                            color: EDGE_STYLES[e.type]?.color || '#6b7280',
                                        }}>
                                            {e.type}
                                        </span>
                                    </td>
                                    <td className="px-2 py-1 font-mono max-w-[140px] truncate">{tgt?.name || e.target}</td>
                                    <td className="px-2 py-1 text-center text-muted-foreground">{isCross ? (locale === 'zh' ? '是' : 'Y') : ''}</td>
                                </tr>
                            )
                        })}
                        {filtered.length === 0 && (
                            <tr><td colSpan={4} className="px-3 py-4 text-center text-muted-foreground">{locale === 'zh' ? '无匹配结果' : 'No results'}</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    )
}

// ─── AnalysisView ────────────────────────────────────────────────────

function AnalysisView({
    data,
    locale,
}: {
    data: FileGraphResponse
    locale: string
}) {
    const allNodes = useMemo(() => data.nodes || [], [data])
    const allEdges = useMemo(() => data.edges || [], [data])
    const nodeMap = useMemo(() => {
        const m = new Map<string, FGNode>()
        allNodes.forEach(n => m.set(n.id, n))
        return m
    }, [allNodes])

    const internalNodes = useMemo(() => allNodes.filter(n => n.internal), [allNodes])
    const externalNodes = useMemo(() => allNodes.filter(n => !n.internal), [allNodes])

    const [visibleNodeIds, setVisibleNodeIds] = useState<Set<string>>(() => computeDefaultVisible(allNodes, allEdges))
    const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
    const [activeTab, setActiveTab] = useState<'internal' | 'external' | 'edges'>('internal')
    const [tableFilter, setTableFilter] = useState('')
    const [splitPercent, setSplitPercent] = useState(55)
    const [graphCollapsed, setGraphCollapsed] = useState(false)
    const [tableCollapsed, setTableCollapsed] = useState(false)
    const splitContainerRef = useRef<HTMLDivElement>(null)
    const draggingRef = useRef(false)

    // Reset state when data changes
    useEffect(() => {
        setVisibleNodeIds(computeDefaultVisible(allNodes, allEdges))
        setSelectedNodeId(null)
        setTableFilter('')
    }, [allNodes, allEdges])

    // Node detail panel
    const selectedNode = useMemo(() => selectedNodeId ? nodeMap.get(selectedNodeId) || null : null, [selectedNodeId, nodeMap])

    // Adjacency map: nodeId → set of neighbor nodeIds (one-hop)
    const neighborsMap = useMemo(() => {
        const m = new Map<string, Set<string>>()
        for (const e of allEdges) {
            if (!m.has(e.source)) m.set(e.source, new Set())
            if (!m.has(e.target)) m.set(e.target, new Set())
            m.get(e.source)!.add(e.target)
            m.get(e.target)!.add(e.source)
        }
        return m
    }, [allEdges])

    const toggleNode = useCallback((id: string) => {
        setVisibleNodeIds(prev => {
            const next = new Set(prev)
            if (next.has(id)) {
                next.delete(id)
            } else {
                next.add(id)
                // Auto-select one-hop neighbors
                const neighbors = neighborsMap.get(id)
                if (neighbors) neighbors.forEach(nid => next.add(nid))
            }
            return next
        })
    }, [neighborsMap])

    const selectAllInternal = useCallback(() => {
        setVisibleNodeIds(prev => {
            const next = new Set(prev)
            internalNodes.forEach(n => next.add(n.id))
            return next
        })
    }, [internalNodes])

    const clearAllInternal = useCallback(() => {
        setVisibleNodeIds(prev => {
            const next = new Set(prev)
            internalNodes.forEach(n => next.delete(n.id))
            return next
        })
    }, [internalNodes])

    const selectAllExternal = useCallback(() => {
        setVisibleNodeIds(prev => {
            const next = new Set(prev)
            externalNodes.forEach(n => next.add(n.id))
            return next
        })
    }, [externalNodes])

    const clearAllExternal = useCallback(() => {
        setVisibleNodeIds(prev => {
            const next = new Set(prev)
            externalNodes.forEach(n => next.delete(n.id))
            return next
        })
    }, [externalNodes])

    const resetDefault = useCallback(() => {
        setVisibleNodeIds(computeDefaultVisible(allNodes, allEdges))
    }, [allNodes, allEdges])

    // Drag handler for resizable split
    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault()
        draggingRef.current = true
        const startY = e.clientY
        const startPercent = splitPercent
        const container = splitContainerRef.current
        if (!container) return

        const onMove = (ev: MouseEvent) => {
            if (!draggingRef.current) return
            const dy = ev.clientY - startY
            const containerH = container.clientHeight
            const newPercent = Math.min(80, Math.max(20, startPercent + (dy / containerH) * 100))
            setSplitPercent(newPercent)
        }
        const onUp = () => {
            draggingRef.current = false
            document.removeEventListener('mousemove', onMove)
            document.removeEventListener('mouseup', onUp)
        }
        document.addEventListener('mousemove', onMove)
        document.addEventListener('mouseup', onUp)
    }, [splitPercent])

    const handleNodeClick = useCallback((node: FGNode | null) => {
        setSelectedNodeId(node?.id || null)
    }, [])

    const handleRowClick = useCallback((node: FGNode) => {
        setSelectedNodeId(node.id)
    }, [])

    const toggleGraphCollapsed = useCallback(() => {
        setGraphCollapsed(prev => {
            if (!prev) setTableCollapsed(false)
            return !prev
        })
    }, [])

    const toggleTableCollapsed = useCallback(() => {
        setTableCollapsed(prev => {
            if (!prev) setGraphCollapsed(false)
            return !prev
        })
    }, [])

    return (
        <div ref={splitContainerRef} className="flex h-full flex-col">
            {/* ─── Graph area ─── */}
            <div className={`relative shrink-0 overflow-hidden transition-all duration-200 ${graphCollapsed ? '' : 'min-h-0'}`} style={{ height: graphCollapsed ? '32px' : tableCollapsed ? 'calc(100% - 32px)' : `${splitPercent}%` }}>
                {/* Graph header bar */}
                <div className="flex h-8 shrink-0 items-center gap-2 border-b bg-muted/30 px-3">
                    <GitBranch className="h-3 w-3 text-muted-foreground" />
                    <span className="text-[10px] font-medium text-muted-foreground">{locale === 'zh' ? '图谱' : 'Graph'}</span>
                    <button type="button" onClick={toggleGraphCollapsed} className="ml-auto inline-flex items-center rounded p-0.5 text-muted-foreground hover:text-foreground transition-colors" title={graphCollapsed ? (locale === 'zh' ? '展开图谱' : 'Expand graph') : (locale === 'zh' ? '折叠图谱' : 'Collapse graph')}>
                        {graphCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                    </button>
                </div>
                {!graphCollapsed && (
                    <div className="absolute inset-0 top-8">
                        <FileGraphView
                            allNodes={allNodes}
                            allEdges={allEdges}
                            visibleNodeIds={visibleNodeIds}
                            locale={locale}
                            onNodeClick={handleNodeClick}
                        />
                        {/* Node detail floating panel */}
                        {selectedNode && (
                            <div className="absolute right-3 top-3 z-20 w-56 rounded-lg border bg-background/95 p-2.5 shadow-lg backdrop-blur-sm">
                                <div className="flex items-center justify-between">
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground">
                                        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: (NODE_STYLES[selectedNode.type] || DEFAULT_NODE_STYLE).color }} />
                                        {selectedNode.type}
                                    </span>
                                    <span className={`text-[9px] px-1.5 py-0.5 rounded ${selectedNode.internal ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                                        {selectedNode.internal ? (locale === 'zh' ? '内部' : 'Internal') : (locale === 'zh' ? '外部' : 'External')}
                                    </span>
                                </div>
                                <p className="mt-1 text-xs font-medium text-foreground break-all">{selectedNode.name}</p>
                                {selectedNode.qualified_name && selectedNode.qualified_name !== selectedNode.name && (
                                    <p className="mt-0.5 text-[10px] text-muted-foreground break-all font-mono">{selectedNode.qualified_name}</p>
                                )}
                                <div className="mt-1.5 space-y-0.5 text-[10px] text-muted-foreground">
                                    <p className="font-mono truncate">{selectedNode.file}</p>
                                    {selectedNode.start_line > 0 && (
                                        <p>{locale === 'zh' ? '行' : 'L'}: {selectedNode.start_line}\u2013{selectedNode.end_line}</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* ─── Resize handle (hidden when either panel collapsed) ─── */}
            {!graphCollapsed && !tableCollapsed && (
                <div
                    className="group relative z-10 flex h-2 shrink-0 cursor-row-resize items-center justify-center border-y bg-muted/40 hover:bg-muted/80 transition-colors"
                    onMouseDown={handleMouseDown}
                >
                    <div className="h-0.5 w-10 rounded-full bg-muted-foreground/30 group-hover:bg-muted-foreground/60 transition-colors" />
                </div>
            )}

            {/* ─── Table area ─── */}
            <div className={`flex flex-col overflow-hidden transition-all duration-200 ${tableCollapsed ? 'shrink-0' : 'min-h-0 flex-1'}`} style={tableCollapsed ? { height: '32px' } : undefined}>
                {/* Table header bar with tabs */}
                <div className="shrink-0 flex h-8 items-center gap-2 border-b px-3">
                    {!tableCollapsed && (
                        <>
                            <div className="inline-flex rounded-md border bg-muted/50 p-0.5">
                                {(['internal', 'external', 'edges'] as const).map(tab => (
                                    <button
                                        key={tab}
                                        type="button"
                                        onClick={() => setActiveTab(tab)}
                                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                                            activeTab === tab ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        {tab === 'internal' ? <Table2 className="h-3 w-3" /> : tab === 'external' ? <GitBranch className="h-3 w-3" /> : null}
                                        {tab === 'internal'
                                            ? `${locale === 'zh' ? '文件内' : 'Internal'} (${internalNodes.length})`
                                            : tab === 'external'
                                            ? `${locale === 'zh' ? '外部' : 'External'} (${externalNodes.length})`
                                            : `${locale === 'zh' ? '关系' : 'Edges'} (${allEdges.length})`
                                        }
                                    </button>
                                ))}
                            </div>
                            <label className="ml-auto flex items-center gap-1.5 rounded-md border bg-background px-2 py-1">
                                <Search className="h-3 w-3 text-muted-foreground" />
                                <input
                                    type="text"
                                    className="w-24 bg-transparent text-[11px] outline-none placeholder:text-muted-foreground"
                                    placeholder={locale === 'zh' ? '筛选...' : 'Filter...'}
                                    value={tableFilter}
                                    onChange={(e) => setTableFilter(e.target.value)}
                                />
                            </label>
                            <button type="button" onClick={resetDefault} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors" title={locale === 'zh' ? '重置默认选择' : 'Reset to default'}>
                                <RotateCcw className="h-3 w-3" />
                            </button>
                        </>
                    )}
                    {tableCollapsed && (
                        <>
                            <Table2 className="h-3 w-3 text-muted-foreground" />
                            <span className="text-[10px] font-medium text-muted-foreground">{locale === 'zh' ? '数据表' : 'Tables'}</span>
                        </>
                    )}
                    <button type="button" onClick={toggleTableCollapsed} className={`${tableCollapsed ? 'ml-auto' : ''} inline-flex items-center rounded p-0.5 text-muted-foreground hover:text-foreground transition-colors`} title={tableCollapsed ? (locale === 'zh' ? '展开表格' : 'Expand tables') : (locale === 'zh' ? '折叠表格' : 'Collapse tables')}>
                        {tableCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                </div>

                {/* Table content */}
                {!tableCollapsed && (
                    <div className="min-h-0 flex-1">
                        {activeTab === 'internal' && (
                            <NodeTable
                                nodes={internalNodes}
                                visibleNodeIds={visibleNodeIds}
                                selectedNodeId={selectedNodeId}
                                tableFilter={tableFilter}
                                locale={locale}
                                onToggle={toggleNode}
                                onSelectAll={selectAllInternal}
                                onClearAll={clearAllInternal}
                                onRowClick={handleRowClick}
                            />
                        )}
                        {activeTab === 'external' && (
                            <NodeTable
                                nodes={externalNodes}
                                visibleNodeIds={visibleNodeIds}
                                selectedNodeId={selectedNodeId}
                                tableFilter={tableFilter}
                                locale={locale}
                                onToggle={toggleNode}
                                onSelectAll={selectAllExternal}
                                onClearAll={clearAllExternal}
                                onRowClick={handleRowClick}
                            />
                        )}
                        {activeTab === 'edges' && (
                            <EdgeTable
                                edges={allEdges}
                                nodeMap={nodeMap}
                                visibleNodeIds={visibleNodeIds}
                                tableFilter={tableFilter}
                                locale={locale}
                            />
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}

// ─── Main page ───────────────────────────────────────────────────────

export default function FileBrowserPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const router = useRouter()
    const searchParams = useSearchParams()
    const projectId = params.id as string
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [filter, setFilter] = useState('')
    const [codeTheme, setCodeTheme] = useState<CodeTheme>('dark')
    const [viewMode, setViewMode] = useState<ViewMode>('code')
    const [treeCollapsed, setTreeCollapsed] = useState(false)
    const selectedPath = searchParams.get('path')
    const lineParam = searchParams.get('line')
    const targetLine = lineParam ? parseInt(lineParam, 10) : null
    const scrollContainerRef = useRef<HTMLDivElement>(null)
    const [hasScrolled, setHasScrolled] = useState(false)

    const scrollToLine = useCallback(() => {
        if (!targetLine || targetLine < 1 || hasScrolled) return
        const row = document.getElementById(`L${targetLine}`)
        if (!row) return
        row.scrollIntoView({ behavior: 'smooth', block: 'center' })
        setHasScrolled(true)
    }, [targetLine, hasScrolled])

    useEffect(() => { setHasScrolled(false) }, [selectedPath, targetLine])

    useEffect(() => {
        const stored = typeof window !== 'undefined' ? window.localStorage.getItem('files.code-theme') : null
        if (stored === 'dark' || stored === 'light') setCodeTheme(stored)
    }, [])

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const { data: treeData, isLoading: treeLoading, error: treeError } = useQuery({
        queryKey: ['file-tree', projectId],
        queryFn: () => api.files.tree(projectId),
    })

    const knownFilePaths = useMemo(() => {
        const paths = new Set<string>()
        if (treeData?.root) collectAllFilePaths(treeData.root, paths)
        return paths
    }, [treeData])

    const { data: contentData, isLoading: contentLoading, error: contentError } = useQuery({
        queryKey: ['file-content', projectId, selectedPath],
        queryFn: () => api.files.content(projectId, selectedPath || ''),
        enabled: !!selectedPath && (knownFilePaths.size === 0 || knownFilePaths.has(selectedPath)),
    })

    const { data: fileGraphData, isLoading: fileGraphLoading } = useQuery({
        queryKey: ['file-graph', projectId, selectedPath],
        queryFn: () => api.graph.fileGraph(projectId, selectedPath || ''),
        enabled: viewMode === 'analysis' && !!selectedPath,
    })

    useEffect(() => {
        if (!contentData || contentLoading || !targetLine) return
        const timer = setTimeout(scrollToLine, 100)
        return () => clearTimeout(timer)
    }, [contentData, contentLoading, targetLine, scrollToLine])

    useEffect(() => {
        if (!treeData?.root?.children) return
        const next = new Set<string>()
        treeData.root.children.forEach((child) => {
            if (child.type === 'dir') next.add(child.path)
        })
        setExpanded(next)
    }, [treeData])

    useEffect(() => {
        if (!selectedPath || knownFilePaths.size === 0) return
        if (knownFilePaths.has(selectedPath)) return
        const resolved = resolveRelativePath(selectedPath, knownFilePaths)
        if (resolved) {
            const params = new URLSearchParams(searchParams.toString())
            params.set('path', resolved)
            router.replace(`/projects/${projectId}/files?${params.toString()}`)
        }
    }, [selectedPath, knownFilePaths, projectId, router, searchParams])

    useEffect(() => {
        const defaultPath = findFirstBrowsableFile(treeData?.root || null)
        if (!treeData?.root || selectedPath || !defaultPath) return
        const params = new URLSearchParams(searchParams.toString())
        params.set('path', defaultPath)
        router.replace(`/projects/${projectId}/files?${params.toString()}`)
    }, [projectId, router, searchParams, selectedPath, treeData])

    useEffect(() => {
        if (!selectedPath) return
        setExpanded((prev) => {
            const next = new Set(prev)
            collectAncestorPaths(selectedPath).forEach((segment) => next.add(segment))
            return next
        })
    }, [selectedPath])

    const visibleRoot = useMemo(() => {
        if (!treeData?.root) return null
        if (!filter) return treeData.root
        const filterNode = (node: FileNode): FileNode | null => {
            if (!nodeMatchesFilter(node, filter)) return null
            if (!node.children?.length) return node
            const filteredChildren = node.children.map(filterNode).filter((child): child is FileNode => child !== null)
            return { ...node, children: filteredChildren }
        }
        return filterNode(treeData.root)
    }, [treeData, filter])

    const breadcrumbSegments = useMemo(() => {
        if (!selectedPath) return []
        return selectedPath.split('/').filter(Boolean)
    }, [selectedPath])

    const fileLines = useMemo(() => {
        if (!contentData || contentData.is_binary) return []
        return splitLines(contentData.content)
    }, [contentData])

    const visibleNodeCount = useMemo(() => countVisibleNodes(visibleRoot), [visibleRoot])
    const totalLines = contentData?.line_count ?? 0
    const codeSurfaceClass = codeTheme === 'dark' ? 'bg-zinc-900 text-zinc-100' : 'bg-background text-foreground'
    const lineNumberClass = codeTheme === 'dark' ? 'border-zinc-800 bg-zinc-950/70 text-zinc-500' : 'border-border bg-muted text-muted-foreground'
    const truncatedBannerClass = codeTheme === 'dark' ? 'border-zinc-700 bg-amber-500/10 text-amber-200' : 'border-amber-200 bg-amber-50 text-amber-700'

    const toggleExpand = (path: string) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            if (next.has(path)) next.delete(path)
            else next.add(path)
            return next
        })
    }

    const updateSelectedPath = (nextPath: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('path', nextPath)
        router.replace(`/projects/${projectId}/files?${params.toString()}`)
    }

    const toggleCodeTheme = () => {
        const nextTheme: CodeTheme = codeTheme === 'dark' ? 'light' : 'dark'
        setCodeTheme(nextTheme)
        if (typeof window !== 'undefined') window.localStorage.setItem('files.code-theme', nextTheme)
    }

    const renderNode = (node: FileNode, depth: number) => {
        if (!nodeMatchesFilter(node, filter)) return null
        const isDir = node.type === 'dir'
        const isExpanded = filter ? true : expanded.has(node.path)
        const isSelected = selectedPath === node.path
        return (
            <div key={node.path || `${node.name}-${depth}`}>
                <button
                    type="button"
                    className={`flex w-full items-center gap-2 rounded-md py-1.5 text-left text-sm transition-colors ${isSelected ? 'bg-accent text-accent-foreground' : 'text-foreground hover:bg-muted'}`}
                    style={{ paddingLeft: `${depth * 14 + 8}px` }}
                    onClick={() => { if (isDir) toggleExpand(node.path); else updateSelectedPath(node.path) }}
                >
                    {isDir ? (isExpanded ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />) : <span className="w-4" />}
                    {isDir ? (isExpanded ? <FolderOpen className="h-4 w-4 text-amber-600" /> : <Folder className="h-4 w-4 text-amber-600" />) : <FileText className="h-4 w-4 text-muted-foreground" />}
                    <span className="truncate">{node.name}</span>
                    {!isDir && typeof node.size === 'number' ? <span className="ml-auto pr-2 text-[11px] text-muted-foreground">{humanizeBytes(node.size)}</span> : null}
                </button>
                {isDir && isExpanded && node.children?.length ? <div>{node.children.map((child) => renderNode(child, depth + 1))}</div> : null}
            </div>
        )
    }

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
            <div className="mb-4 flex shrink-0 flex-wrap items-end justify-between gap-3 px-1">
                <div>
                    <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Link href={`/projects/${projectId}`} className="hover:text-foreground transition-colors">{t('common.backToProject')}</Link>
                        <ChevronRight className="h-3.5 w-3.5" />
                        <span className="text-foreground font-medium">{t('files.title')}</span>
                    </nav>
                    <h1 className="mt-2 text-xl font-semibold tracking-tight text-foreground">{t('files.title')}</h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">{project?.name ? t('files.subtitleProject', { project: project.name }) : t('files.subtitleFallback')}</p>
                </div>
                <Link href={`/projects/${projectId}/graph`}>
                    <Button variant="outline" size="sm">{t('common.openGraph')}</Button>
                </Link>
            </div>

            <div className={`grid min-h-0 flex-1 gap-3 transition-all duration-200 ${treeCollapsed ? 'grid-cols-[40px_minmax(0,1fr)]' : 'grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)]'}`}>
                {/* ─── File tree ─── */}
                <Card className="flex min-h-0 flex-col overflow-hidden transition-all duration-200">
                    {treeCollapsed ? (
                        <div className="flex h-full flex-col items-center py-3 gap-3">
                            <button type="button" onClick={() => setTreeCollapsed(false)} className="inline-flex items-center rounded p-1 text-muted-foreground hover:text-foreground transition-colors" title={locale === 'zh' ? '展开文件树' : 'Expand file tree'}>
                                <PanelLeftOpen className="h-4 w-4" />
                            </button>
                            <span className="text-[10px] text-muted-foreground [writing-mode:vertical-lr]">{t('files.tree')}</span>
                        </div>
                    ) : (
                        <>
                            <CardHeader className="pb-3">
                                <div className="flex items-center justify-between gap-2">
                                    <CardTitle className="text-sm">{t('files.tree')}</CardTitle>
                                    <div className="flex items-center gap-1.5">
                                        {treeData ? <Badge variant="secondary" className="text-[11px]">{visibleNodeCount} {t('files.items')}</Badge> : null}
                                        <button type="button" onClick={() => setTreeCollapsed(true)} className="inline-flex items-center rounded p-0.5 text-muted-foreground hover:text-foreground transition-colors" title={locale === 'zh' ? '折叠文件树' : 'Collapse file tree'}>
                                            <PanelLeftClose className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>
                                <label className="mt-2 flex items-center gap-2 rounded-md border bg-background px-3 py-1.5">
                                    <Search className="h-4 w-4 text-muted-foreground" />
                                    <input type="text" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" placeholder={t('files.filterPlaceholder')} value={filter} onChange={(e) => setFilter(e.target.value)} />
                                </label>
                                {treeData ? <p className="text-xs text-muted-foreground">{treeData.total_files} files · {treeData.total_dirs} directories</p> : null}
                            </CardHeader>
                            <CardContent className="min-h-0 flex-1 overflow-hidden pt-0">
                                {treeLoading ? <p className="text-sm text-muted-foreground">{t('files.loadingTree')}</p>
                                : treeError ? <p className="text-sm font-medium text-destructive">{t('files.treeLoadError')}</p>
                                : visibleRoot?.children?.length ? <div className="h-full overflow-auto pr-1">{visibleRoot.children.map((child) => renderNode(child, 0))}</div>
                                : <p className="text-sm text-muted-foreground">{t('files.noFiles')}</p>}
                            </CardContent>
                        </>
                    )}
                </Card>

                {/* ─── Content area ─── */}
                <Card className="flex min-h-0 flex-col overflow-hidden">
                    <CardHeader className="shrink-0 border-b pb-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-sm">
                                    {viewMode === 'code' ? <FileCode2 className="h-4 w-4 text-primary" /> : <GitBranch className="h-4 w-4 text-primary" />}
                                    {viewMode === 'code' ? t('files.preview') : (locale === 'zh' ? '分析视图' : 'Analysis')}
                                </CardTitle>
                                <p className="mt-1 text-sm text-muted-foreground">{selectedPath || t('files.selectHint')}</p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {selectedPath && (
                                    <div className="inline-flex rounded-md border bg-muted/50 p-0.5">
                                        <button
                                            type="button"
                                            onClick={() => setViewMode('code')}
                                            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${viewMode === 'code' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                                        >
                                            <Code2 className="h-3 w-3" />
                                            {locale === 'zh' ? '代码' : 'Code'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setViewMode('analysis')}
                                            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${viewMode === 'analysis' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                                        >
                                            <GitBranch className="h-3 w-3" />
                                            {locale === 'zh' ? '分析' : 'Analysis'}
                                        </button>
                                    </div>
                                )}
                                {contentData && !contentData.is_binary && viewMode === 'code' ? (
                                    <>
                                        {contentData.extension ? (
                                            <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${extensionTone(contentData.extension)}`}>
                                                {contentData.extension.slice(1) || t('common.unknown')}
                                            </span>
                                        ) : null}
                                        <Badge variant="secondary" className="text-[11px]">{t('files.totalLinesCompact', { count: totalLines })}</Badge>
                                        <Badge variant="secondary" className="text-[11px]">{humanizeBytes(contentData.size)}</Badge>
                                    </>
                                ) : null}
                            </div>
                        </div>
                        {selectedPath ? (
                            <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                                {breadcrumbSegments.map((segment, index) => {
                                    const segmentPath = breadcrumbSegments.slice(0, index + 1).join('/')
                                    const isLast = index === breadcrumbSegments.length - 1
                                    return (
                                        <div key={segmentPath} className="flex items-center gap-1">
                                            {index > 0 ? <span>/</span> : null}
                                            <span className={`font-mono rounded px-1.5 py-0.5 ${isLast ? 'bg-accent text-accent-foreground font-medium' : 'text-muted-foreground'}`}>{segment}</span>
                                        </div>
                                    )
                                })}
                            </div>
                        ) : null}
                    </CardHeader>

                    <CardContent className="min-h-0 flex-1 p-0">
                        {!selectedPath ? (
                            <div className="m-4 rounded-lg border border-dashed bg-muted/30 p-6 text-center text-sm text-muted-foreground">{t('files.pickFile')}</div>
                        ) : viewMode === 'analysis' ? (
                            fileGraphLoading ? (
                                <div className="p-6 text-sm text-muted-foreground">{locale === 'zh' ? '正在加载图谱数据...' : 'Loading graph data...'}</div>
                            ) : fileGraphData && fileGraphData.nodes && fileGraphData.nodes.length > 0 ? (
                                <AnalysisView data={fileGraphData} locale={locale} />
                            ) : (
                                <div className="m-4 rounded-lg border border-dashed bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                                    {locale === 'zh' ? '该文件没有找到实体节点。请确保该文件已被分析。' : 'No entity nodes found for this file. Make sure it has been analyzed.'}
                                </div>
                            )
                        ) : contentLoading ? (
                            <div className="p-6 text-sm text-muted-foreground">{t('files.loadingContent')}</div>
                        ) : contentError ? (
                            <div className="p-6 text-sm font-medium text-destructive">{t('files.contentLoadError')}</div>
                        ) : contentData ? (
                            <div className="flex h-full min-h-0 flex-col">
                                <div className="shrink-0 flex flex-wrap items-center gap-3 border-b bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
                                    <span>{t('files.size')}: {humanizeBytes(contentData.size)}</span>
                                    <span>{t('files.encoding')}: {contentData.encoding}</span>
                                    {!contentData.is_binary ? <span>{t('files.totalLines')}: {totalLines}</span> : null}
                                    {contentData.truncated ? <span className="text-amber-600 font-medium">{t('files.truncated')}</span> : null}
                                    {contentData.is_binary ? <span className="font-medium">{t('files.binary')}</span> : null}
                                    <button
                                        type="button"
                                        onClick={toggleCodeTheme}
                                        className="ml-auto inline-flex items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted transition-colors"
                                    >
                                        {codeTheme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                                        {codeTheme === 'dark' ? t('files.themeLight') : t('files.themeDark')}
                                    </button>
                                </div>
                                {contentData.is_binary ? (
                                    <div className="m-4 rounded-lg border bg-muted/30 p-5 text-sm text-muted-foreground">
                                        <p className="font-medium text-foreground">{t('files.binaryTitle')}</p>
                                        <p className="mt-1">{t('files.binaryHint')}</p>
                                    </div>
                                ) : (
                                    <div ref={scrollContainerRef} className={`min-h-0 flex-1 overflow-auto ${codeSurfaceClass}`}>
                                        {contentData.truncated ? (
                                            <div className={`sticky top-0 z-10 border-b px-4 py-2 text-xs font-medium backdrop-blur-sm ${truncatedBannerClass}`}>{t('files.truncatedHint')}</div>
                                        ) : null}
                                        <table className={`font-mono min-w-full border-separate border-spacing-0 text-[12px] leading-6 ${codeTheme === 'dark' ? 'text-zinc-100' : 'text-foreground'}`}>
                                            <tbody>
                                                {fileLines.map((line, index) => {
                                                    const lineNo = index + 1
                                                    const isHighlighted = targetLine === lineNo
                                                    return (
                                                        <tr key={`${selectedPath}-${lineNo}`} id={`L${lineNo}`} className={`align-top ${isHighlighted ? 'bg-yellow-200/60 dark:bg-yellow-500/20' : ''}`}>
                                                            <td className={`select-none border-r px-4 text-right ${lineNumberClass} ${isHighlighted ? 'font-bold' : ''}`}>{lineNo}</td>
                                                            <td className="w-full px-4"><pre className="whitespace-pre-wrap break-words">{line || ' '}</pre></td>
                                                        </tr>
                                                    )
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="p-6 text-sm text-muted-foreground">{t('files.noContent')}</div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
