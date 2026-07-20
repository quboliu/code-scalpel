'use client'

import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Brain, Search } from 'lucide-react'
import { toast } from 'sonner'
import { api, type AgentMemoryEntry, type MemoryKind, type MemoryScope, type MemorySource } from '@/lib/api'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { ErrorState } from '@/components/hf/ErrorState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Pill } from '@/components/tack/Pill'
import { useI18n } from '@/lib/i18n'

type ScopeFilter = MemoryScope | 'all'
type KindFilter = MemoryKind | 'all'
type SourceFilter = MemorySource | 'all'

const SCOPES: MemoryScope[] = ['project', 'user']
const KINDS: MemoryKind[] = ['conclusion', 'insight', 'correction', 'preference', 'note']
const SOURCES: MemorySource[] = ['auto', 'confirmed']

function scopeLabel(scope: ScopeFilter, zh: boolean) {
    const labels: Record<ScopeFilter, { zh: string; en: string }> = {
        all: { zh: '全部 scope', en: 'All scopes' },
        project: { zh: '项目', en: 'Project' },
        user: { zh: '用户', en: 'User' },
    }
    return zh ? labels[scope].zh : labels[scope].en
}

function kindLabel(kind: KindFilter, zh: boolean) {
    const labels: Record<KindFilter, { zh: string; en: string }> = {
        all: { zh: '全部 kind', en: 'All kinds' },
        conclusion: { zh: 'conclusion', en: 'conclusion' },
        insight: { zh: 'insight', en: 'insight' },
        correction: { zh: 'correction', en: 'correction' },
        preference: { zh: 'preference', en: 'preference' },
        note: { zh: 'note', en: 'note' },
    }
    return zh ? labels[kind].zh : labels[kind].en
}

function sourceLabel(source: SourceFilter, zh: boolean) {
    const labels: Record<SourceFilter, { zh: string; en: string }> = {
        all: { zh: '全部来源', en: 'All sources' },
        auto: { zh: 'auto', en: 'auto' },
        confirmed: { zh: 'confirmed', en: 'confirmed' },
    }
    return zh ? labels[source].zh : labels[source].en
}

function kindDot(kind: string) {
    const dots: Record<string, string> = {
        conclusion: '#2563eb',
        insight: '#7c3aed',
        correction: '#d97706',
        preference: '#0d9488',
        note: '#6b7280',
    }
    return dots[kind] || '#9ca3af'
}

export default function MemoryPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const [scopeFilters, setScopeFilters] = useState<Set<MemoryScope>>(new Set())
    const [kindFilters, setKindFilters] = useState<Set<MemoryKind>>(new Set())
    const [sourceFilters, setSourceFilters] = useState<Set<MemorySource>>(new Set())

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['tack-memory-all'],
        queryFn: () => api.agent.listAllMemories({ limit: 300 }),
    })

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ['tack-memory-all'] })

    const promoteMutation = useMutation({
        mutationFn: (memoryId: string) => api.agent.promoteMemory(memoryId),
        onSuccess: () => {
            invalidate()
            toast.success(zh ? '已升格为 confirmed' : 'Promoted to confirmed')
        },
        onError: () => toast.error(zh ? '升格失败' : 'Promote failed'),
    })

    const deleteMutation = useMutation({
        mutationFn: (memoryId: string) => api.agent.deleteAnyMemory(memoryId),
        onSuccess: () => {
            invalidate()
            toast.success(zh ? '记忆已删除' : 'Memory deleted')
        },
        onError: () => toast.error(zh ? '删除失败' : 'Delete failed'),
    })

    const memories = useMemo(() => data?.memories ?? [], [data?.memories])
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        return memories.filter((memory) => {
            const scope = memory.scope ?? (memory.project_id ? 'project' : 'user')
            const kind = memory.kind ?? 'note'
            const source = memory.source ?? 'auto'
            if (scopeFilters.size > 0 && !scopeFilters.has(scope)) return false
            if (kindFilters.size > 0 && !kindFilters.has(kind)) return false
            if (sourceFilters.size > 0 && !sourceFilters.has(source)) return false
            if (!q) return true
            return [memory.title, memory.content, memory.project_id ?? '', kind].some((value) => value.toLowerCase().includes(q))
        })
    }, [kindFilters, memories, scopeFilters, search, sourceFilters])

    const counts = useMemo(() => {
        return memories.reduce(
            (acc, memory) => {
                acc.total += 1
                const scope = memory.scope ?? (memory.project_id ? 'project' : 'user')
                const kind = memory.kind ?? 'note'
                const source = memory.source ?? 'auto'
                acc.scopes[scope] += 1
                acc.kinds[kind] += 1
                acc.sources[source] += 1
                if (source === 'confirmed') acc.confirmed += 1
                if (kind === 'conclusion') acc.conclusion += 1
                return acc
            },
            {
                total: 0,
                confirmed: 0,
                conclusion: 0,
                scopes: { project: 0, user: 0 } as Record<MemoryScope, number>,
                kinds: { conclusion: 0, insight: 0, correction: 0, preference: 0, note: 0 } as Record<MemoryKind, number>,
                sources: { auto: 0, confirmed: 0 } as Record<MemorySource, number>,
            },
        )
    }, [memories])

    const activeFilterCount = scopeFilters.size + kindFilters.size + sourceFilters.size
    const clearFilters = () => {
        setScopeFilters(new Set<MemoryScope>())
        setKindFilters(new Set<MemoryKind>())
        setSourceFilters(new Set<MemorySource>())
    }

    const toggleScope = (scope: MemoryScope) => {
        setScopeFilters((prev) => {
            const next = new Set(prev)
            next.has(scope) ? next.delete(scope) : next.add(scope)
            return next
        })
    }

    const toggleKind = (kind: MemoryKind) => {
        setKindFilters((prev) => {
            const next = new Set(prev)
            next.has(kind) ? next.delete(kind) : next.add(kind)
            return next
        })
    }

    const toggleSource = (source: MemorySource) => {
        setSourceFilters((prev) => {
            const next = new Set(prev)
            next.has(source) ? next.delete(source) : next.add(source)
            return next
        })
    }

    const countLabel = `${filtered.length}${filtered.length !== memories.length ? ` / ${memories.length}` : ''} ${
        zh ? '条记忆' : filtered.length === 1 ? 'memory' : 'memories'
    }`

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.memory.title')}
                count={countLabel}
                description={
                    zh ? (
                        <>
                            跨项目 Agent 记忆上下文。{counts.total > 0 && <span>{counts.confirmed} confirmed / {counts.total}，{counts.conclusion} conclusion。</span>}
                        </>
                    ) : (
                        <>
                            Cross-project agent memory context. {counts.total > 0 && <span>{counts.confirmed} confirmed of {counts.total}; {counts.conclusion} conclusion.</span>}
                        </>
                    )
                }
            />

            <main className="min-w-0 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-6">
                <aside className="mb-4 space-y-4 lg:sticky lg:top-6 lg:mb-0 lg:self-start">
                    <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            aria-label={zh ? '搜索记忆' : 'Search memories'}
                            placeholder={zh ? '搜索记忆...' : 'Search memory...'}
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                        />
                    </div>
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{zh ? '范围' : 'Scope'}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {SCOPES.map((scope) => (
                                <Pill key={scope} active={scopeFilters.has(scope)} count={counts.scopes[scope]} onClick={() => toggleScope(scope)}>
                                    {scopeLabel(scope, zh)}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{zh ? '类型' : 'Kind'}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {KINDS.map((kind) => (
                                <Pill key={kind} active={kindFilters.has(kind)} count={counts.kinds[kind]} dot={kindDot(kind)} onClick={() => toggleKind(kind)}>
                                    {kindLabel(kind, zh)}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{zh ? '来源' : 'Source'}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {SOURCES.map((source) => (
                                <Pill key={source} active={sourceFilters.has(source)} count={counts.sources[source]} onClick={() => toggleSource(source)}>
                                    {sourceLabel(source, zh)}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    {activeFilterCount > 0 && (
                        <button type="button" onClick={clearFilters} className="text-xs text-blue-600 hover:underline dark:text-blue-400">
                            {zh ? `清除 (${activeFilterCount})` : `Clear (${activeFilterCount})`}
                        </button>
                    )}
                </aside>

                <div className="min-w-0">
                {isLoading ? (
                    <div className="space-y-2">
                        {Array.from({ length: 6 }).map((_, index) => (
                            <CardSkeleton key={index} className="h-16" />
                        ))}
                    </div>
                ) : isError ? (
                    <ErrorState
                        title={t('tack.memory.loadErrorTitle')}
                        description={t('tack.memory.loadErrorDescription')}
                        error={error}
                        onRetry={() => void refetch()}
                        retryLabel={t('common.retry')}
                    />
                ) : filtered.length === 0 ? (
                    search.trim() || scopeFilters.size > 0 || kindFilters.size > 0 || sourceFilters.size > 0 ? (
                        <EmptyState
                            icon={<Brain className="h-10 w-10" />}
                            title={zh ? '暂无匹配记忆' : 'No matching memories'}
                            description={zh ? '尝试调整搜索关键词或筛选条件。' : 'Try another search term or filter set.'}
                        />
                    ) : (
                        <EmptyState
                            icon={<Brain className="h-10 w-10" />}
                            title={zh ? '还没有记忆' : 'No memories yet'}
                            description={
                                zh
                                    ? 'Agent 在会话中沉淀的洞见、偏好与备忘会出现在这里。'
                                    : 'Insights, preferences and notes the agent accumulates across sessions will show up here.'
                            }
                        />
                    )
                ) : (
                    <div className="rounded-xl border border-gray-100 px-4 dark:border-gray-800">
                        {filtered.map((memory) => (
                            <MemoryRow
                                key={memory.id}
                                memory={memory}
                                onPromote={() => promoteMutation.mutateAsync(memory.id)}
                                onDelete={() => deleteMutation.mutateAsync(memory.id)}
                                zh={zh}
                            />
                        ))}
                    </div>
                )}
                </div>
            </main>
        </div>
    )
}

function MemoryRow({
    memory,
    onPromote,
    onDelete,
    zh,
}: {
    memory: AgentMemoryEntry
    onPromote: () => Promise<unknown>
    onDelete: () => Promise<unknown>
    zh: boolean
}) {
    const [busy, setBusy] = useState<'' | 'promote' | 'delete'>('')
    const [confirmDelete, setConfirmDelete] = useState(false)
    const scope = memory.scope ?? (memory.project_id ? 'project' : 'user')
    const kind = memory.kind ?? 'note'
    const source = memory.source ?? 'auto'

    const run = async (action: 'promote' | 'delete', fn: () => Promise<unknown>) => {
        setBusy(action)
        try {
            await fn()
        } finally {
            setBusy('')
        }
    }

    return (
        <div className="flex gap-3 border-b border-gray-100 py-3 last:border-0 dark:border-gray-800">
            <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <span className="tag tag-gray text-[10px]">{scopeLabel(scope, zh)}</span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-1.5 py-0.5 text-[10px] text-gray-600 dark:border-gray-700 dark:text-gray-300">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: kindDot(kind) }} />
                        {kindLabel(kind, zh)}
                    </span>
                    <span className={source === 'confirmed' ? 'tag tag-green text-[10px]' : 'tag tag-white text-[10px]'}>
                        {sourceLabel(source, zh)}
                    </span>
                </div>
                <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">{memory.title || (zh ? '(未命名)' : '(untitled)')}</p>
                <p className="mt-0.5 line-clamp-2 text-[13px] text-gray-600 dark:text-gray-300">{memory.content}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-gray-400">
                    {memory.project_id && <span className="font-mono">proj {memory.project_id.slice(0, 8)}</span>}
                    <span>· {memory.use_count} {zh ? '次使用' : 'uses'}</span>
                    <span>· {(memory.created_at || '').slice(0, 10)}</span>
                </div>
            </div>
            <div className="flex flex-none items-start gap-1.5 self-start">
                {source === 'auto' && (
                    <button
                        type="button"
                        onClick={() => run('promote', onPromote)}
                        disabled={!!busy}
                        className="rounded-md border border-gray-200 px-2 py-0.5 text-xs text-gray-600 hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300"
                    >
                        {busy === 'promote' ? '...' : zh ? '升格' : 'Promote'}
                    </button>
                )}
                {confirmDelete ? (
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => run('delete', onDelete)}
                            disabled={!!busy}
                            className="rounded-md bg-red-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                        >
                            {busy === 'delete' ? '...' : zh ? '删除' : 'Delete'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="rounded-md border border-gray-200 px-2 py-0.5 text-xs text-gray-500 dark:border-gray-700"
                        >
                            {zh ? '取消' : 'Cancel'}
                        </button>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="rounded-md border border-gray-200 px-2 py-0.5 text-xs text-gray-400 hover:border-red-300 hover:text-red-600 dark:border-gray-700"
                    >
                        {zh ? '删除' : 'Delete'}
                    </button>
                )}
            </div>
        </div>
    )
}
