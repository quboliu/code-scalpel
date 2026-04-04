'use client'

import { useRef, useState } from 'react'
import { X, Maximize2, TableIcon, GitBranch, Plus } from 'lucide-react'
import type { KGNode, KGEdge } from '../_lib/types'
import { getNodeTypeStyle } from '../_lib/types'
import { KGGraphRenderer } from '@/components/kg-graph'
import type { GraphRendererHandle } from '@/components/kg-graph'
import type { AnalysisGraphResult } from '../_lib/analysisToGraph'

type AnalysisResultPanelProps = {
    result: AnalysisGraphResult
    loading?: boolean
    error?: string
    onClose: () => void
    /** Merge nodes/edges into the main graph */
    onMergeToMainGraph?: (nodes: KGNode[], edges: KGEdge[]) => void
    locale: string
}

export function AnalysisResultPanel({
    result, loading, error, onClose, onMergeToMainGraph, locale,
}: AnalysisResultPanelProps) {
    const graphRef = useRef<GraphRendererHandle>(null)
    const [view, setView] = useState<'graph' | 'table'>('graph')
    const zh = locale === 'zh'

    if (loading) {
        return (
            <aside className="flex w-[380px] shrink-0 flex-col border-l bg-card">
                <header className="flex items-center justify-between border-b px-4 py-2">
                    <span className="text-sm font-medium">{zh ? '分析中...' : 'Analyzing...'}</span>
                    <button type="button" onClick={onClose} className="rounded p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
                </header>
                <div className="flex flex-1 items-center justify-center">
                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                </div>
            </aside>
        )
    }

    if (error) {
        return (
            <aside className="flex w-[380px] shrink-0 flex-col border-l bg-card">
                <header className="flex items-center justify-between border-b px-4 py-2">
                    <span className="text-sm font-medium text-destructive">{zh ? '分析失败' : 'Analysis Failed'}</span>
                    <button type="button" onClick={onClose} className="rounded p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
                </header>
                <div className="flex flex-1 items-center justify-center p-4">
                    <p className="text-sm text-muted-foreground">{error}</p>
                </div>
            </aside>
        )
    }

    if (result.nodes.length === 0) {
        return (
            <aside className="flex w-[380px] shrink-0 flex-col border-l bg-card">
                <header className="flex items-center justify-between border-b px-4 py-2">
                    <span className="text-sm font-medium">{result.title}</span>
                    <button type="button" onClick={onClose} className="rounded p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
                </header>
                <div className="flex flex-1 items-center justify-center p-4">
                    <p className="text-sm text-muted-foreground">{zh ? '未找到结果' : 'No results found'}</p>
                </div>
            </aside>
        )
    }

    return (
        <aside className="flex w-[380px] shrink-0 flex-col border-l bg-card">
            {/* Header */}
            <header className="flex items-center justify-between border-b px-4 py-2">
                <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{result.title}</p>
                    {result.subtitle && <p className="truncate text-xs text-muted-foreground">{result.subtitle}</p>}
                </div>
                <div className="flex items-center gap-1">
                    {/* View toggle */}
                    <button type="button" onClick={() => setView('graph')} title={zh ? '图谱视图' : 'Graph View'}
                        className={`rounded p-1 ${view === 'graph' ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'}`}>
                        <GitBranch className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => setView('table')} title={zh ? '表格视图' : 'Table View'}
                        className={`rounded p-1 ${view === 'table' ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'}`}>
                        <TableIcon className="h-3.5 w-3.5" />
                    </button>
                    {/* Merge button */}
                    {onMergeToMainGraph && (
                        <button type="button" onClick={() => onMergeToMainGraph(result.nodes, result.edges)}
                            title={zh ? '合并到主图' : 'Merge to main graph'}
                            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-primary">
                            <Plus className="h-3.5 w-3.5" />
                        </button>
                    )}
                    <button type="button" onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-muted">
                        <X className="h-4 w-4" />
                    </button>
                </div>
            </header>

            {/* Stats bar */}
            <div className="flex items-center gap-3 border-b px-4 py-1.5 text-[11px] text-muted-foreground">
                <span>{result.nodes.length} {zh ? '节点' : 'nodes'}</span>
                <span>{result.edges.length} {zh ? '边' : 'edges'}</span>
            </div>

            {/* Content */}
            {view === 'graph' ? (
                <div className="relative flex-1 overflow-hidden" style={{ minHeight: 280 }}>
                    <KGGraphRenderer
                        ref={graphRef}
                        nodes={result.nodes}
                        edges={result.edges}
                        layout={{ type: 'dagre', rankdir: 'TB', nodesep: 40, ranksep: 50 }}
                    />
                </div>
            ) : (
                <div className="flex-1 overflow-auto">
                    {/* Nodes table */}
                    <div className="px-3 py-2">
                        <h4 className="mb-1 text-xs font-medium text-muted-foreground">{zh ? '节点' : 'Nodes'}</h4>
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="border-b text-left text-muted-foreground">
                                    <th className="py-1 pr-2">{zh ? '类型' : 'Type'}</th>
                                    <th className="py-1 pr-2">{zh ? '名称' : 'Name'}</th>
                                    <th className="py-1">{zh ? '包' : 'Package'}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {result.nodes.map(n => {
                                    const style = getNodeTypeStyle(n.type)
                                    return (
                                        <tr key={n.id} className="border-b border-border/50 hover:bg-muted/50">
                                            <td className="py-1 pr-2">
                                                <span className="inline-flex items-center gap-1">
                                                    <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: style.color }} />
                                                    <span className="text-muted-foreground">{n.type || 'Entity'}</span>
                                                </span>
                                            </td>
                                            <td className="py-1 pr-2 font-mono">{n.displayLabel}</td>
                                            <td className="py-1 text-muted-foreground">{n.package}</td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Edges table */}
                    <div className="px-3 py-2">
                        <h4 className="mb-1 text-xs font-medium text-muted-foreground">{zh ? '关系' : 'Edges'}</h4>
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="border-b text-left text-muted-foreground">
                                    <th className="py-1 pr-2">{zh ? '来源' : 'Source'}</th>
                                    <th className="py-1 pr-2">{zh ? '关系' : 'Relation'}</th>
                                    <th className="py-1">{zh ? '目标' : 'Target'}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {result.edges.map((e, i) => {
                                    const srcNode = result.nodes.find(n => n.id === e.source)
                                    const tgtNode = result.nodes.find(n => n.id === e.target)
                                    return (
                                        <tr key={`${e.source}-${e.target}-${i}`} className="border-b border-border/50 hover:bg-muted/50">
                                            <td className="py-1 pr-2 font-mono">{srcNode?.displayLabel || e.source}</td>
                                            <td className="py-1 pr-2">
                                                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">{e.label}</span>
                                            </td>
                                            <td className="py-1 font-mono">{tgtNode?.displayLabel || e.target}</td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </aside>
    )
}
