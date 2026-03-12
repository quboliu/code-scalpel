'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
    ChevronDown,
    ChevronRight,
    Code2,
    FileCode2,
    FileText,
    Folder,
    FolderOpen,
    GitBranch,
    Moon,
    Search,
    Sun,
} from 'lucide-react'
import { api, type FileNode, type FileGraphResponse, type FileGraphNode as FGNode } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'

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

/** Try progressively stripping leading path segments to find a relative path that exists in the file tree. */
function resolveRelativePath(absolutePath: string, knownPaths: Set<string>): string | null {
    if (!absolutePath) return null
    // Strip leading slash
    let p = absolutePath.replace(/^\/+/, '')
    // Direct match
    if (knownPaths.has(p)) return p
    // Strip segments from left until match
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
        case '.go':
            return 'bg-cyan-100 text-cyan-800'
        case '.ts':
        case '.tsx':
            return 'bg-sky-100 text-sky-800'
        case '.js':
        case '.jsx':
            return 'bg-amber-100 text-amber-800'
        case '.java':
            return 'bg-orange-100 text-orange-800'
        case '.rs':
            return 'bg-stone-200 text-stone-800'
        case '.py':
            return 'bg-indigo-100 text-indigo-800'
        case '.md':
            return 'bg-emerald-100 text-emerald-800'
        default:
            return 'bg-slate-100 text-slate-700'
    }
}

type CodeTheme = 'dark' | 'light'
type ViewMode = 'code' | 'graph'

// Node type → shape + color (matches graph page)
const FILE_GRAPH_NODE_STYLES: Record<string, { color: string; label: string }> = {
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
const DEFAULT_FILE_NODE_STYLE = { color: '#94a3b8', label: 'Entity' }

const FILE_GRAPH_EDGE_STYLES: Record<string, { color: string; dash?: number[] }> = {
    CALLS:      { color: '#94a3b8' },
    CONTAINS:   { color: '#7c3aed', dash: [6, 3] },
    DEFINES:    { color: '#0891b2', dash: [4, 4] },
    IMPORTS:    { color: '#f59e0b', dash: [8, 4] },
    IMPLEMENTS: { color: '#22c55e', dash: [3, 3] },
    EMBEDS:     { color: '#ea580c', dash: [5, 5] },
    REFERENCES: { color: '#6366f1', dash: [2, 2] },
}

function FileGraphView({
    data,
    locale,
    onNodeClick,
}: {
    data: FileGraphResponse
    locale: string
    onNodeClick?: (node: FGNode) => void
}) {
    const containerRef = useRef<HTMLDivElement>(null)
    const graphRef = useRef<any>(null)
    const [selectedNode, setSelectedNode] = useState<FGNode | null>(null)

    useEffect(() => {
        if (!containerRef.current || !data.nodes.length) return

        let mounted = true
        const init = async () => {
            const { Graph } = await import('@antv/g6')
            if (!mounted || !containerRef.current) return

            // Destroy previous instance
            if (graphRef.current) {
                try { graphRef.current.destroy() } catch (_) {}
                graphRef.current = null
            }

            const width = containerRef.current.clientWidth || 800
            const height = containerRef.current.clientHeight || 600

            const nodes = data.nodes.map((n) => {
                const style = FILE_GRAPH_NODE_STYLES[n.type] || DEFAULT_FILE_NODE_STYLE
                const isInternal = n.internal
                return {
                    id: n.id,
                    data: { ...n },
                    combo: isInternal ? 'internal' : 'external',
                    style: {
                        fill: style.color,
                        fillOpacity: isInternal ? 1 : 0.4,
                        stroke: isInternal ? '#fff' : style.color,
                        lineWidth: isInternal ? 2 : 1.5,
                        lineDash: isInternal ? undefined : [4, 3],
                        size: 28,
                        labelText: n.name.length > 18 ? n.name.slice(0, 16) + '…' : n.name,
                    },
                }
            })

            const edges = data.edges.map((e, i) => {
                const edgeStyle = FILE_GRAPH_EDGE_STYLES[e.type] || { color: '#d1d5db' }
                // Check if this is a cross-boundary edge
                const srcNode = data.nodes.find(n => n.id === e.source)
                const tgtNode = data.nodes.find(n => n.id === e.target)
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

            const hasExternal = data.nodes.some(n => !n.internal)
            const combos = [
                {
                    id: 'internal',
                    data: { label: data.file_path.split('/').pop() || data.file_path },
                    style: {
                        fill: 'rgba(59, 130, 246, 0.04)',
                        stroke: 'rgba(59, 130, 246, 0.25)',
                        lineWidth: 1.5,
                        radius: 12,
                        labelText: data.file_path.split('/').pop() || data.file_path,
                        labelFill: '#3b82f6',
                        labelFontSize: 11,
                        labelFontWeight: 600,
                        labelPlacement: 'top' as const,
                    },
                },
                ...(hasExternal ? [{
                    id: 'external',
                    data: { label: locale === 'zh' ? '外部引用' : 'External' },
                    style: {
                        fill: 'rgba(148, 163, 184, 0.04)',
                        stroke: 'rgba(148, 163, 184, 0.3)',
                        lineWidth: 1,
                        lineDash: [6, 4] as number[],
                        radius: 12,
                        labelText: locale === 'zh' ? '外部引用' : 'External',
                        labelFill: '#94a3b8',
                        labelFontSize: 11,
                        labelPlacement: 'top' as const,
                    },
                }] : []),
            ]

            const graph = new Graph({
                container: containerRef.current,
                width,
                height,
                autoFit: 'view',
                padding: 40,
                behaviors: ['drag-canvas', 'zoom-canvas', 'drag-element'],
                layout: {
                    type: 'combo-combined',
                    innerLayout: { type: 'antv-dagre', rankdir: 'TB', nodesep: 30, ranksep: 50 },
                    outerLayout: { type: 'grid' },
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
                        selected: {
                            stroke: '#f59e0b',
                            lineWidth: 3,
                            shadowColor: '#f59e0b',
                            shadowBlur: 12,
                        },
                    },
                },
                edge: {
                    style: {
                        stroke: (d: any) => d.style?.stroke || '#d1d5db',
                        lineWidth: (d: any) => d.style?.lineWidth || 1,
                        lineDash: (d: any) => d.style?.lineDash,
                        endArrow: true,
                        labelText: (d: any) => d.data?.type || '',
                        labelFontSize: 8,
                        labelFill: '#9ca3af',
                        labelBackground: true,
                        labelBackgroundFill: 'rgba(255,255,255,0.85)',
                        labelBackgroundRadius: 3,
                    },
                },
                combo: {
                    style: {
                        fill: (d: any) => d.style?.fill,
                        stroke: (d: any) => d.style?.stroke,
                        lineWidth: (d: any) => d.style?.lineWidth || 1,
                        lineDash: (d: any) => d.style?.lineDash,
                        radius: (d: any) => d.style?.radius || 8,
                        labelText: (d: any) => d.style?.labelText || '',
                        labelFill: (d: any) => d.style?.labelFill || '#666',
                        labelFontSize: (d: any) => d.style?.labelFontSize || 11,
                        labelFontWeight: (d: any) => d.style?.labelFontWeight || 400,
                        labelPlacement: 'top' as const,
                    },
                },
            })

            graph.on('node:click', (e: any) => {
                const nodeId = e?.target?.id
                if (!nodeId) return
                const found = data.nodes.find(n => n.id === nodeId)
                if (found) {
                    setSelectedNode(found)
                    onNodeClick?.(found)
                }
                // Highlight
                try {
                    data.nodes.forEach(n => { try { graph.setElementState(n.id, []) } catch (_) {} })
                    graph.setElementState(nodeId, ['selected'])
                } catch (_) {}
            })

            graph.on('canvas:click', () => {
                setSelectedNode(null)
                data.nodes.forEach(n => { try { graph.setElementState(n.id, []) } catch (_) {} })
            })

            graph.setData({ nodes, edges, combos })
            graph.render()

            graphRef.current = graph

            // Stop layout after settling
            setTimeout(() => {
                if (graph && typeof graph.stopLayout === 'function') {
                    graph.stopLayout()
                }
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
    }, [data, locale, onNodeClick])

    // Resize handler
    useEffect(() => {
        const handleResize = () => {
            if (!containerRef.current || !graphRef.current) return
            graphRef.current.setSize([containerRef.current.clientWidth, containerRef.current.clientHeight])
        }
        window.addEventListener('resize', handleResize)
        return () => window.removeEventListener('resize', handleResize)
    }, [])

    // Collect visible types for legend
    const visibleTypes = useMemo(() => {
        const types = new Set<string>()
        data.nodes.forEach(n => types.add(n.type))
        return Array.from(types).sort()
    }, [data.nodes])

    return (
        <div className="flex h-full flex-col">
            {/* Legend */}
            <div className="shrink-0 flex flex-wrap items-center gap-3 border-b bg-muted/30 px-4 py-2">
                <span className="text-[11px] font-medium text-muted-foreground">
                    {locale === 'zh' ? '图例' : 'Legend'}:
                </span>
                {visibleTypes.map(type => {
                    const s = FILE_GRAPH_NODE_STYLES[type] || DEFAULT_FILE_NODE_STYLE
                    return (
                        <span key={type} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: s.color }} />
                            {s.label}
                        </span>
                    )
                })}
                <span className="mx-1 text-muted-foreground/40">|</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="inline-block h-3 w-3 rounded-full border-2 border-blue-500 bg-blue-500" />
                    {locale === 'zh' ? '文件内' : 'Internal'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="inline-block h-3 w-3 rounded-full border-2 border-dashed border-slate-400 bg-slate-400/40" />
                    {locale === 'zh' ? '外部' : 'External'}
                </span>
                <span className="ml-auto text-[11px] text-muted-foreground">
                    {data.internal_count} {locale === 'zh' ? '内部' : 'internal'} · {data.external_count} {locale === 'zh' ? '外部' : 'external'}
                    {data.truncated ? ` (${locale === 'zh' ? '已截断' : 'truncated'})` : ''}
                </span>
            </div>
            {/* Graph container */}
            <div className="relative min-h-0 flex-1">
                <div ref={containerRef} className="h-full w-full" />
                {/* Node detail panel */}
                {selectedNode && (
                    <div className="absolute right-3 top-3 z-10 w-64 rounded-lg border bg-background/95 p-3 shadow-lg backdrop-blur-sm">
                        <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                <span
                                    className="inline-block h-2.5 w-2.5 rounded-full"
                                    style={{ backgroundColor: (FILE_GRAPH_NODE_STYLES[selectedNode.type] || DEFAULT_FILE_NODE_STYLE).color }}
                                />
                                {selectedNode.type}
                            </span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded ${selectedNode.internal ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                                {selectedNode.internal ? (locale === 'zh' ? '文件内' : 'Internal') : (locale === 'zh' ? '外部' : 'External')}
                            </span>
                        </div>
                        <p className="mt-1.5 text-sm font-medium text-foreground break-all">{selectedNode.name}</p>
                        {selectedNode.qualified_name && selectedNode.qualified_name !== selectedNode.name && (
                            <p className="mt-0.5 text-[11px] text-muted-foreground break-all font-mono">{selectedNode.qualified_name}</p>
                        )}
                        <div className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                            <p className="font-mono">{selectedNode.file}</p>
                            {selectedNode.start_line > 0 && (
                                <p>{locale === 'zh' ? '行' : 'Lines'}: {selectedNode.start_line}–{selectedNode.end_line}</p>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}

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

    useEffect(() => {
        setHasScrolled(false)
    }, [selectedPath, targetLine])

    useEffect(() => {
        const stored = typeof window !== 'undefined' ? window.localStorage.getItem('files.code-theme') : null
        if (stored === 'dark' || stored === 'light') {
            setCodeTheme(stored)
        }
    }, [])

    const { data: project } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const {
        data: treeData,
        isLoading: treeLoading,
        error: treeError,
    } = useQuery({
        queryKey: ['file-tree', projectId],
        queryFn: () => api.files.tree(projectId),
    })

    const knownFilePaths = useMemo(() => {
        const paths = new Set<string>()
        if (treeData?.root) collectAllFilePaths(treeData.root, paths)
        return paths
    }, [treeData])

    const {
        data: contentData,
        isLoading: contentLoading,
        error: contentError,
    } = useQuery({
        queryKey: ['file-content', projectId, selectedPath],
        queryFn: () => api.files.content(projectId, selectedPath || ''),
        // Only fetch content when path is valid (exists in tree) or tree hasn't loaded yet
        enabled: !!selectedPath && (knownFilePaths.size === 0 || knownFilePaths.has(selectedPath)),
    })

    const {
        data: fileGraphData,
        isLoading: fileGraphLoading,
    } = useQuery({
        queryKey: ['file-graph', projectId, selectedPath],
        queryFn: () => api.graph.fileGraph(projectId, selectedPath || ''),
        enabled: viewMode === 'graph' && !!selectedPath,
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

    // Resolve absolute paths (from graph entities) to relative paths in the file tree
    useEffect(() => {
        if (!selectedPath || knownFilePaths.size === 0) return
        if (knownFilePaths.has(selectedPath)) return // already valid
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
            const filteredChildren = node.children
                .map(filterNode)
                .filter((child): child is FileNode => child !== null)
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
    const codeSurfaceClass =
        codeTheme === 'dark'
            ? 'bg-zinc-900 text-zinc-100'
            : 'bg-background text-foreground'
    const lineNumberClass =
        codeTheme === 'dark'
            ? 'border-zinc-800 bg-zinc-950/70 text-zinc-500'
            : 'border-border bg-muted text-muted-foreground'
    const truncatedBannerClass =
        codeTheme === 'dark'
            ? 'border-zinc-700 bg-amber-500/10 text-amber-200'
            : 'border-amber-200 bg-amber-50 text-amber-700'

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
        if (typeof window !== 'undefined') {
            window.localStorage.setItem('files.code-theme', nextTheme)
        }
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
                    className={`flex w-full items-center gap-2 rounded-md py-1.5 text-left text-sm transition-colors ${
                        isSelected ? 'bg-accent text-accent-foreground' : 'text-foreground hover:bg-muted'
                    }`}
                    style={{ paddingLeft: `${depth * 14 + 8}px` }}
                    onClick={() => {
                        if (isDir) toggleExpand(node.path)
                        else updateSelectedPath(node.path)
                    }}
                >
                    {isDir ? (
                        isExpanded ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    ) : (
                        <span className="w-4" />
                    )}
                    {isDir ? (
                        isExpanded ? <FolderOpen className="h-4 w-4 text-amber-600" /> : <Folder className="h-4 w-4 text-amber-600" />
                    ) : (
                        <FileText className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="truncate">{node.name}</span>
                    {!isDir && typeof node.size === 'number' ? (
                        <span className="ml-auto pr-2 text-[11px] text-muted-foreground">{humanizeBytes(node.size)}</span>
                    ) : null}
                </button>

                {isDir && isExpanded && node.children?.length ? (
                    <div>{node.children.map((child) => renderNode(child, depth + 1))}</div>
                ) : null}
            </div>
        )
    }

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
            <div className="mb-4 flex shrink-0 flex-wrap items-end justify-between gap-3 px-1">
                <div>
                    <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Link href={`/projects/${projectId}`} className="hover:text-foreground transition-colors">
                            {t('common.backToProject')}
                        </Link>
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

            <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-[300px_minmax(0,1fr)]">
                <Card className="flex min-h-0 flex-col overflow-hidden">
                    <CardHeader className="pb-3">
                        <div className="flex items-center justify-between gap-3">
                            <CardTitle className="text-sm">{t('files.tree')}</CardTitle>
                            {treeData ? (
                                <Badge variant="secondary" className="text-[11px]">
                                    {visibleNodeCount} {t('files.items')}
                                </Badge>
                            ) : null}
                        </div>
                        <label className="mt-2 flex items-center gap-2 rounded-md border bg-background px-3 py-1.5">
                            <Search className="h-4 w-4 text-muted-foreground" />
                            <input
                                type="text"
                                className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                                placeholder={t('files.filterPlaceholder')}
                                value={filter}
                                onChange={(e) => setFilter(e.target.value)}
                            />
                        </label>
                        {treeData ? (
                            <p className="text-xs text-muted-foreground">
                                {treeData.total_files} files · {treeData.total_dirs} directories
                            </p>
                        ) : null}
                    </CardHeader>
                    <CardContent className="min-h-0 flex-1 overflow-hidden pt-0">
                        {treeLoading ? (
                            <p className="text-sm text-muted-foreground">{t('files.loadingTree')}</p>
                        ) : treeError ? (
                            <p className="text-sm font-medium text-destructive">{t('files.treeLoadError')}</p>
                        ) : visibleRoot?.children?.length ? (
                            <div className="h-full overflow-auto pr-1">
                                {visibleRoot.children.map((child) => renderNode(child, 0))}
                            </div>
                        ) : (
                            <p className="text-sm text-muted-foreground">{t('files.noFiles')}</p>
                        )}
                    </CardContent>
                </Card>

                <Card className="flex min-h-0 flex-col overflow-hidden">
                    <CardHeader className="shrink-0 border-b pb-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-sm">
                                    {viewMode === 'code' ? <FileCode2 className="h-4 w-4 text-primary" /> : <GitBranch className="h-4 w-4 text-primary" />}
                                    {viewMode === 'code' ? t('files.preview') : (locale === 'zh' ? '图谱视图' : 'Graph View')}
                                </CardTitle>
                                <p className="mt-1 text-sm text-muted-foreground">{selectedPath || t('files.selectHint')}</p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {/* View mode toggle */}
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
                                            onClick={() => setViewMode('graph')}
                                            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${viewMode === 'graph' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                                        >
                                            <GitBranch className="h-3 w-3" />
                                            {locale === 'zh' ? '图谱' : 'Graph'}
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
                                        <Badge variant="secondary" className="text-[11px]">
                                            {t('files.totalLinesCompact', { count: totalLines })}
                                        </Badge>
                                        <Badge variant="secondary" className="text-[11px]">
                                            {humanizeBytes(contentData.size)}
                                        </Badge>
                                    </>
                                ) : null}
                            </div>
                        </div>

                        {selectedPath ? (
                            <div className="mt-3 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                                {breadcrumbSegments.map((segment, index) => {
                                    const segmentPath = breadcrumbSegments.slice(0, index + 1).join('/')
                                    const isLast = index === breadcrumbSegments.length - 1
                                    return (
                                        <div key={segmentPath} className="flex items-center gap-1">
                                            {index > 0 ? <span>/</span> : null}
                                            <span className={`font-mono rounded px-1.5 py-0.5 ${isLast ? 'bg-accent text-accent-foreground font-medium' : 'text-muted-foreground'}`}>
                                                {segment}
                                            </span>
                                        </div>
                                    )
                                })}
                            </div>
                        ) : null}
                    </CardHeader>
                    <CardContent className="min-h-0 flex-1 p-0">
                        {!selectedPath ? (
                            <div className="m-4 rounded-lg border border-dashed bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                                {t('files.pickFile')}
                            </div>
                        ) : viewMode === 'graph' ? (
                            fileGraphLoading ? (
                                <div className="p-6 text-sm text-muted-foreground">
                                    {locale === 'zh' ? '正在加载图谱数据...' : 'Loading graph data...'}
                                </div>
                            ) : fileGraphData && fileGraphData.nodes.length > 0 ? (
                                <FileGraphView
                                    data={fileGraphData}
                                    locale={locale}
                                    onNodeClick={(node) => {
                                        if (node.internal && node.start_line > 0) {
                                            // Clicking internal node with line info: allow jumping to code view
                                        }
                                    }}
                                />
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
                                            <div className={`sticky top-0 z-10 border-b px-4 py-2 text-xs font-medium backdrop-blur-sm ${truncatedBannerClass}`}>
                                                {t('files.truncatedHint')}
                                            </div>
                                        ) : null}
                                        <table className={`font-mono min-w-full border-separate border-spacing-0 text-[12px] leading-6 ${codeTheme === 'dark' ? 'text-zinc-100' : 'text-foreground'}`}>
                                            <tbody>
                                                {fileLines.map((line, index) => {
                                                    const lineNo = index + 1
                                                    const isHighlighted = targetLine === lineNo
                                                    return (
                                                    <tr key={`${selectedPath}-${lineNo}`} id={`L${lineNo}`} className={`align-top ${isHighlighted ? 'bg-yellow-200/60 dark:bg-yellow-500/20' : ''}`}>
                                                        <td className={`select-none border-r px-4 text-right ${lineNumberClass} ${isHighlighted ? 'font-bold' : ''}`}>
                                                            {lineNo}
                                                        </td>
                                                        <td className="w-full px-4">
                                                            <pre className="whitespace-pre-wrap break-words">{line || ' '}</pre>
                                                        </td>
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
