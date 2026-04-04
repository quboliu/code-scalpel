'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { X, Search, ChevronUp, ChevronDown, Crosshair } from 'lucide-react'
import type { KGNode } from '../_lib/types'
import { getNodeTypeStyle } from '../_lib/types'

type InlineCatalogPanelProps = {
    /** All nodes in the graph (not just visible) */
    allNodes: KGNode[]
    /** Set of currently visible node IDs */
    visibleNodeIds: Set<string>
    /** Currently selected node ID (from graph click) */
    selectedNodeId?: string | null
    /** Callback when user clicks a row in the table */
    onSelectNode: (nodeId: string) => void
    /** Callback to focus a node in the graph */
    onFocusNode: (nodeId: string) => void
    onClose: () => void
    locale: string
}

export function InlineCatalogPanel({
    allNodes, visibleNodeIds, selectedNodeId,
    onSelectNode, onFocusNode, onClose, locale,
}: InlineCatalogPanelProps) {
    const zh = locale === 'zh'
    const [search, setSearch] = useState('')
    const [typeFilter, setTypeFilter] = useState<string>('')
    const [sortField, setSortField] = useState<'name' | 'type' | 'package'>('name')
    const [sortAsc, setSortAsc] = useState(true)
    const selectedRowRef = useRef<HTMLTableRowElement>(null)

    // Filter and sort nodes
    const filteredNodes = allNodes
        .filter(n => visibleNodeIds.has(n.id))
        .filter(n => !typeFilter || n.type === typeFilter)
        .filter(n => {
            if (!search || search.length < 2) return true
            const lq = search.toLowerCase()
            return n.label.toLowerCase().includes(lq) || n.displayLabel.toLowerCase().includes(lq) || n.package.toLowerCase().includes(lq)
        })
        .sort((a, b) => {
            let cmp = 0
            switch (sortField) {
                case 'name': cmp = a.displayLabel.localeCompare(b.displayLabel); break
                case 'type': cmp = (a.type || '').localeCompare(b.type || ''); break
                case 'package': cmp = a.package.localeCompare(b.package); break
            }
            return sortAsc ? cmp : -cmp
        })

    // Collect unique types for filter
    const types = Array.from(new Set(allNodes.filter(n => visibleNodeIds.has(n.id)).map(n => n.type || 'Unknown'))).sort()

    // Scroll selected row into view
    useEffect(() => {
        if (selectedRowRef.current) {
            selectedRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        }
    }, [selectedNodeId])

    const toggleSort = useCallback((field: 'name' | 'type' | 'package') => {
        if (sortField === field) setSortAsc(!sortAsc)
        else { setSortField(field); setSortAsc(true) }
    }, [sortField, sortAsc])

    const SortIcon = ({ field }: { field: string }) => {
        if (sortField !== field) return null
        return sortAsc ? <ChevronUp className="inline h-3 w-3" /> : <ChevronDown className="inline h-3 w-3" />
    }

    return (
        <div className="flex flex-col border-t bg-card" style={{ height: 240 }}>
            {/* Header */}
            <div className="flex items-center justify-between border-b px-3 py-1.5">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-medium">
                        {zh ? '节点目录' : 'Node Catalog'}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                        {filteredNodes.length}/{visibleNodeIds.size}
                    </span>
                </div>
                <div className="flex items-center gap-1.5">
                    {/* Type filter */}
                    <select
                        value={typeFilter}
                        onChange={e => setTypeFilter(e.target.value)}
                        className="h-6 rounded border bg-background px-1.5 text-[11px] outline-none"
                    >
                        <option value="">{zh ? '全部类型' : 'All Types'}</option>
                        {types.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    {/* Search */}
                    <div className="relative">
                        <Search className="absolute left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder={zh ? '搜索...' : 'Search...'}
                            className="h-6 w-32 rounded border bg-background pl-6 pr-2 text-[11px] outline-none focus:border-primary"
                        />
                    </div>
                    <button type="button" onClick={onClose} className="rounded p-0.5 text-muted-foreground hover:bg-muted">
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-auto">
                <table className="w-full text-[11px]">
                    <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm">
                        <tr>
                            <th className="cursor-pointer px-2 py-1 text-left font-medium text-muted-foreground" onClick={() => toggleSort('type')}>
                                {zh ? '类型' : 'Type'} <SortIcon field="type" />
                            </th>
                            <th className="cursor-pointer px-2 py-1 text-left font-medium text-muted-foreground" onClick={() => toggleSort('name')}>
                                {zh ? '名称' : 'Name'} <SortIcon field="name" />
                            </th>
                            <th className="cursor-pointer px-2 py-1 text-left font-medium text-muted-foreground" onClick={() => toggleSort('package')}>
                                {zh ? '包' : 'Package'} <SortIcon field="package" />
                            </th>
                            <th className="w-8 px-1 py-1"></th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredNodes.map(n => {
                            const style = getNodeTypeStyle(n.type)
                            const isSelected = n.id === selectedNodeId
                            return (
                                <tr
                                    key={n.id}
                                    ref={isSelected ? selectedRowRef : undefined}
                                    className={`cursor-pointer border-b border-border/30 transition-colors ${
                                        isSelected
                                            ? 'bg-primary/10 text-primary'
                                            : 'hover:bg-muted/50'
                                    }`}
                                    onClick={() => onSelectNode(n.id)}
                                >
                                    <td className="px-2 py-1">
                                        <span className="inline-flex items-center gap-1">
                                            <span className="inline-block h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: style.color }} />
                                            <span className="text-muted-foreground">{n.type || 'Entity'}</span>
                                        </span>
                                    </td>
                                    <td className="px-2 py-1 font-mono truncate max-w-[200px]" title={n.label}>
                                        {n.displayLabel}
                                    </td>
                                    <td className="px-2 py-1 text-muted-foreground truncate max-w-[150px]" title={n.package}>
                                        {n.package}
                                    </td>
                                    <td className="px-1 py-1">
                                        <button
                                            type="button"
                                            onClick={e => { e.stopPropagation(); onFocusNode(n.id) }}
                                            title={zh ? '在图中定位' : 'Focus in graph'}
                                            className="rounded p-0.5 text-muted-foreground hover:text-primary hover:bg-muted"
                                        >
                                            <Crosshair className="h-3 w-3" />
                                        </button>
                                    </td>
                                </tr>
                            )
                        })}
                        {filteredNodes.length === 0 && (
                            <tr>
                                <td colSpan={4} className="px-3 py-4 text-center text-xs text-muted-foreground">
                                    {zh ? '无匹配节点' : 'No matching nodes'}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    )
}
