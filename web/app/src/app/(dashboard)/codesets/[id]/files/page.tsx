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
    if (normalized.endsWith('\n')) lines.pop()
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

/** Check if a file tree node (or any descendant) has a path in the given set */
function nodeHasGraphFile(node: FileNode, graphPaths: Set<string>): boolean {
    if (node.type === 'file') return graphPaths.has(node.path)
    if (!node.children?.length) return false
    return node.children.some(child => nodeHasGraphFile(child, graphPaths))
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

function computeDefaultVisible(nodes: FGNode[], edges: FGEdge[]): Set<string> {
    const ids = new Set<string>()
    const externalIds: string[] = []
    for (const n of nodes) {
        if (n.internal) ids.add(n.id)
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

// ─── FileGraphView (perf-optimized) ─────────────────────────────────

function FileGraphView({
    allNodes,
    allEdges,
    visibleNodeIds,
    locale,
    onNodeClick,
    onEdgeClick,
}: {
    allNodes: FGNode[]
    allEdges: FGEdge[]
    visibleNodeIds: Set<string>
    locale: string
    onNodeClick?: (node: FGNode | null) => void
    onEdgeClick?: (edge: { type: string; source: string; target: string } | null) => void
}) {
    const containerRef = useRef<HTMLDivElement>(null)
    const graphRef = useRef<any>(null)
    const onNodeClickRef = useRef(onNodeClick)
    onNodeClickRef.current = onNodeClick
    const onEdgeClickRef = useRef(onEdgeClick)
    onEdgeClickRef.current = onEdgeClick
    const prevSelectedRef = useRef<string | null>(null)
    const prevSelectedEdgeRef = useRef<string | null>(null)
    const nodeMapRef = useRef(new Map<string, FGNode>())
    const renderEdgesRef = useRef<FGEdge[]>([])

    const nodeMap = useMemo(() => {
        const m = new Map<string, FGNode>()
        allNodes.forEach(n => m.set(n.id, n))
        nodeMapRef.current = m
        return m
    }, [allNodes])

    const renderNodes = useMemo(() => allNodes.filter(n => visibleNodeIds.has(n.id)), [allNodes, visibleNodeIds])
    const renderEdges = useMemo(() => allEdges.filter(e => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target)), [allEdges, visibleNodeIds])

    // Single effect: create graph instance + set data + render
    // Recreates graph when data changes (safe approach that avoids async timing issues)
    useEffect(() => {
        if (!containerRef.current || !renderNodes.length) return
        let mounted = true

        // Destroy previous graph instance
        if (graphRef.current) {
            try { graphRef.current.destroy() } catch (_) {}
            graphRef.current = null
        }

        const init = async () => {
            const { Graph } = await import('@antv/g6')
            if (!mounted || !containerRef.current) return

            const width = containerRef.current.clientWidth || 800
            const height = containerRef.current.clientHeight || 400

            const nodes = renderNodes.map((n) => {
                const style = NODE_STYLES[n.type] || DEFAULT_NODE_STYLE
                return {
                    id: n.id,
                    data: { ...n },
                    style: {
                        fill: style.color,
                        fillOpacity: n.internal ? 1 : 0.4,
                        stroke: n.internal ? '#fff' : style.color,
                        lineWidth: n.internal ? 2 : 1.5,
                        lineDash: n.internal ? undefined : [4, 3],
                        size: n.internal ? 28 : 22,
                        labelText: n.name.length > 18 ? n.name.slice(0, 16) + '\u2026' : n.name,
                    },
                }
            })

            renderEdgesRef.current = renderEdges
            const edges = renderEdges.map((e, i) => {
                const edgeStyle = EDGE_STYLES[e.type] || { color: '#d1d5db' }
                const srcNode = nodeMap.get(e.source)
                const tgtNode = nodeMap.get(e.target)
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
                    state: {
                        selected: { stroke: '#f59e0b', lineWidth: 3 },
                    },
                },
            })

            graph.on('edge:click', (e: any) => {
                const edgeId = e?.target?.id
                if (!edgeId) return
                // Clear previous node selection
                if (prevSelectedRef.current) {
                    try { graph.setElementState(prevSelectedRef.current, []) } catch (_) {}
                    prevSelectedRef.current = null
                }
                // Clear previous edge selection
                if (prevSelectedEdgeRef.current && prevSelectedEdgeRef.current !== edgeId) {
                    try { graph.setElementState(prevSelectedEdgeRef.current, []) } catch (_) {}
                }
                try { graph.setElementState(edgeId, ['selected']) } catch (_) {}
                prevSelectedEdgeRef.current = edgeId

                // Resolve edge data — edge IDs are "e-{index}" format
                let edgeInfo: { type: string; source: string; target: string } | null = null

                // Strategy 1: parse index from "e-N" format and look up in renderEdges
                const indexMatch = edgeId.match(/^e-(\d+)$/)
                if (indexMatch) {
                    const idx = parseInt(indexMatch[1], 10)
                    const edge = renderEdgesRef.current[idx]
                    if (edge) {
                        edgeInfo = { type: edge.type, source: edge.source, target: edge.target }
                    }
                }

                // Strategy 2: G6 getEdgeData API
                if (!edgeInfo) {
                    try {
                        const d = graph.getEdgeData(edgeId)
                        if (d) edgeInfo = { type: (d.data as any)?.type || '', source: d.source as string, target: d.target as string }
                    } catch (_) {}
                }

                // Strategy 3: scan all edge data
                if (!edgeInfo) {
                    try {
                        const all: any[] = graph.getEdgeData()
                        const m = all.find((d: any) => d.id === edgeId)
                        if (m) edgeInfo = { type: m.data?.type || '', source: m.source, target: m.target }
                    } catch (_) {}
                }

                if (edgeInfo) {
                    onEdgeClickRef.current?.(edgeInfo)
                }
                // Don't call onNodeClickRef here — it would clear selectedEdge
            })

            graph.on('node:click', (e: any) => {
                const nodeId = e?.target?.id
                if (!nodeId) return
                const found = nodeMapRef.current.get(nodeId)
                if (found) onNodeClickRef.current?.(found)
                // Clear previous node
                if (prevSelectedRef.current && prevSelectedRef.current !== nodeId) {
                    try { graph.setElementState(prevSelectedRef.current, []) } catch (_) {}
                }
                // Clear previous edge
                if (prevSelectedEdgeRef.current) {
                    try { graph.setElementState(prevSelectedEdgeRef.current, []) } catch (_) {}
                    prevSelectedEdgeRef.current = null
                }
                try { graph.setElementState(nodeId, ['selected']) } catch (_) {}
                prevSelectedRef.current = nodeId
                onEdgeClickRef.current?.(null)
            })

            graph.on('canvas:click', () => {
                onNodeClickRef.current?.(null)
                onEdgeClickRef.current?.(null)
                if (prevSelectedRef.current) {
                    try { graph.setElementState(prevSelectedRef.current, []) } catch (_) {}
                    prevSelectedRef.current = null
                }
                if (prevSelectedEdgeRef.current) {
                    try { graph.setElementState(prevSelectedEdgeRef.current, []) } catch (_) {}
                    prevSelectedEdgeRef.current = null
                }
            })

            graph.setData({ nodes, edges })
            graph.render()
            graphRef.current = graph

            setTimeout(() => {
                try { if (graph.stopLayout) graph.stopLayout() } catch (_) {}
            }, 2500)
        }

        init()

        return () => {
            mounted = false
            if (graphRef.current) {
                try { graphRef.current.destroy() } catch (_) {}
                graphRef.current = null
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [renderNodes, renderEdges, nodeMap])

    // Handle viewport resize. Panel toggles explicitly dispatch a resize event.
    useEffect(() => {
        const handleResize = () => {
            const container = containerRef.current
            const graph = graphRef.current
            if (!container || !graph) return
            const width = container.clientWidth
            const height = container.clientHeight
            if (width <= 0 || height <= 0) return
            try {
                graph.setSize([width, height])
            } catch (_) {
                // G6 can transiently expose an invalid internal canvas during transitions.
            }
        }
        window.addEventListener('resize', handleResize)
        return () => {
            window.removeEventListener('resize', handleResize)
        }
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
    nodes, visibleNodeIds, selectedNodeId, tableFilter, locale,
    onToggle, onSelectAll, onClearAll, onRowClick,
}: {
    nodes: FGNode[]; visibleNodeIds: Set<string>; selectedNodeId: string | null
    tableFilter: string; locale: string
    onToggle: (id: string) => void; onSelectAll: () => void; onClearAll: () => void; onRowClick: (node: FGNode) => void
}) {
    const scrollRef = useRef<HTMLDivElement>(null)
    const filtered = useMemo(() => {
        if (!tableFilter) return nodes
        const t = tableFilter.toLowerCase()
        return nodes.filter(n => n.name.toLowerCase().includes(t) || n.type.toLowerCase().includes(t) || n.qualified_name.toLowerCase().includes(t))
    }, [nodes, tableFilter])

    const checkedCount = useMemo(() => filtered.filter(n => visibleNodeIds.has(n.id)).length, [filtered, visibleNodeIds])

    useEffect(() => {
        if (!selectedNodeId || !scrollRef.current) return
        const row = scrollRef.current.querySelector(`[data-node-id="${selectedNodeId}"]`)
        if (row) row.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, [selectedNodeId])

    return (
        <div className="flex h-full flex-col">
            <div className="shrink-0 flex items-center gap-2 border-b px-3 py-1.5">
                <span className="text-[10px] text-muted-foreground">{checkedCount}/{filtered.length} {locale === 'zh' ? '已选' : 'selected'}</span>
                <button type="button" onClick={onSelectAll} className="text-[10px] text-primary hover:underline">{locale === 'zh' ? '全选' : 'All'}</button>
                <button type="button" onClick={onClearAll} className="text-[10px] text-primary hover:underline">{locale === 'zh' ? '清空' : 'None'}</button>
            </div>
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
                                <tr key={n.id} data-node-id={n.id}
                                    className={`border-b border-border/50 cursor-pointer transition-colors ${isSelected ? 'bg-amber-100/60 dark:bg-amber-500/15' : isVisible ? 'bg-primary/5' : 'hover:bg-muted/50'}`}
                                    onClick={() => onRowClick(n)}>
                                    <td className="px-2 py-1" onClick={(e) => e.stopPropagation()}>
                                        <input type="checkbox" checked={isVisible} onChange={() => onToggle(n.id)} className="h-3.5 w-3.5 rounded border-gray-300 accent-primary" />
                                    </td>
                                    <td className="px-2 py-1">
                                        <span className="inline-flex items-center gap-1">
                                            <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: (NODE_STYLES[n.type] || DEFAULT_NODE_STYLE).color }} />
                                            <span className="font-medium">{n.type}</span>
                                        </span>
                                    </td>
                                    <td className="px-2 py-1 font-mono max-w-[180px] truncate">{n.name}</td>
                                    <td className="hidden px-2 py-1 font-mono text-muted-foreground max-w-[200px] truncate lg:table-cell">{n.qualified_name}</td>
                                    <td className="px-2 py-1 text-muted-foreground">{n.start_line > 0 ? `${n.start_line}\u2013${n.end_line}` : '\u2013'}</td>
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
    edges, nodeMap, visibleNodeIds, tableFilter, locale,
}: {
    edges: FGEdge[]; nodeMap: Map<string, FGNode>; visibleNodeIds: Set<string>; tableFilter: string; locale: string
}) {
    const filtered = useMemo(() => {
        if (!tableFilter) return edges
        const t = tableFilter.toLowerCase()
        return edges.filter(e => {
            const src = nodeMap.get(e.source)
            const tgt = nodeMap.get(e.target)
            return e.type.toLowerCase().includes(t) || (src?.name || '').toLowerCase().includes(t) || (tgt?.name || '').toLowerCase().includes(t)
        })
    }, [edges, nodeMap, tableFilter])

    return (
        <div className="flex h-full flex-col">
            <div className="shrink-0 border-b px-3 py-1.5">
                <span className="text-[10px] text-muted-foreground">{filtered.length} {locale === 'zh' ? '条关系' : 'relationships'}</span>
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
                                        }}>{e.type}</span>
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

function AnalysisView({ data, locale }: { data: FileGraphResponse; locale: string }) {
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
    const [selectedEdge, setSelectedEdge] = useState<{ type: string; source: string; target: string } | null>(null)
    const [activeTab, setActiveTab] = useState<'internal' | 'external' | 'edges'>('internal')
    const [tableFilter, setTableFilter] = useState('')
    const [splitPercent, setSplitPercent] = useState(55)
    const [graphCollapsed, setGraphCollapsed] = useState(false)
    const [tableCollapsed, setTableCollapsed] = useState(false)
    const [layoutAnimating, setLayoutAnimating] = useState(false)
    const splitContainerRef = useRef<HTMLDivElement>(null)
    const draggingRef = useRef(false)
    const resizeNotifyFrameRef = useRef<number | null>(null)

    useEffect(() => {
        setVisibleNodeIds(computeDefaultVisible(allNodes, allEdges))
        setSelectedNodeId(null)
        setTableFilter('')
    }, [allNodes, allEdges])

    useEffect(() => {
        return () => {
            if (resizeNotifyFrameRef.current !== null) {
                cancelAnimationFrame(resizeNotifyFrameRef.current)
                resizeNotifyFrameRef.current = null
            }
        }
    }, [])

    const selectedNode = useMemo(() => selectedNodeId ? nodeMap.get(selectedNodeId) || null : null, [selectedNodeId, nodeMap])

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
            if (next.has(id)) { next.delete(id) }
            else { next.add(id); const neighbors = neighborsMap.get(id); if (neighbors) neighbors.forEach(nid => next.add(nid)) }
            return next
        })
    }, [neighborsMap])

    const selectAllInternal = useCallback(() => { setVisibleNodeIds(prev => { const next = new Set(prev); internalNodes.forEach(n => next.add(n.id)); return next }) }, [internalNodes])
    const clearAllInternal = useCallback(() => { setVisibleNodeIds(prev => { const next = new Set(prev); internalNodes.forEach(n => next.delete(n.id)); return next }) }, [internalNodes])
    const selectAllExternal = useCallback(() => { setVisibleNodeIds(prev => { const next = new Set(prev); externalNodes.forEach(n => next.add(n.id)); return next }) }, [externalNodes])
    const clearAllExternal = useCallback(() => { setVisibleNodeIds(prev => { const next = new Set(prev); externalNodes.forEach(n => next.delete(n.id)); return next }) }, [externalNodes])
    const resetDefault = useCallback(() => { setVisibleNodeIds(computeDefaultVisible(allNodes, allEdges)) }, [allNodes, allEdges])

    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault()
        draggingRef.current = true
        setLayoutAnimating(true)
        const startY = e.clientY
        const startPercent = splitPercent
        const container = splitContainerRef.current
        if (!container) return
        const onMove = (ev: MouseEvent) => {
            if (!draggingRef.current) return
            const dy = ev.clientY - startY
            const containerH = container.clientHeight
            setSplitPercent(Math.min(80, Math.max(20, startPercent + (dy / containerH) * 100)))
        }
        const onUp = () => {
            draggingRef.current = false
            setLayoutAnimating(false)
            if (resizeNotifyFrameRef.current !== null) cancelAnimationFrame(resizeNotifyFrameRef.current)
            resizeNotifyFrameRef.current = window.requestAnimationFrame(() => {
                resizeNotifyFrameRef.current = null
                window.dispatchEvent(new Event('resize'))
            })
            document.removeEventListener('mousemove', onMove)
            document.removeEventListener('mouseup', onUp)
        }
        document.addEventListener('mousemove', onMove)
        document.addEventListener('mouseup', onUp)
    }, [splitPercent])

    const handleNodeClick = useCallback((node: FGNode | null) => { setSelectedNodeId(node?.id || null); setSelectedEdge(null) }, [])
    const handleEdgeClick = useCallback((edge: { type: string; source: string; target: string } | null) => { setSelectedEdge(edge); if (edge) setSelectedNodeId(null) }, [])
    const handleRowClick = useCallback((node: FGNode) => { setSelectedNodeId(node.id); setSelectedEdge(null) }, [])
    const toggleGraphCollapsed = useCallback(() => {
        setLayoutAnimating(true)
        setGraphCollapsed(prev => { if (!prev) setTableCollapsed(false); return !prev })
    }, [])
    const toggleTableCollapsed = useCallback(() => {
        setLayoutAnimating(true)
        setTableCollapsed(prev => { if (!prev) setGraphCollapsed(false); return !prev })
    }, [])
    const layoutRows = useMemo(() => {
        if (graphCollapsed) return '32px 0px minmax(0, 1fr)'
        if (tableCollapsed) return 'minmax(0, 1fr) 0px 32px'
        return `minmax(0, ${splitPercent}fr) 8px minmax(0, ${100 - splitPercent}fr)`
    }, [graphCollapsed, tableCollapsed, splitPercent])
    const handleLayoutTransitionEnd = useCallback((e: React.TransitionEvent<HTMLDivElement>) => {
        if (e.target !== e.currentTarget) return
        if (e.propertyName !== 'grid-template-rows') return
        setLayoutAnimating(false)
        if (resizeNotifyFrameRef.current !== null) cancelAnimationFrame(resizeNotifyFrameRef.current)
        resizeNotifyFrameRef.current = window.requestAnimationFrame(() => {
            resizeNotifyFrameRef.current = null
            window.dispatchEvent(new Event('resize'))
        })
    }, [])

    return (
        <div
            ref={splitContainerRef}
            className="grid h-full min-h-0 transition-[grid-template-rows] duration-200"
            style={{ gridTemplateRows: layoutRows }}
            onTransitionEnd={handleLayoutTransitionEnd}
        >
            {/* Graph area */}
            <div
                className="relative min-h-0 overflow-hidden transition-all duration-200"
            >
                <div className="flex h-8 shrink-0 items-center gap-2 border-b bg-muted/30 px-3">
                    <GitBranch className="h-3 w-3 text-muted-foreground" />
                    <span className="text-[10px] font-medium text-muted-foreground">{locale === 'zh' ? '图谱' : 'Graph'}</span>
                    <button type="button" onClick={toggleGraphCollapsed} className="ml-auto inline-flex items-center rounded p-0.5 text-muted-foreground hover:text-foreground transition-colors">
                        {graphCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                    </button>
                </div>
                {!graphCollapsed && (
                    <div className={`absolute inset-0 top-8 ${layoutAnimating ? 'pointer-events-none' : ''}`}>
                        <FileGraphView allNodes={allNodes} allEdges={allEdges} visibleNodeIds={visibleNodeIds} locale={locale} onNodeClick={handleNodeClick} onEdgeClick={handleEdgeClick} />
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
                                    {selectedNode.start_line > 0 && <p>{locale === 'zh' ? '行' : 'L'}: {selectedNode.start_line}\u2013{selectedNode.end_line}</p>}
                                </div>
                            </div>
                        )}
                        {/* Edge property card */}
                        {selectedEdge && !selectedNode && (
                            <div className="absolute right-3 top-3 z-20 w-56 rounded-lg border bg-background/95 p-2.5 shadow-lg backdrop-blur-sm">
                                <div className="flex items-center justify-between mb-1.5">
                                    <h3 className="text-xs font-semibold text-foreground">{locale === 'zh' ? '边属性' : 'Edge Properties'}</h3>
                                    <button type="button" className="flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => setSelectedEdge(null)}>
                                        <span className="text-[10px]">✕</span>
                                    </button>
                                </div>
                                <div className="mt-2 space-y-1.5">
                                    <div className="flex gap-2 text-[10px]">
                                        <span className="w-12 shrink-0 text-muted-foreground font-medium">{locale === 'zh' ? '类型' : 'Type'}</span>
                                        <span className="inline-block rounded px-1.5 py-0.5 font-medium" style={{
                                            backgroundColor: (EDGE_STYLES[selectedEdge.type]?.color || '#d1d5db') + '20',
                                            color: EDGE_STYLES[selectedEdge.type]?.color || '#6b7280',
                                        }}>{selectedEdge.type}</span>
                                    </div>
                                    <div className="flex gap-2 text-[10px]">
                                        <span className="w-12 shrink-0 text-muted-foreground font-medium">{locale === 'zh' ? '来源' : 'Source'}</span>
                                        <span className="flex-1 min-w-0">
                                            <button type="button" className="flex items-center gap-1 text-foreground hover:text-primary truncate" onClick={() => { const n = nodeMap.get(selectedEdge.source); if (n) { handleNodeClick(n) } }}>
                                                <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: (NODE_STYLES[nodeMap.get(selectedEdge.source)?.type || ''] || DEFAULT_NODE_STYLE).color }} />
                                                <span className="truncate">{nodeMap.get(selectedEdge.source)?.name || selectedEdge.source}</span>
                                            </button>
                                        </span>
                                    </div>
                                    <div className="flex gap-2 text-[10px]">
                                        <span className="w-12 shrink-0 text-muted-foreground font-medium">{locale === 'zh' ? '目标' : 'Target'}</span>
                                        <span className="flex-1 min-w-0">
                                            <button type="button" className="flex items-center gap-1 text-foreground hover:text-primary truncate" onClick={() => { const n = nodeMap.get(selectedEdge.target); if (n) { handleNodeClick(n) } }}>
                                                <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: (NODE_STYLES[nodeMap.get(selectedEdge.target)?.type || ''] || DEFAULT_NODE_STYLE).color }} />
                                                <span className="truncate">{nodeMap.get(selectedEdge.target)?.name || selectedEdge.target}</span>
                                            </button>
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Resize handle */}
            {!graphCollapsed && !tableCollapsed && (
                <div className="group relative z-10 flex h-2 shrink-0 cursor-row-resize items-center justify-center border-y bg-muted/40 hover:bg-muted/80 transition-colors" onMouseDown={handleMouseDown}>
                    <div className="h-0.5 w-10 rounded-full bg-muted-foreground/30 group-hover:bg-muted-foreground/60 transition-colors" />
                </div>
            )}

            {/* Table area */}
            <div className="flex min-h-0 flex-col overflow-hidden transition-all duration-200">
                <div className="shrink-0 flex h-8 items-center gap-2 border-b px-3">
                    {!tableCollapsed && (
                        <>
                            <div className="inline-flex rounded-md border bg-muted/50 p-0.5">
                                {(['internal', 'external', 'edges'] as const).map(tab => (
                                    <button key={tab} type="button" onClick={() => setActiveTab(tab)}
                                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${activeTab === tab ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                                        {tab === 'internal' ? <Table2 className="h-3 w-3" /> : tab === 'external' ? <GitBranch className="h-3 w-3" /> : null}
                                        {tab === 'internal' ? `${locale === 'zh' ? '文件内' : 'Internal'} (${internalNodes.length})`
                                            : tab === 'external' ? `${locale === 'zh' ? '外部' : 'External'} (${externalNodes.length})`
                                            : `${locale === 'zh' ? '关系' : 'Edges'} (${allEdges.length})`}
                                    </button>
                                ))}
                            </div>
                            <label className="ml-auto flex items-center gap-1.5 rounded-md border bg-background px-2 py-1">
                                <Search className="h-3 w-3 text-muted-foreground" />
                                <input type="text" className="w-24 bg-transparent text-[11px] outline-none placeholder:text-muted-foreground" placeholder={locale === 'zh' ? '筛选...' : 'Filter...'} value={tableFilter} onChange={(e) => setTableFilter(e.target.value)} />
                            </label>
                            <button type="button" onClick={resetDefault} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors">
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
                    <button type="button" onClick={toggleTableCollapsed} className={`${tableCollapsed ? 'ml-auto' : ''} inline-flex items-center rounded p-0.5 text-muted-foreground hover:text-foreground transition-colors`}>
                        {tableCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                </div>
                {!tableCollapsed && (
                    <div className="min-h-0 flex-1">
                        {activeTab === 'internal' && <NodeTable nodes={internalNodes} visibleNodeIds={visibleNodeIds} selectedNodeId={selectedNodeId} tableFilter={tableFilter} locale={locale} onToggle={toggleNode} onSelectAll={selectAllInternal} onClearAll={clearAllInternal} onRowClick={handleRowClick} />}
                        {activeTab === 'external' && <NodeTable nodes={externalNodes} visibleNodeIds={visibleNodeIds} selectedNodeId={selectedNodeId} tableFilter={tableFilter} locale={locale} onToggle={toggleNode} onSelectAll={selectAllExternal} onClearAll={clearAllExternal} onRowClick={handleRowClick} />}
                        {activeTab === 'edges' && <EdgeTable edges={allEdges} nodeMap={nodeMap} visibleNodeIds={visibleNodeIds} tableFilter={tableFilter} locale={locale} />}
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
    const [graphFilterOn, setGraphFilterOn] = useState(false)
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

    // Graph filter: use Cypher query to get all unique file paths with graph entities
    const { data: graphFileQueryData } = useQuery({
        queryKey: ['graph-file-paths', projectId],
        queryFn: () => api.graph.query(projectId, 'MATCH (n) WHERE n.file IS NOT NULL AND n.file <> "" WITH DISTINCT split(n.file, ":")[0] AS fp RETURN fp LIMIT 10000'),
        enabled: graphFilterOn,
    })

    const graphFilePaths = useMemo(() => {
        const paths = new Set<string>()
        if (!graphFileQueryData?.rows) return paths
        for (const row of graphFileQueryData.rows) {
            const absPath = row[0] as string
            if (!absPath || absPath.includes('/go-build/')) continue
            // Generate all possible suffix matches for tree path resolution
            const segments = absPath.replace(/^\/+/, '').split('/')
            for (let i = 0; i < segments.length; i++) {
                paths.add(segments.slice(i).join('/'))
            }
        }
        return paths
    }, [graphFileQueryData])

    useEffect(() => {
        if (!contentData || contentLoading || !targetLine) return
        const timer = setTimeout(scrollToLine, 100)
        return () => clearTimeout(timer)
    }, [contentData, contentLoading, targetLine, scrollToLine])

    useEffect(() => {
        if (!treeData?.root?.children) return
        const next = new Set<string>()
        treeData.root.children.forEach((child) => { if (child.type === 'dir') next.add(child.path) })
        setExpanded(next)
    }, [treeData])

    useEffect(() => {
        if (!selectedPath || knownFilePaths.size === 0) return
        if (knownFilePaths.has(selectedPath)) return
        const resolved = resolveRelativePath(selectedPath, knownFilePaths)
        if (resolved) {
            const params = new URLSearchParams(searchParams.toString())
            params.set('path', resolved)
            router.replace(`/codesets/${projectId}/files?${params.toString()}`)
        }
    }, [selectedPath, knownFilePaths, projectId, router, searchParams])

    useEffect(() => {
        const defaultPath = findFirstBrowsableFile(treeData?.root || null)
        if (!treeData?.root || selectedPath || !defaultPath) return
        const params = new URLSearchParams(searchParams.toString())
        params.set('path', defaultPath)
        router.replace(`/codesets/${projectId}/files?${params.toString()}`)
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
        const filterNode = (node: FileNode): FileNode | null => {
            // Text filter
            if (filter && !nodeMatchesFilter(node, filter)) return null
            // Graph filter
            if (graphFilterOn && graphFilePaths.size > 0 && !nodeHasGraphFile(node, graphFilePaths)) return null
            if (!node.children?.length) return node
            const filteredChildren = node.children.map(filterNode).filter((child): child is FileNode => child !== null)
            if (node.type === 'dir' && filteredChildren.length === 0 && (filter || (graphFilterOn && graphFilePaths.size > 0))) return null
            return { ...node, children: filteredChildren }
        }
        return filterNode(treeData.root)
    }, [treeData, filter, graphFilterOn, graphFilePaths])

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
        router.replace(`/codesets/${projectId}/files?${params.toString()}`)
    }

    const toggleCodeTheme = () => {
        const nextTheme: CodeTheme = codeTheme === 'dark' ? 'light' : 'dark'
        setCodeTheme(nextTheme)
        if (typeof window !== 'undefined') window.localStorage.setItem('files.code-theme', nextTheme)
    }

    const renderNode = (node: FileNode, depth: number) => {
        if (filter && !nodeMatchesFilter(node, filter)) return null
        if (graphFilterOn && graphFilePaths.size > 0 && !nodeHasGraphFile(node, graphFilePaths)) return null
        const isDir = node.type === 'dir'
        const isExpanded = filter || (graphFilterOn && graphFilePaths.size > 0) ? true : expanded.has(node.path)
        const isSelected = selectedPath === node.path
        return (
            <div key={node.path || `${node.name}-${depth}`}>
                <button
                    type="button"
                    className={`flex w-full items-center gap-1.5 py-1 text-left text-[13px] transition-colors ${isSelected ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300' : 'text-foreground hover:bg-muted/60'}`}
                    style={{ paddingLeft: `${depth * 12 + 8}px` }}
                    onClick={() => { if (isDir) toggleExpand(node.path); else updateSelectedPath(node.path) }}
                >
                    {isDir ? (isExpanded ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />) : <span className="w-3.5 shrink-0" />}
                    {isDir ? (isExpanded ? <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-600" /> : <Folder className="h-3.5 w-3.5 shrink-0 text-amber-600" />) : <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                    <span className="truncate">{node.name}</span>
                </button>
                {isDir && isExpanded && node.children?.length ? <div>{node.children.map((child) => renderNode(child, depth + 1))}</div> : null}
            </div>
        )
    }

    // GitHub-style theme classes
    const gutterBg = codeTheme === 'dark' ? 'bg-zinc-950/70' : 'bg-[#f6f8fa]'
    const gutterText = codeTheme === 'dark' ? 'text-zinc-500' : 'text-[#636c76]'
    const codeBg = codeTheme === 'dark' ? 'bg-zinc-900' : 'bg-white'
    const codeText = codeTheme === 'dark' ? 'text-zinc-100' : 'text-foreground'
    const lineHoverBg = codeTheme === 'dark' ? 'hover:bg-zinc-800/50' : 'hover:bg-[#f6f8fa]'
    const truncatedBannerClass = codeTheme === 'dark' ? 'border-zinc-700 bg-amber-500/10 text-amber-200' : 'border-amber-200 bg-amber-50 text-amber-700'

    return (
        <div className="flex flex-col" style={{ height: 'calc(100dvh - 11rem)' }}>
            {/* Page header */}
            <div className="mb-3 flex shrink-0 flex-wrap items-end justify-between gap-3 px-1">
                <div>
                    <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Link href={`/codesets/${projectId}`} className="hover:text-foreground transition-colors">{t('common.backToCodeset')}</Link>
                        <ChevronRight className="h-3.5 w-3.5" />
                        <span className="text-foreground font-medium">{t('files.title')}</span>
                    </nav>
                    <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-foreground">{t('files.title')}</h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">{project?.name ? t('files.subtitleProject', { project: project.name }) : t('files.subtitleFallback')}</p>
                </div>
                <Link href={`/codesets/${projectId}/graph`}>
                    <Button variant="outline" size="sm">{t('common.openGraph')}</Button>
                </Link>
            </div>

            <div className={`grid min-h-0 flex-1 overflow-hidden rounded-lg border transition-all duration-200 ${treeCollapsed ? 'grid-cols-[40px_minmax(0,1fr)]' : 'grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)]'}`}>
                {/* ─── File tree — fixed height, independent scroll ─── */}
                <div className="flex flex-col overflow-hidden border-r transition-all duration-200">
                    {treeCollapsed ? (
                        <div className="flex h-full flex-col items-center py-3 gap-3">
                            <button type="button" onClick={() => setTreeCollapsed(false)} className="inline-flex items-center rounded p-1 text-muted-foreground hover:text-foreground transition-colors" title={locale === 'zh' ? '展开文件树' : 'Expand file tree'}>
                                <PanelLeftOpen className="h-4 w-4" />
                            </button>
                            <span className="text-[10px] text-muted-foreground [writing-mode:vertical-lr]">{t('files.tree')}</span>
                        </div>
                    ) : (
                        <>
                            {/* Tree header */}
                            <div className="shrink-0 px-3 pt-2 pb-2 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-sm font-medium text-foreground">{t('files.tree')}</span>
                                    <div className="flex items-center gap-1.5">
                                        {treeData ? <Badge variant="secondary" className="text-[11px]">{visibleNodeCount} {t('files.items')}</Badge> : null}
                                        <button type="button" onClick={() => setTreeCollapsed(true)} className="inline-flex items-center rounded p-0.5 text-muted-foreground hover:text-foreground transition-colors">
                                            <PanelLeftClose className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>
                                <label className="flex items-center gap-2 rounded-md border bg-background px-2.5 py-1.5">
                                    <Search className="h-3.5 w-3.5 text-muted-foreground" />
                                    <input type="text" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" placeholder={t('files.filterPlaceholder')} value={filter} onChange={(e) => setFilter(e.target.value)} />
                                </label>
                                {/* Graph-only filter toggle */}
                                <label className="flex items-center gap-2 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={graphFilterOn}
                                        onChange={(e) => setGraphFilterOn(e.target.checked)}
                                        className="h-3.5 w-3.5 rounded border-gray-300 accent-primary"
                                    />
                                    <span className="text-xs text-muted-foreground">{locale === 'zh' ? '仅图谱文件' : 'Only graph files'}</span>
                                </label>
                                {treeData ? <p className="text-[11px] text-muted-foreground">{treeData.total_files} files · {treeData.total_dirs} dirs</p> : null}
                            </div>
                            {/* Tree content — scrolls independently */}
                            <div className="min-h-0 flex-1 overflow-auto border-t">
                                {treeLoading ? <p className="px-3 py-2 text-sm text-muted-foreground">{t('files.loadingTree')}</p>
                                : treeError ? <p className="px-3 py-2 text-sm font-medium text-destructive">{t('files.treeLoadError')}</p>
                                : visibleRoot?.children?.length ? <div className="py-1">{visibleRoot.children.map((child) => renderNode(child, 0))}</div>
                                : <p className="px-3 py-2 text-sm text-muted-foreground">{t('files.noFiles')}</p>}
                            </div>
                        </>
                    )}
                </div>

                {/* ─── Content area — fixed height, code scrolls inside ─── */}
                <div className="flex flex-col overflow-hidden">
                    {/* Top bar: breadcrumb + file info + view toggle */}
                    <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
                        <div className="flex items-center gap-1 text-sm min-w-0">
                            {selectedPath ? breadcrumbSegments.map((segment, index) => {
                                const isLast = index === breadcrumbSegments.length - 1
                                return (
                                    <span key={index} className="flex items-center gap-1 min-w-0">
                                        {index > 0 && <span className="text-muted-foreground">/</span>}
                                        <span className={`font-mono truncate ${isLast ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>{segment}</span>
                                    </span>
                                )
                            }) : <span className="text-muted-foreground">{t('files.selectHint')}</span>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            {/* Code/Analysis pill toggle */}
                            {selectedPath && (
                                <div className="inline-flex rounded-full border bg-muted/50 p-0.5">
                                    <button type="button" onClick={() => setViewMode('code')}
                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${viewMode === 'code' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                                        <Code2 className="h-3 w-3" />
                                        {locale === 'zh' ? '代码' : 'Code'}
                                    </button>
                                    <button type="button" onClick={() => setViewMode('analysis')}
                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${viewMode === 'analysis' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                                        <GitBranch className="h-3 w-3" />
                                        {locale === 'zh' ? '分析' : 'Analysis'}
                                    </button>
                                </div>
                            )}
                            {/* File info badges */}
                            {contentData && !contentData.is_binary && viewMode === 'code' && (
                                <>
                                    {contentData.extension ? (
                                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${extensionTone(contentData.extension)}`}>
                                            {contentData.extension.slice(1) || t('common.unknown')}
                                        </span>
                                    ) : null}
                                    <span className="text-[11px] text-muted-foreground">{totalLines} {locale === 'zh' ? '行' : 'lines'}</span>
                                    <span className="text-[11px] text-muted-foreground">{humanizeBytes(contentData.size)}</span>
                                </>
                            )}
                            {/* Theme toggle */}
                            {contentData && !contentData.is_binary && viewMode === 'code' && (
                                <button type="button" onClick={toggleCodeTheme}
                                    className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted transition-colors">
                                    {codeTheme === 'dark' ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Main content */}
                    <div className="min-h-0 flex-1 overflow-hidden">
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
                            contentData.is_binary ? (
                                <div className="m-4 rounded-lg border bg-muted/30 p-5 text-sm text-muted-foreground">
                                    <p className="font-medium text-foreground">{t('files.binaryTitle')}</p>
                                    <p className="mt-1">{t('files.binaryHint')}</p>
                                </div>
                            ) : (
                                <div ref={scrollContainerRef} className={`h-full overflow-auto ${codeBg}`}>
                                    {contentData.truncated && (
                                        <div className={`sticky top-0 z-10 border-b px-4 py-2 text-xs font-medium backdrop-blur-sm ${truncatedBannerClass}`}>{t('files.truncatedHint')}</div>
                                    )}
                                    <table className={`font-mono min-w-full border-separate border-spacing-0 text-[12px] leading-6 ${codeText}`}>
                                        <tbody>
                                            {fileLines.map((line, index) => {
                                                const lineNo = index + 1
                                                const isHighlighted = targetLine === lineNo
                                                return (
                                                    <tr key={`${selectedPath}-${lineNo}`} id={`L${lineNo}`} className={`align-top ${isHighlighted ? 'bg-yellow-200/60 dark:bg-yellow-500/20' : lineHoverBg}`}>
                                                        <td className={`select-none border-r px-4 text-right ${gutterBg} ${gutterText} ${isHighlighted ? 'font-bold' : ''} w-[1%] whitespace-nowrap`}>
                                                            <a href={`#L${lineNo}`} className="hover:underline">{lineNo}</a>
                                                        </td>
                                                        <td className="w-full px-4"><pre className="whitespace-pre-wrap break-words">{line || ' '}</pre></td>
                                                    </tr>
                                                )
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )
                        ) : (
                            <div className="p-6 text-sm text-muted-foreground">{t('files.noContent')}</div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
