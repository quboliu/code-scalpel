'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, GitBranch, RotateCcw, Search, Table2 } from 'lucide-react'
import { FileGraphView } from './file-graph-view'
import { NodeTable } from './node-table'
import { EdgeTable } from './edge-table'
import { NODE_STYLES, DEFAULT_NODE_STYLE, EDGE_STYLES } from './constants'
import { computeDefaultVisible } from './utils'
import type { FileGraphResponse, FGNode, FGEdge } from './types'

interface AnalysisViewProps {
    data: FileGraphResponse
    locale: string
}

export const AnalysisView = React.memo(function AnalysisView({ data, locale }: AnalysisViewProps) {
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
            <div className="relative min-h-0 overflow-hidden transition-all duration-200">
                <div className="flex h-8 shrink-0 items-center gap-2 border-b border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] px-3">
                    <GitBranch className="h-3 w-3 text-[var(--fb-text-muted)]" />
                    <span className="text-[10px] font-medium text-[var(--fb-text-muted)]">{locale === 'zh' ? '图谱' : 'Graph'}</span>
                    <button type="button" onClick={toggleGraphCollapsed} className="ml-auto inline-flex items-center rounded p-0.5 text-[var(--fb-text-muted)] hover:text-[var(--fb-text)] transition-colors">
                        {graphCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                    </button>
                </div>
                {!graphCollapsed && (
                    <div className={`absolute inset-0 top-8 ${layoutAnimating ? 'pointer-events-none' : ''}`}>
                        <FileGraphView allNodes={allNodes} allEdges={allEdges} visibleNodeIds={visibleNodeIds} locale={locale} onNodeClick={handleNodeClick} onEdgeClick={handleEdgeClick} />
                        {selectedNode && (
                            <div className="absolute right-3 top-3 z-20 w-56 rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)]/95 p-2.5 shadow-lg backdrop-blur-sm">
                                <div className="flex items-center justify-between">
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--fb-text)]">
                                        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: (NODE_STYLES[selectedNode.type] || DEFAULT_NODE_STYLE).color }} />
                                        {selectedNode.type}
                                    </span>
                                    <span className={`text-[9px] px-1.5 py-0.5 rounded ${selectedNode.internal ? 'bg-blue-900/40 text-blue-300' : 'bg-[var(--fb-bg-input)] text-[var(--fb-text-muted)]'}`}>
                                        {selectedNode.internal ? (locale === 'zh' ? '内部' : 'Internal') : (locale === 'zh' ? '外部' : 'External')}
                                    </span>
                                </div>
                                <p className="mt-1 text-xs font-medium text-[var(--fb-text)] break-all">{selectedNode.name}</p>
                                {selectedNode.qualified_name && selectedNode.qualified_name !== selectedNode.name && (
                                    <p className="mt-0.5 text-[10px] text-[var(--fb-text-muted)] break-all font-mono">{selectedNode.qualified_name}</p>
                                )}
                                <div className="mt-1.5 space-y-0.5 text-[10px] text-[var(--fb-text-muted)]">
                                    <p className="font-mono truncate">{selectedNode.file}</p>
                                    {selectedNode.start_line > 0 && <p>{locale === 'zh' ? '行' : 'L'}: {selectedNode.start_line}\u2013{selectedNode.end_line}</p>}
                                </div>
                            </div>
                        )}
                        {selectedEdge && !selectedNode && (
                            <div className="absolute right-3 top-3 z-20 w-56 rounded-lg border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)]/95 p-2.5 shadow-lg backdrop-blur-sm">
                                <div className="flex items-center justify-between mb-1.5">
                                    <h3 className="text-xs font-semibold text-[var(--fb-text)]">{locale === 'zh' ? '边属性' : 'Edge Properties'}</h3>
                                    <button type="button" className="flex h-4 w-4 items-center justify-center rounded-full text-[var(--fb-text-muted)] hover:bg-[var(--fb-bg-input)] hover:text-[var(--fb-text)]" onClick={() => setSelectedEdge(null)}>
                                        <span className="text-[10px]">✕</span>
                                    </button>
                                </div>
                                <div className="mt-2 space-y-1.5">
                                    <div className="flex gap-2 text-[10px]">
                                        <span className="w-12 shrink-0 text-[var(--fb-text-muted)] font-medium">{locale === 'zh' ? '类型' : 'Type'}</span>
                                        <span className="inline-block rounded px-1.5 py-0.5 font-medium" style={{
                                            backgroundColor: (EDGE_STYLES[selectedEdge.type]?.color || '#d1d5db') + '20',
                                            color: EDGE_STYLES[selectedEdge.type]?.color || '#6b7280',
                                        }}>{selectedEdge.type}</span>
                                    </div>
                                    <div className="flex gap-2 text-[10px]">
                                        <span className="w-12 shrink-0 text-[var(--fb-text-muted)] font-medium">{locale === 'zh' ? '来源' : 'Source'}</span>
                                        <span className="flex-1 min-w-0">
                                            <button type="button" className="flex items-center gap-1 text-[var(--fb-text)] hover:text-[var(--fb-indicator)] truncate" onClick={() => { const n = nodeMap.get(selectedEdge.source); if (n) { handleNodeClick(n) } }}>
                                                <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: (NODE_STYLES[nodeMap.get(selectedEdge.source)?.type || ''] || DEFAULT_NODE_STYLE).color }} />
                                                <span className="truncate">{nodeMap.get(selectedEdge.source)?.name || selectedEdge.source}</span>
                                            </button>
                                        </span>
                                    </div>
                                    <div className="flex gap-2 text-[10px]">
                                        <span className="w-12 shrink-0 text-[var(--fb-text-muted)] font-medium">{locale === 'zh' ? '目标' : 'Target'}</span>
                                        <span className="flex-1 min-w-0">
                                            <button type="button" className="flex items-center gap-1 text-[var(--fb-text)] hover:text-[var(--fb-indicator)] truncate" onClick={() => { const n = nodeMap.get(selectedEdge.target); if (n) { handleNodeClick(n) } }}>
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
                <div className="group relative z-10 flex h-2 shrink-0 cursor-row-resize items-center justify-center border-y border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] hover:bg-[var(--fb-bg-input)] transition-colors" onMouseDown={handleMouseDown}>
                    <div className="h-0.5 w-10 rounded-full bg-[var(--fb-text-divider)] group-hover:bg-[var(--fb-text-muted)] transition-colors" />
                </div>
            )}

            {/* Table area */}
            <div className="flex min-h-0 flex-col overflow-hidden transition-all duration-200 bg-[var(--fb-bg)]">
                <div className="shrink-0 flex h-8 items-center gap-2 border-b border-[var(--fb-border)] px-3">
                    {!tableCollapsed && (
                        <>
                            <div className="inline-flex rounded-md border border-[var(--fb-border)] bg-[var(--fb-bg-secondary)] p-0.5">
                                {(['internal', 'external', 'edges'] as const).map(tab => (
                                    <button key={tab} type="button" onClick={() => setActiveTab(tab)}
                                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${activeTab === tab ? 'bg-[var(--fb-bg)] text-[var(--fb-text)] shadow-sm' : 'text-[var(--fb-text-muted)] hover:text-[var(--fb-text)]'}`}>
                                        {tab === 'internal' ? <Table2 className="h-3 w-3" /> : tab === 'external' ? <GitBranch className="h-3 w-3" /> : null}
                                        {tab === 'internal' ? `${locale === 'zh' ? '文件内' : 'Internal'} (${internalNodes.length})`
                                            : tab === 'external' ? `${locale === 'zh' ? '外部' : 'External'} (${externalNodes.length})`
                                            : `${locale === 'zh' ? '关系' : 'Edges'} (${allEdges.length})`}
                                    </button>
                                ))}
                            </div>
                            <label className="ml-auto flex items-center gap-1.5 rounded-md border border-[var(--fb-border)] bg-[var(--fb-bg-input)] px-2 py-1">
                                <Search className="h-3 w-3 text-[var(--fb-text-muted)]" />
                                <input type="text" className="w-24 bg-transparent text-[11px] text-[var(--fb-text)] outline-none placeholder:text-[var(--fb-text-muted)]" placeholder={locale === 'zh' ? '筛选...' : 'Filter...'} value={tableFilter} onChange={(e) => setTableFilter(e.target.value)} />
                            </label>
                            <button type="button" onClick={resetDefault} className="inline-flex items-center gap-1 rounded-md border border-[var(--fb-border)] px-2 py-1 text-[10px] font-medium text-[var(--fb-text-muted)] hover:text-[var(--fb-text)] transition-colors">
                                <RotateCcw className="h-3 w-3" />
                            </button>
                        </>
                    )}
                    {tableCollapsed && (
                        <>
                            <Table2 className="h-3 w-3 text-[var(--fb-text-muted)]" />
                            <span className="text-[10px] font-medium text-[var(--fb-text-muted)]">{locale === 'zh' ? '数据表' : 'Tables'}</span>
                        </>
                    )}
                    <button type="button" onClick={toggleTableCollapsed} className={`${tableCollapsed ? 'ml-auto' : ''} inline-flex items-center rounded p-0.5 text-[var(--fb-text-muted)] hover:text-[var(--fb-text)] transition-colors`}>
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
})
