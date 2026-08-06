import React, { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { AnalysisCallerInfo, AnalysisEntity } from '@/lib/api'
import { X, ArrowDownRight, ArrowUpRight, Loader2 } from 'lucide-react'
import { FileIcon } from './file-icon'

interface ReferencesPanelProps {
    projectId: string
    entityId: string
    entityName: string
    entityKind: string
    locale: string
    onClose: () => void
    onNavigate: (file: string, line: number) => void
}

interface RefItem {
    id: string
    name: string
    kind: string
    file: string
    startLine: number
    direction: 'caller' | 'callee'
}

interface RefGroup {
    file: string
    items: RefItem[]
}

function groupByFile(items: RefItem[]): RefGroup[] {
    const map: Record<string, RefItem[]> = {}
    for (const item of items) {
        const f = item.file || 'unknown'
        if (!map[f]) map[f] = []
        map[f].push(item)
    }
    return Object.entries(map)
        .map(([file, items]) => ({ file, items }))
        .sort((a, b) => a.file.localeCompare(b.file))
}

function toRefItems(
    callers: AnalysisCallerInfo[] | AnalysisEntity[] | undefined,
    direction: 'caller' | 'callee',
): RefItem[] {
    if (!callers) return []
    return callers
        .filter(c => c.file && c.start_line)
        .map(c => ({
            id: c.id,
            name: c.name,
            kind: c.kind,
            file: c.file!,
            startLine: c.start_line!,
            direction,
        }))
}

export const ReferencesPanel = React.memo(function ReferencesPanel({
    projectId,
    entityId,
    entityName,
    entityKind,
    locale,
    onClose,
    onNavigate,
}: ReferencesPanelProps) {
    const isFunctionLike = ['Function', 'Method'].includes(entityKind)

    // For functions: use callers + callees
    const { data: callersData, isLoading: callersLoading } = useQuery({
        queryKey: ['ref-callers', projectId, entityId],
        queryFn: () => api.graph.analysis.callers(projectId, entityId, 2),
        enabled: isFunctionLike,
        staleTime: 3 * 60 * 1000,
    })

    const { data: calleesData, isLoading: calleesLoading } = useQuery({
        queryKey: ['ref-callees', projectId, entityId],
        queryFn: () => api.graph.analysis.callees(projectId, entityId, 2),
        enabled: isFunctionLike,
        staleTime: 3 * 60 * 1000,
    })

    // For non-functions: use impact analysis
    const { data: impactData, isLoading: impactLoading } = useQuery({
        queryKey: ['ref-impact', projectId, entityId],
        queryFn: () => api.graph.analysis.impact(projectId, entityId, 2),
        enabled: !isFunctionLike,
        staleTime: 3 * 60 * 1000,
    })

    const isLoading = isFunctionLike ? (callersLoading || calleesLoading) : impactLoading

    const refs = useMemo(() => {
        if (isFunctionLike) {
            return [
                ...toRefItems(callersData, 'caller'),
                ...toRefItems(calleesData, 'callee'),
            ]
        }
        if (impactData) {
            return [
                ...toRefItems(impactData.direct_callers, 'caller'),
                ...toRefItems(impactData.readers, 'caller'),
                ...toRefItems(impactData.writers, 'callee'),
            ]
        }
        return []
    }, [isFunctionLike, callersData, calleesData, impactData])

    const groups = useMemo(() => groupByFile(refs), [refs])

    return (
        <div className="flex h-[200px] flex-col border-t border-[var(--fb-border)] bg-[var(--fb-bg)]">
            {/* Header */}
            <div className="flex h-[28px] shrink-0 items-center justify-between bg-[var(--fb-bg-secondary)] px-3">
                <div className="flex items-center gap-2 text-[11px]">
                    <span className="font-semibold uppercase tracking-wider text-[var(--fb-text-heading)]">
                        {locale === 'zh' ? '引用' : 'References'}
                    </span>
                    <span className="text-[var(--fb-text)]">{entityName}</span>
                    {!isLoading && (
                        <span className="text-[var(--fb-text-muted)]">({refs.length})</span>
                    )}
                </div>
                <button
                    type="button"
                    className="flex h-5 w-5 items-center justify-center rounded hover:bg-[var(--fb-bg-input)] text-[var(--fb-text-muted)] hover:text-[var(--fb-text)]"
                    onClick={onClose}
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>

            {/* Content */}
            <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
                {isLoading ? (
                    <div className="flex items-center gap-2 px-3 py-4 text-[12px] text-[var(--fb-text-muted)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {locale === 'zh' ? '加载中...' : 'Loading...'}
                    </div>
                ) : refs.length === 0 ? (
                    <div className="px-3 py-4 text-[12px] text-[var(--fb-text-muted)]">
                        {locale === 'zh' ? '未找到引用' : 'No references found'}
                    </div>
                ) : (
                    groups.map(group => (
                        <div key={group.file} className="mb-0.5">
                            <div className="flex items-center gap-1.5 px-3 py-1 text-[11px] text-[var(--fb-text-heading)] bg-[var(--fb-bg-secondary)]/50">
                                <FileIcon name={group.file.split('/').pop() || ''} className="h-3.5 w-3.5" />
                                <span className="truncate">{group.file}</span>
                                <span className="ml-auto text-[var(--fb-text-muted)]">{group.items.length}</span>
                            </div>
                            {group.items.map(item => (
                                <button
                                    key={`${item.id}-${item.direction}`}
                                    type="button"
                                    className="flex w-full items-center gap-2 px-6 py-1 text-left text-[12px] hover:bg-[var(--fb-bg-hover)] transition-colors"
                                    onClick={() => onNavigate(item.file, item.startLine)}
                                >
                                    {item.direction === 'caller'
                                        ? <ArrowDownRight className="h-3 w-3 shrink-0 text-[#4ec9b0]" />
                                        : <ArrowUpRight className="h-3 w-3 shrink-0 text-[#dcdcaa]" />
                                    }
                                    <span className="truncate text-[var(--fb-text)]">{item.name}</span>
                                    <span className="ml-auto shrink-0 text-[10px] text-[var(--fb-text-muted)]">
                                        :{item.startLine}
                                    </span>
                                </button>
                            ))}
                        </div>
                    ))
                )}
            </div>
        </div>
    )
})
