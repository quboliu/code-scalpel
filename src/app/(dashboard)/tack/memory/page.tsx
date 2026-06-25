'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Brain, CheckCircle2, Clock, Hash, Search, ShieldCheck, SlidersHorizontal, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, type AgentMemoryEntry, type MemoryKind, type MemoryScope, type MemorySource } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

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

export default function MemoryPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all')
    const [kindFilter, setKindFilter] = useState<KindFilter>('all')
    const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all')
    const [filtersOpen, setFiltersOpen] = useState(false)

    const { data, isLoading } = useQuery({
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
            if (scopeFilter !== 'all' && scope !== scopeFilter) return false
            if (kindFilter !== 'all' && kind !== kindFilter) return false
            if (sourceFilter !== 'all' && source !== sourceFilter) return false
            if (!q) return true
            return [memory.title, memory.content, memory.project_id ?? '', kind].some((value) => value.toLowerCase().includes(q))
        })
    }, [kindFilter, memories, scopeFilter, search, sourceFilter])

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

    const activeFilterCount = [scopeFilter !== 'all', kindFilter !== 'all', sourceFilter !== 'all'].filter(Boolean).length
    const clearFilters = () => {
        setScopeFilter('all')
        setKindFilter('all')
        setSourceFilter('all')
    }

    const filterSections: FilterRailSection[] = [
        {
            id: 'scope',
            title: 'Scope',
            items: [
                {
                    id: 'all',
                    label: scopeLabel('all', zh),
                    selected: scopeFilter === 'all',
                    onToggle: () => setScopeFilter('all'),
                    count: counts.total,
                },
                ...SCOPES.map((scope) => ({
                    id: scope,
                    label: scopeLabel(scope, zh),
                    selected: scopeFilter === scope,
                    onToggle: () => setScopeFilter(scopeFilter === scope ? 'all' : scope),
                    count: counts.scopes[scope],
                })),
            ],
        },
        {
            id: 'kind',
            title: 'Kind',
            items: [
                {
                    id: 'all',
                    label: kindLabel('all', zh),
                    selected: kindFilter === 'all',
                    onToggle: () => setKindFilter('all'),
                    count: counts.total,
                },
                ...KINDS.map((kind) => ({
                    id: kind,
                    label: kindLabel(kind, zh),
                    selected: kindFilter === kind,
                    onToggle: () => setKindFilter(kindFilter === kind ? 'all' : kind),
                    count: counts.kinds[kind],
                })),
            ],
        },
        {
            id: 'source',
            title: zh ? '来源' : 'Source',
            items: [
                {
                    id: 'all',
                    label: sourceLabel('all', zh),
                    selected: sourceFilter === 'all',
                    onToggle: () => setSourceFilter('all'),
                    count: counts.total,
                },
                ...SOURCES.map((source) => ({
                    id: source,
                    label: sourceLabel(source, zh),
                    selected: sourceFilter === source,
                    onToggle: () => setSourceFilter(sourceFilter === source ? 'all' : source),
                    count: counts.sources[source],
                    icon: source === 'confirmed' ? <ShieldCheck className="h-3.5 w-3.5" /> : <Brain className="h-3.5 w-3.5" />,
                })),
            ],
        },
    ]

    const countLabel = `${filtered.length}${filtered.length !== memories.length ? ` / ${memories.length}` : ''} ${
        zh ? '条记忆' : filtered.length === 1 ? 'memory' : 'memories'
    }`

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.memory.title')}
                count={countLabel}
                description={zh ? '查看、筛选、升格或删除跨项目可检索上下文。' : 'Review, filter, promote, or delete retrievable cross-project context.'}
            />

            <div className="grid gap-3 md:grid-cols-3">
                <Stat label={zh ? '总记忆' : 'Total memories'} value={counts.total} icon={<Brain className="h-4 w-4" />} />
                <Stat label="confirmed" value={counts.confirmed} icon={<ShieldCheck className="h-4 w-4" />} />
                <Stat label="conclusion" value={counts.conclusion} icon={<CheckCircle2 className="h-4 w-4" />} />
            </div>

            <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
                <FilterRail
                    title={zh ? '筛选' : 'Filters'}
                    activeCount={activeFilterCount}
                    sections={filterSections}
                    clearLabel={zh ? '清除' : 'Clear'}
                    onClear={clearFilters}
                    className="sticky top-4 hidden self-start lg:block"
                />

                <main className="min-w-0 space-y-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="relative min-w-[180px] flex-1">
                            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                            <input
                                type="search"
                                aria-label={zh ? '搜索记忆' : 'Search memories'}
                                placeholder={zh ? '搜索标题、内容、项目 ID 或 kind' : 'Search title, content, project ID, or kind'}
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                className="h-9 w-full rounded-full border border-black/[0.08] bg-neutral-50/70 pl-9 pr-4 text-[13px] text-foreground outline-none transition-colors placeholder:text-neutral-400 focus:border-black/20 focus:bg-white focus:ring-2 focus:ring-black/[0.05]"
                            />
                        </div>

                        <button
                            type="button"
                            onClick={() => setFiltersOpen((value) => !value)}
                            className={cn(
                                'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors lg:hidden',
                                filtersOpen || activeFilterCount > 0
                                    ? 'border-neutral-900 text-neutral-950'
                                    : 'border-black/[0.08] text-neutral-500 hover:text-neutral-950',
                            )}
                        >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            {zh ? '筛选' : 'Filters'}
                            {activeFilterCount > 0 && (
                                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                                    {activeFilterCount}
                                </span>
                            )}
                        </button>
                    </div>

                    {filtersOpen && (
                        <div className="rounded-xl border border-black/[0.08] bg-white p-3 lg:hidden">
                            <FilterRail
                                title={zh ? '筛选' : 'Filters'}
                                activeCount={activeFilterCount}
                                sections={filterSections}
                                clearLabel={zh ? '清除' : 'Clear'}
                                onClear={clearFilters}
                            />
                        </div>
                    )}

                    {isLoading ? (
                        <div className="space-y-2">
                            {Array.from({ length: 5 }).map((_, index) => (
                                <CardSkeleton key={index} className="h-[124px]" />
                            ))}
                        </div>
                    ) : filtered.length === 0 ? (
                        <EmptyState
                            icon={<Brain className="h-10 w-10" />}
                            title={zh ? '暂无匹配记忆' : 'No matching memories'}
                            description={zh ? '尝试调整搜索关键词或筛选条件。' : 'Try another search term or filter set.'}
                        />
                    ) : (
                        <div className="flex flex-col divide-y divide-black/[0.06] overflow-hidden rounded-xl border border-black/[0.08] bg-white">
                            {filtered.map((memory) => (
                                <MemoryRow
                                    key={memory.id}
                                    memory={memory}
                                    promoting={promoteMutation.isPending}
                                    deleting={deleteMutation.isPending}
                                    onPromote={() => promoteMutation.mutate(memory.id)}
                                    onDelete={() => deleteMutation.mutate(memory.id)}
                                    zh={zh}
                                />
                            ))}
                        </div>
                    )}
                </main>
            </div>
        </div>
    )
}

function Stat({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
    return (
        <div className="rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-[12px] text-neutral-500">
                <span>{label}</span>
                <span className="text-neutral-400">{icon}</span>
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums text-neutral-950">{value}</div>
        </div>
    )
}

function MemoryRow({
    memory,
    promoting,
    deleting,
    onPromote,
    onDelete,
    zh,
}: {
    memory: AgentMemoryEntry
    promoting: boolean
    deleting: boolean
    onPromote: () => void
    onDelete: () => void
    zh: boolean
}) {
    const scope = memory.scope ?? (memory.project_id ? 'project' : 'user')
    const kind = memory.kind ?? 'note'
    const source = memory.source ?? 'auto'
    return (
        <div className="group flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-neutral-50/80 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <Tag label={scopeLabel(scope, zh)} variant="neutral" className={scope === 'project' ? 'border-sky-100 bg-sky-50 text-sky-700' : undefined} />
                    <Tag label={kindLabel(kind, zh)} variant="category" value={kind} />
                    <Tag
                        label={sourceLabel(source, zh)}
                        variant="neutral"
                        className={source === 'confirmed' ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : undefined}
                    />
                    <h3 className="min-w-0 flex-1 truncate text-[14px] font-semibold leading-snug text-neutral-950">
                        {memory.title}
                    </h3>
                </div>
                <p className="mt-2 line-clamp-2 text-[12px] leading-5 text-neutral-500">{memory.content}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-500">
                    {memory.project_id && <span className="font-mono">{memory.project_id.slice(0, 8)}</span>}
                    <span className="inline-flex items-center gap-1">
                        <Hash className="h-3 w-3" />
                        {zh ? '使用' : 'used'} {memory.use_count}
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {(memory.created_at || '').slice(0, 10)}
                    </span>
                </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 md:justify-end">
                {source !== 'confirmed' && (
                    <Button size="sm" className="h-8 rounded-full px-3 text-[12px]" onClick={onPromote} disabled={promoting}>
                        <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                        {zh ? '升格' : 'Promote'}
                    </Button>
                )}
                <Button
                    variant="ghost"
                    size="sm"
                    aria-label={zh ? '删除记忆' : 'Delete memory'}
                    className="h-8 w-8 rounded-full p-0 text-neutral-500 hover:text-destructive"
                    onClick={onDelete}
                    disabled={deleting}
                >
                    <Trash2 className="h-4 w-4" />
                </Button>
            </div>
        </div>
    )
}
