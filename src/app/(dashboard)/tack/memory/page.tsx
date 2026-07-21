'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Brain } from 'lucide-react'
import { toast } from 'sonner'
import { api, type AgentMemoryEntry, type MemoryKind, type MemoryScope, type MemorySource } from '@/lib/api'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { ConfirmDialog } from '@/components/hf/ConfirmDialog'
import { EmptyState } from '@/components/hf/EmptyState'
import { ErrorState } from '@/components/hf/ErrorState'
import { PageHeader } from '@/components/hf/PageHeader'
import { SearchInput } from '@/components/hf/SearchInput'
import { Pill } from '@/components/tack/Pill'
import { useI18n } from '@/lib/i18n'
import { cn, formatDate } from '@/lib/utils'

// listAllMemories 无 total/next_cursor（B5 登记），这里只诚实表达“单次请求读取上限”，
// 不断言后端是否截断或是否还有更多。
const MEMORY_LIMIT = 300

// 长内容阈值：超过该字符数或含换行即折叠并提供展开/收起。
const LONG_CONTENT_THRESHOLD = 160

const SCOPES: MemoryScope[] = ['project', 'user']
const KINDS: MemoryKind[] = ['conclusion', 'insight', 'correction', 'preference', 'note']
const SOURCES: MemorySource[] = ['auto', 'confirmed']

const SCOPE_LABEL_KEYS: Record<MemoryScope, string> = {
    project: 'tack.memory.scopeProject',
    user: 'tack.memory.scopeUser',
}

const KIND_LABEL_KEYS: Record<MemoryKind, string> = {
    conclusion: 'tack.memory.kindConclusion',
    insight: 'tack.memory.kindInsight',
    correction: 'tack.memory.kindCorrection',
    preference: 'tack.memory.kindPreference',
    note: 'tack.memory.kindNote',
}

const SOURCE_LABEL_KEYS: Record<MemorySource, string> = {
    auto: 'tack.memory.sourceAuto',
    confirmed: 'tack.memory.sourceConfirmed',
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
    const { t } = useI18n()
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const [scopeFilters, setScopeFilters] = useState<Set<MemoryScope>>(new Set())
    const [kindFilters, setKindFilters] = useState<Set<MemoryKind>>(new Set())
    const [sourceFilters, setSourceFilters] = useState<Set<MemorySource>>(new Set())
    const [deleteTarget, setDeleteTarget] = useState<AgentMemoryEntry | null>(null)
    const deleteTriggerRef = useRef<HTMLButtonElement | null>(null)

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['tack-memory-all'],
        queryFn: () => api.agent.listAllMemories({ limit: MEMORY_LIMIT }),
    })

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ['tack-memory-all'] })

    const promoteMutation = useMutation({
        mutationFn: (memoryId: string) => api.agent.promoteMemory(memoryId),
        onSuccess: () => {
            invalidate()
            toast.success(t('tack.memory.promoteSuccess'))
        },
        onError: () => toast.error(t('tack.memory.promoteError')),
    })

    // 关闭删除确认后把焦点还给触发删除的按钮（若该按钮仍在文档中）。
    const closeDeleteDialog = () => {
        const trigger = deleteTriggerRef.current
        setDeleteTarget(null)
        if (trigger) {
            requestAnimationFrame(() => {
                if (trigger.isConnected) trigger.focus()
            })
        }
    }

    const deleteMutation = useMutation({
        mutationFn: (memoryId: string) => api.agent.deleteAnyMemory(memoryId),
        onSuccess: () => {
            invalidate()
            toast.success(t('tack.memory.deleteSuccess'))
            closeDeleteDialog()
        },
        onError: () => toast.error(t('tack.memory.deleteError')),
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

    const countLabel =
        filtered.length !== memories.length
            ? t('tack.memory.countFiltered', { filtered: filtered.length, total: memories.length })
            : filtered.length === 1
              ? t('tack.memory.countOne', { count: 1 })
              : t('tack.memory.countAll', { count: filtered.length })

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.memory.title')}
                count={countLabel}
                description={
                    <>
                        {t('tack.memory.description')}{' '}
                        {counts.total > 0 && (
                            <span>{t('tack.memory.statsSummary', { confirmed: counts.confirmed, total: counts.total, conclusion: counts.conclusion })}</span>
                        )}
                    </>
                }
            />
            <p className="text-xs text-gray-400 dark:text-gray-500">{t('tack.memory.limitNotice', { limit: MEMORY_LIMIT })}</p>

            <main className="min-w-0 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-6">
                <aside className="mb-4 space-y-4 lg:sticky lg:top-6 lg:mb-0 lg:self-start">
                    <SearchInput
                        value={search}
                        onChange={setSearch}
                        placeholder={t('tack.memory.searchPlaceholder')}
                        aria-label={t('tack.memory.searchLabel')}
                        clearLabel={t('tack.memory.clearSearch')}
                    />
                    <div role="group" aria-label={t('tack.memory.facetScope')}>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{t('tack.memory.facetScope')}</p>
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:items-start lg:overflow-visible lg:pb-0">
                            {SCOPES.map((scope) => (
                                <Pill key={scope} active={scopeFilters.has(scope)} count={counts.scopes[scope]} onClick={() => toggleScope(scope)}>
                                    {t(SCOPE_LABEL_KEYS[scope])}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    <div role="group" aria-label={t('tack.memory.facetKind')}>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{t('tack.memory.facetKind')}</p>
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:items-start lg:overflow-visible lg:pb-0">
                            {KINDS.map((kind) => (
                                <Pill key={kind} active={kindFilters.has(kind)} count={counts.kinds[kind]} dot={kindDot(kind)} onClick={() => toggleKind(kind)}>
                                    {t(KIND_LABEL_KEYS[kind])}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    <div role="group" aria-label={t('tack.memory.facetSource')}>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{t('tack.memory.facetSource')}</p>
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:items-start lg:overflow-visible lg:pb-0">
                            {SOURCES.map((source) => (
                                <Pill key={source} active={sourceFilters.has(source)} count={counts.sources[source]} onClick={() => toggleSource(source)}>
                                    {t(SOURCE_LABEL_KEYS[source])}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    {activeFilterCount > 0 && (
                        <button type="button" onClick={clearFilters} className="text-xs text-blue-600 hover:underline dark:text-blue-400">
                            {t('tack.memory.clearFilters', { count: activeFilterCount })}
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
                    search.trim() || activeFilterCount > 0 ? (
                        <EmptyState
                            icon={<Brain className="h-10 w-10" />}
                            title={t('tack.memory.emptyFilteredTitle')}
                            description={t('tack.memory.emptyFilteredDescription')}
                        />
                    ) : (
                        <EmptyState
                            icon={<Brain className="h-10 w-10" />}
                            title={t('tack.memory.emptyTitle')}
                            description={t('tack.memory.emptyDescription')}
                        />
                    )
                ) : (
                    <div className="rounded-xl border border-gray-100 px-4 dark:border-gray-800">
                        {filtered.map((memory) => (
                            <MemoryRow
                                key={memory.id}
                                memory={memory}
                                onPromote={() => promoteMutation.mutateAsync(memory.id)}
                                onRequestDelete={(trigger) => {
                                    deleteTriggerRef.current = trigger
                                    setDeleteTarget(memory)
                                }}
                            />
                        ))}
                    </div>
                )}
                </div>
            </main>

            <ConfirmDialog
                open={deleteTarget !== null}
                title={t('tack.memory.deleteDialogTitle')}
                description={
                    deleteTarget
                        ? t('tack.memory.deleteConfirm', { title: deleteTarget.title || t('tack.memory.untitled') })
                        : undefined
                }
                confirmLabel={t('tack.memory.delete')}
                cancelLabel={t('common.cancel')}
                danger
                pending={deleteMutation.isPending}
                onConfirm={() => {
                    if (deleteTarget) deleteMutation.mutate(deleteTarget.id)
                }}
                onCancel={closeDeleteDialog}
            />
        </div>
    )
}

function MemoryRow({
    memory,
    onPromote,
    onRequestDelete,
}: {
    memory: AgentMemoryEntry
    onPromote: () => Promise<unknown>
    onRequestDelete: (trigger: HTMLButtonElement) => void
}) {
    const { t, locale } = useI18n()
    const [promoteBusy, setPromoteBusy] = useState(false)
    const [expanded, setExpanded] = useState(false)
    const scope = memory.scope ?? (memory.project_id ? 'project' : 'user')
    const kind = memory.kind ?? 'note'
    const source = memory.source ?? 'auto'

    const isLongContent = memory.content.length > LONG_CONTENT_THRESHOLD || memory.content.includes('\n')
    // 以记忆 id 派生，保证展开区域 id 在页面内全局唯一。
    const contentId = `memory-content-${memory.id}`
    const createdLabel =
        memory.created_at && !Number.isNaN(new Date(memory.created_at).getTime())
            ? formatDate(memory.created_at, locale)
            : t('common.notAvailable')

    const runPromote = async () => {
        setPromoteBusy(true)
        try {
            await onPromote()
        } catch {
            // 失败反馈由 mutation 的 onError toast 负责，这里只兜底避免未处理 rejection。
        } finally {
            setPromoteBusy(false)
        }
    }

    return (
        <div data-testid={`memory-row-${memory.id}`} className="flex gap-3 border-b border-gray-100 py-3 last:border-0 dark:border-gray-800">
            <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <span className="tag tag-gray text-[10px]">{t(SCOPE_LABEL_KEYS[scope])}</span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-1.5 py-0.5 text-[10px] text-gray-600 dark:border-gray-700 dark:text-gray-300">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: kindDot(kind) }} />
                        {t(KIND_LABEL_KEYS[kind])}
                    </span>
                    <span className={source === 'confirmed' ? 'tag tag-green text-[10px]' : 'tag tag-white text-[10px]'}>
                        {t(SOURCE_LABEL_KEYS[source])}
                    </span>
                </div>
                <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">{memory.title || t('tack.memory.untitled')}</p>
                <p id={contentId} className={cn('mt-0.5 text-[13px] text-gray-600 dark:text-gray-300', !expanded && 'line-clamp-2')}>
                    {memory.content}
                </p>
                {isLongContent && (
                    <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={contentId}
                        onClick={() => setExpanded((prev) => !prev)}
                        className="mt-0.5 text-xs text-blue-600 hover:underline dark:text-blue-400"
                    >
                        {expanded ? t('tack.memory.showLess') : t('tack.memory.showMore')}
                    </button>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-gray-400">
                    {memory.project_id && (
                        <Link
                            href={`/codesets/${memory.project_id}`}
                            aria-label={t('tack.memory.viewProject', { id: memory.project_id.slice(0, 8) })}
                            className="font-mono text-blue-600 hover:underline dark:text-blue-400"
                        >
                            {t('tack.memory.projectShortLabel', { id: memory.project_id.slice(0, 8) })}
                        </Link>
                    )}
                    <span>· {t('tack.memory.uses', { n: memory.use_count })}</span>
                    <span>· {createdLabel}</span>
                </div>
            </div>
            <div className="flex flex-none items-start gap-1.5 self-start">
                {source === 'auto' && (
                    <button
                        type="button"
                        onClick={() => void runPromote()}
                        disabled={promoteBusy}
                        className="rounded-md border border-gray-200 px-2 py-0.5 text-xs text-gray-600 hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300"
                    >
                        {promoteBusy ? t('tack.memory.promoting') : t('tack.memory.promote')}
                    </button>
                )}
                <button
                    type="button"
                    onClick={(event) => onRequestDelete(event.currentTarget)}
                    className="rounded-md border border-gray-200 px-2 py-0.5 text-xs text-gray-400 hover:border-red-300 hover:text-red-600 dark:border-gray-700"
                >
                    {t('tack.memory.delete')}
                </button>
            </div>
        </div>
    )
}
