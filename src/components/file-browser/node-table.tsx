import React, { useEffect, useMemo, useRef } from 'react'
import { NODE_STYLES, DEFAULT_NODE_STYLE } from './constants'
import type { FGNode } from './types'

interface NodeTableProps {
    nodes: FGNode[]
    visibleNodeIds: Set<string>
    selectedNodeId: string | null
    tableFilter: string
    locale: string
    onToggle: (id: string) => void
    onSelectAll: () => void
    onClearAll: () => void
    onRowClick: (node: FGNode) => void
}

export const NodeTable = React.memo(function NodeTable({
    nodes, visibleNodeIds, selectedNodeId, tableFilter, locale,
    onToggle, onSelectAll, onClearAll, onRowClick,
}: NodeTableProps) {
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
            <div className="shrink-0 flex items-center gap-2 border-b border-[var(--fb-border)] px-3 py-1.5">
                <span className="text-[10px] text-[var(--fb-text-muted)]">{checkedCount}/{filtered.length} {locale === 'zh' ? '已选' : 'selected'}</span>
                <button type="button" onClick={onSelectAll} className="text-[10px] text-[var(--fb-indicator)] hover:underline">{locale === 'zh' ? '全选' : 'All'}</button>
                <button type="button" onClick={onClearAll} className="text-[10px] text-[var(--fb-indicator)] hover:underline">{locale === 'zh' ? '清空' : 'None'}</button>
            </div>
            <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto">
                <table className="w-full text-[11px]">
                    <thead className="sticky top-0 z-10 bg-[var(--fb-bg-secondary)]">
                        <tr className="border-b border-[var(--fb-border)] text-left text-[var(--fb-text-muted)]">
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
                                    className={`border-b border-[var(--fb-border)] cursor-pointer transition-colors ${isSelected ? 'bg-[var(--fb-bg-selection)]' : isVisible ? 'bg-[#007fd4]/10' : 'hover:bg-[var(--fb-bg-hover)]'}`}
                                    onClick={() => onRowClick(n)}>
                                    <td className="px-2 py-1" onClick={(e) => e.stopPropagation()}>
                                        <input type="checkbox" checked={isVisible} onChange={() => onToggle(n.id)} className="h-3.5 w-3.5 rounded accent-[var(--fb-indicator)]" />
                                    </td>
                                    <td className="px-2 py-1 text-[var(--fb-text)]">
                                        <span className="inline-flex items-center gap-1">
                                            <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: (NODE_STYLES[n.type] || DEFAULT_NODE_STYLE).color }} />
                                            <span className="font-medium">{n.type}</span>
                                        </span>
                                    </td>
                                    <td className="px-2 py-1 font-mono text-[var(--fb-text)] max-w-[180px] truncate">{n.name}</td>
                                    <td className="hidden px-2 py-1 font-mono text-[var(--fb-text-muted)] max-w-[200px] truncate lg:table-cell">{n.qualified_name}</td>
                                    <td className="px-2 py-1 text-[var(--fb-text-muted)]">{n.start_line > 0 ? `${n.start_line}\u2013${n.end_line}` : '\u2013'}</td>
                                </tr>
                            )
                        })}
                        {filtered.length === 0 && (
                            <tr><td colSpan={5} className="px-3 py-4 text-center text-[var(--fb-text-muted)]">{locale === 'zh' ? '无匹配结果' : 'No results'}</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    )
})
