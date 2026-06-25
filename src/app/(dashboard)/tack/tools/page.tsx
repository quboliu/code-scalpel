'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
    ChevronDown,
    ChevronRight,
    FileCode2,
    GitBranch,
    Search,
    SlidersHorizontal,
    Wrench,
    Zap,
} from 'lucide-react'
import { api, type AgentToolMeta } from '@/lib/api'
import { AssetCard, type AssetCardTag } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const CATEGORIES = ['all', 'graph', 'file', 'meta', 'generation'] as const

function categoryLabel(category: string, zh: boolean) {
    const labels: Record<string, { zh: string; en: string }> = {
        all: { zh: '全部', en: 'All' },
        graph: { zh: '图谱', en: 'Graph' },
        file: { zh: '文件', en: 'File' },
        meta: { zh: '元数据', en: 'Meta' },
        generation: { zh: '生成', en: 'Generation' },
    }
    const item = labels[category]
    if (!item) return category
    return zh ? item.zh : item.en
}

function categoryIcon(category: string) {
    if (category === 'graph') return <GitBranch className="h-3.5 w-3.5" />
    if (category === 'file') return <FileCode2 className="h-3.5 w-3.5" />
    if (category === 'generation') return <Zap className="h-3.5 w-3.5" />
    return <Wrench className="h-3.5 w-3.5" />
}

function categoryIconClass(category: string) {
    if (category === 'graph') return 'border-sky-100 bg-sky-50 text-sky-700'
    if (category === 'file') return 'border-emerald-100 bg-emerald-50 text-emerald-700'
    if (category === 'generation') return 'border-violet-100 bg-violet-50 text-violet-700'
    if (category === 'meta') return 'border-slate-200 bg-slate-50 text-slate-700'
    return 'border-neutral-200 bg-neutral-50 text-neutral-600'
}

export default function ToolsPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const [search, setSearch] = useState('')
    const [category, setCategory] = useState<string>('all')
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [filtersOpen, setFiltersOpen] = useState(false)

    const { data, isLoading } = useQuery({
        queryKey: ['tack-tools-detail'],
        queryFn: () => api.agent.listTools(),
    })

    const { data: obsData } = useQuery({
        queryKey: ['tack-obs'],
        queryFn: () => api.observability.getAgent(),
    })

    const tools = ((data as any)?.tools ?? []) as AgentToolMeta[]
    const toolStats = new Map((obsData?.tool_stats ?? []).map((s) => [s.tool_name, s] as const))

    const categoryCounts = useMemo(() => {
        const counts = new Map<string, number>()
        for (const tool of tools) counts.set(tool.category, (counts.get(tool.category) || 0) + 1)
        return counts
    }, [tools])

    const availableCategories = useMemo(() => {
        const extras = Array.from(categoryCounts.keys()).filter((item) => !CATEGORIES.includes(item as (typeof CATEGORIES)[number]))
        return [...CATEGORIES, ...extras]
    }, [categoryCounts])

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        return tools.filter((tool) => {
            if (category !== 'all' && tool.category !== category) return false
            if (!q) return true
            return tool.name.toLowerCase().includes(q) || tool.description.toLowerCase().includes(q)
        })
    }, [category, search, tools])

    const toggle = (name: string) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            next.has(name) ? next.delete(name) : next.add(name)
            return next
        })
    }

    const filterSections: FilterRailSection[] = [
        {
            id: 'category',
            title: zh ? '分类' : 'Category',
            items: availableCategories.map((cat) => ({
                id: cat,
                label: categoryLabel(cat, zh),
                selected: category === cat,
                onToggle: () => setCategory(category === cat ? 'all' : cat),
                count: cat === 'all' ? tools.length : categoryCounts.get(cat) || 0,
                disabled: cat !== 'all' && !categoryCounts.get(cat),
                icon: categoryIcon(cat),
            })),
        },
    ]

    const countLabel = `${filtered.length}${filtered.length !== tools.length ? ` / ${tools.length}` : ''} ${
        zh ? '个工具' : filtered.length === 1 ? 'tool' : 'tools'
    }`

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.tools.title')}
                count={countLabel}
                description={
                    zh
                        ? '浏览 Agent 可调用工具、参数契约和运行观测数据。'
                        : 'Browse callable agent tools, parameter contracts, and runtime metrics.'
                }
            />

            <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
                <FilterRail
                    title={zh ? '筛选' : 'Filters'}
                    activeCount={category === 'all' ? 0 : 1}
                    sections={filterSections}
                    clearLabel={zh ? '清除' : 'Clear'}
                    onClear={() => setCategory('all')}
                    className="sticky top-4 hidden self-start lg:block"
                />

                <main className="min-w-0 space-y-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="relative min-w-[180px] flex-1">
                            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                            <input
                                type="search"
                                aria-label={zh ? '搜索工具' : 'Search tools'}
                                placeholder={t('tack.tools.search')}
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
                                filtersOpen || category !== 'all'
                                    ? 'border-neutral-900 text-neutral-950'
                                    : 'border-black/[0.08] text-neutral-500 hover:text-neutral-950',
                            )}
                        >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            {zh ? '筛选' : 'Filters'}
                            {category !== 'all' && (
                                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                                    1
                                </span>
                            )}
                        </button>
                    </div>

                    {filtersOpen && (
                        <div className="rounded-xl border border-black/[0.08] bg-white p-3 lg:hidden">
                            <FilterRail
                                title={zh ? '筛选' : 'Filters'}
                                activeCount={category === 'all' ? 0 : 1}
                                sections={filterSections}
                                clearLabel={zh ? '清除' : 'Clear'}
                                onClear={() => setCategory('all')}
                            />
                        </div>
                    )}

                    {isLoading ? (
                        <AssetGrid>
                            {Array.from({ length: 6 }).map((_, index) => (
                                <CardSkeleton key={index} />
                            ))}
                        </AssetGrid>
                    ) : filtered.length === 0 ? (
                        <EmptyState
                            icon={<Wrench className="h-10 w-10" />}
                            title={zh ? '暂无匹配工具' : 'No matching tools'}
                            description={zh ? '尝试调整分类或搜索关键词。' : 'Try another category or search term.'}
                        />
                    ) : (
                        <AssetGrid>
                            {filtered.map((tool) => (
                                <ToolCard
                                    key={tool.name}
                                    tool={tool}
                                    stats={toolStats.get(tool.name)}
                                    expanded={expanded.has(tool.name)}
                                    onToggle={() => toggle(tool.name)}
                                    zh={zh}
                                    t={t}
                                />
                            ))}
                        </AssetGrid>
                    )}
                </main>
            </div>
        </div>
    )
}

function ToolCard({
    tool,
    stats,
    expanded,
    onToggle,
    zh,
    t,
}: {
    tool: AgentToolMeta
    stats?: { call_count: number; avg_duration_ms: number; error_count: number }
    expanded: boolean
    onToggle: () => void
    zh: boolean
    t: (key: string) => string
}) {
    const params = tool.parameters ?? []
    const tags: AssetCardTag[] = [
        { key: 'category', label: categoryLabel(tool.category, zh), variant: 'category', value: tool.category },
    ]
    if (tool.is_read_only) tags.push({ key: 'read-only', label: t('tack.tools.readOnly'), variant: 'neutral' })
    if (tool.is_concurrency_safe) tags.push({ key: 'concurrent', label: t('tack.tools.concurrent'), variant: 'engine' })

    return (
        <div className="min-w-0 space-y-2">
            <AssetCard
                title={<span className="font-mono">{tool.name}</span>}
                titleText={tool.name}
                description={tool.description}
                typeLabel={categoryLabel(tool.category, zh)}
                typeIcon={categoryIcon(tool.category)}
                typeIconClassName={categoryIconClass(tool.category)}
                tags={tags}
                footer={
                    <div className="flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        {stats && (
                            <>
                                <span>
                                    {t('tack.tools.calls')}: <strong className="font-semibold text-neutral-700">{stats.call_count}</strong>
                                </span>
                                <span className="text-neutral-300">•</span>
                                <span>
                                    {t('tack.tools.avgDuration')}: <strong className="font-semibold text-neutral-700">{Math.round(stats.avg_duration_ms)}ms</strong>
                                </span>
                                {stats.error_count > 0 && (
                                    <>
                                        <span className="text-neutral-300">•</span>
                                        <span className="text-rose-600">
                                            {t('tack.tools.errorRate')}: <strong>{stats.error_count}</strong>
                                        </span>
                                    </>
                                )}
                            </>
                        )}
                        {params.length > 0 && (
                            <button
                                type="button"
                                onClick={onToggle}
                                className="ml-auto inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-white px-2 py-0.5 text-[11px] font-medium text-neutral-600 transition-colors hover:border-black/15 hover:text-neutral-950"
                            >
                                {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                {t('tack.tools.params')} ({params.length})
                            </button>
                        )}
                    </div>
                }
            />

            {expanded && params.length > 0 && (
                <div className="rounded-xl border border-black/[0.07] bg-white p-3 shadow-sm">
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                        {t('tack.tools.params')}
                    </div>
                    <div className="space-y-1.5">
                        {params.map((param) => (
                            <div key={param.name} className="grid gap-1 rounded-lg bg-neutral-50 px-2.5 py-2 text-[12px] sm:grid-cols-[minmax(0,0.8fr)_80px_minmax(0,1.3fr)]">
                                <code className="truncate font-mono text-neutral-950">{param.name}</code>
                                <span className="font-mono text-[11px] text-neutral-500">{param.type}</span>
                                <span className="min-w-0 truncate text-neutral-500">
                                    {param.required && <span className="mr-1 font-semibold text-rose-600">*</span>}
                                    {param.description}
                                </span>
                            </div>
                        ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {tool.is_read_only && (
                            <Tag label={t('tack.tools.readOnly')} variant="neutral" className="border-emerald-100 bg-emerald-50 text-emerald-700" />
                        )}
                        {tool.is_concurrency_safe && (
                            <Tag label={t('tack.tools.concurrent')} variant="neutral" className="border-sky-100 bg-sky-50 text-sky-700" />
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
