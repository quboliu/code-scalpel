import React, { useMemo } from 'react'
import { EDGE_STYLES } from './constants'
import type { FGNode, FGEdge } from './types'

interface EdgeTableProps {
    edges: FGEdge[]
    nodeMap: Map<string, FGNode>
    visibleNodeIds: Set<string>
    tableFilter: string
    locale: string
}

export const EdgeTable = React.memo(function EdgeTable({
    edges, nodeMap, visibleNodeIds, tableFilter, locale,
}: EdgeTableProps) {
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
            <div className="shrink-0 border-b border-[var(--fb-border)] px-3 py-1.5">
                <span className="text-[10px] text-[var(--fb-text-muted)]">{filtered.length} {locale === 'zh' ? '条关系' : 'relationships'}</span>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full text-[11px]">
                    <thead className="sticky top-0 z-10 bg-[var(--fb-bg-secondary)]">
                        <tr className="border-b border-[var(--fb-border)] text-left text-[var(--fb-text-muted)]">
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
                                <tr key={`${e.source}-${e.target}-${e.type}-${i}`} className={`border-b border-[var(--fb-border)] ${bothVisible ? 'bg-[#007fd4]/10' : ''}`}>
                                    <td className="px-2 py-1 font-mono text-[var(--fb-text)] max-w-[140px] truncate">{src?.name || e.source}</td>
                                    <td className="px-2 py-1">
                                        <span className="inline-block rounded px-1.5 py-0.5 text-[10px] font-medium" style={{
                                            backgroundColor: (EDGE_STYLES[e.type]?.color || '#d1d5db') + '20',
                                            color: EDGE_STYLES[e.type]?.color || '#6b7280',
                                        }}>{e.type}</span>
                                    </td>
                                    <td className="px-2 py-1 font-mono text-[var(--fb-text)] max-w-[140px] truncate">{tgt?.name || e.target}</td>
                                    <td className="px-2 py-1 text-center text-[var(--fb-text-muted)]">{isCross ? (locale === 'zh' ? '是' : 'Y') : ''}</td>
                                </tr>
                            )
                        })}
                        {filtered.length === 0 && (
                            <tr><td colSpan={4} className="px-3 py-4 text-center text-[var(--fb-text-muted)]">{locale === 'zh' ? '无匹配结果' : 'No results'}</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    )
})
