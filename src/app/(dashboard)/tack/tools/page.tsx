'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
    ChevronDown,
    ChevronRight,
    FileCode2,
    GitBranch,
    Search,
    Wrench,
    Zap,
} from 'lucide-react'
import { api, type AgentToolMeta } from '@/lib/api'
import { AssetCard, type AssetCardTag } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { Pill } from '@/components/tack/Pill'
import { useI18n } from '@/lib/i18n'

const CATEGORIES = ['graph', 'file', 'generation', 'platform', 'retrieval', 'draw', 'meta'] as const

function categoryLabel(category: string, zh: boolean) {
    const labels: Record<string, { zh: string; en: string }> = {
        all: { zh: '全部', en: 'All' },
        graph: { zh: '图谱', en: 'Graph' },
        file: { zh: '文件', en: 'File' },
        meta: { zh: '元数据', en: 'Meta' },
        generation: { zh: '生成', en: 'Generation' },
        platform: { zh: '平台', en: 'Platform' },
        retrieval: { zh: '检索', en: 'Retrieval' },
        draw: { zh: '绘图', en: 'Draw' },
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

function toolCategoryDot(category: string) {
    const dots: Record<string, string> = {
        graph: '#2563eb',
        file: '#0d9488',
        generation: '#7c3aed',
        platform: '#d97706',
        retrieval: '#0891b2',
        draw: '#db2777',
        meta: '#6b7280',
    }
    return dots[category] || '#9ca3af'
}

function categoryIconClass(category: string) {
    if (category === 'graph') return 'border-sky-100 bg-sky-50 text-sky-700'
    if (category === 'file') return 'border-emerald-100 bg-emerald-50 text-emerald-700'
    if (category === 'generation') return 'border-violet-100 bg-violet-50 text-violet-700'
    if (category === 'platform') return 'border-amber-100 bg-amber-50 text-amber-700'
    if (category === 'retrieval') return 'border-cyan-100 bg-cyan-50 text-cyan-700'
    if (category === 'draw') return 'border-pink-100 bg-pink-50 text-pink-700'
    if (category === 'meta') return 'border-slate-200 bg-slate-50 text-slate-700'
    return 'border-neutral-200 bg-neutral-50 text-neutral-600'
}

export default function ToolsPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const [search, setSearch] = useState('')
    const [categoryFilters, setCategoryFilters] = useState<Set<string>>(new Set())
    const [readOnlyOnly, setReadOnlyOnly] = useState(false)
    const [expanded, setExpanded] = useState<Set<string>>(new Set())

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
        return [...CATEGORIES.filter((item) => categoryCounts.has(item)), ...extras]
    }, [categoryCounts])

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        return tools.filter((tool) => {
            if (categoryFilters.size > 0 && !categoryFilters.has(tool.category)) return false
            if (readOnlyOnly && !tool.is_read_only) return false
            if (!q) return true
            return tool.name.toLowerCase().includes(q) || tool.description.toLowerCase().includes(q)
        })
    }, [categoryFilters, readOnlyOnly, search, tools])

    const toggleCategory = (category: string) => {
        setCategoryFilters((prev) => {
            const next = new Set(prev)
            next.has(category) ? next.delete(category) : next.add(category)
            return next
        })
    }

    const toggle = (name: string) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            next.has(name) ? next.delete(name) : next.add(name)
            return next
        })
    }

    const activeFilterCount = categoryFilters.size + (readOnlyOnly ? 1 : 0)
    const clearFilters = () => {
        setCategoryFilters(new Set())
        setReadOnlyOnly(false)
    }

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

            <main className="min-w-0 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-6">
                <aside className="mb-4 space-y-4 lg:sticky lg:top-6 lg:mb-0 lg:self-start">
                    <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            aria-label={zh ? '搜索工具' : 'Search tools'}
                            placeholder={t('tack.tools.search')}
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                        />
                    </div>
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{zh ? '分类' : 'Category'}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {availableCategories.map((cat) => (
                                <Pill key={cat} active={categoryFilters.has(cat)} count={categoryCounts.get(cat) || 0} dot={toolCategoryDot(cat)} onClick={() => toggleCategory(cat)}>
                                    {categoryLabel(cat, zh)}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{zh ? '属性' : 'Traits'}</p>
                        <Pill active={readOnlyOnly} onClick={() => setReadOnlyOnly((value) => !value)}>read-only</Pill>
                    </div>
                    {activeFilterCount > 0 && (
                        <button type="button" onClick={clearFilters} className="text-xs text-blue-600 hover:underline dark:text-blue-400">
                            {zh ? '清除筛选' : 'Clear'}
                        </button>
                    )}
                </aside>

                <div className="min-w-0">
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
                    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white" data-testid="tools-table">
                        <div className="grid grid-cols-[minmax(0,2.2fr)_90px_70px_70px_70px_60px] items-center gap-2 border-b border-gray-200 bg-gray-50/80 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                            <span>{zh ? '工具' : 'Tool'}</span>
                            <span>{zh ? '分类' : 'Category'}</span>
                            <span className="text-right">{zh ? '调用' : 'Calls'}</span>
                            <span className="text-right">{zh ? '均耗时' : 'Avg'}</span>
                            <span className="text-right">{zh ? '错误率' : 'Err%'}</span>
                            <span />
                        </div>
                        {filtered.map((tool) => {
                            const stats = toolStats.get(tool.name)
                            const isOpen = expanded.has(tool.name)
                            const errRate = stats && stats.call_count > 0 ? stats.error_rate : 0
                            const params = tool.parameters ?? []
                            return (
                                <div key={tool.name} className="border-b border-gray-50 last:border-0">
                                    <button type="button" onClick={() => toggle(tool.name)} className="grid w-full grid-cols-[minmax(0,2.2fr)_90px_70px_70px_70px_60px] items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-gray-50">
                                        <span className="min-w-0">
                                            <span className="flex items-center gap-1.5">
                                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: toolCategoryDot(tool.category) }} />
                                                <span className="truncate font-mono text-xs font-medium text-gray-950">{tool.name}</span>
                                                {tool.is_read_only ? <span className="rounded bg-emerald-50 px-1 py-px text-[9px] text-emerald-700">RO</span> : null}
                                                {tool.is_concurrency_safe ? <span className="rounded bg-sky-50 px-1 py-px text-[9px] text-sky-700">∥</span> : null}
                                            </span>
                                            <span className="mt-0.5 block truncate text-[11px] text-gray-400">{tool.description}</span>
                                        </span>
                                        <span className="truncate text-[11px] text-gray-500">{categoryLabel(tool.category, zh)}</span>
                                        <span className="text-right font-mono text-[11px] tabular-nums text-gray-700">{stats ? stats.call_count : '—'}</span>
                                        <span className="text-right font-mono text-[11px] tabular-nums text-gray-700">{stats ? `${Math.round(stats.avg_duration_ms)}ms` : '—'}</span>
                                        <span className={`text-right font-mono text-[11px] tabular-nums ${errRate > 0.2 ? 'font-semibold text-red-600' : errRate > 0 ? 'text-amber-600' : 'text-gray-400'}`}>
                                            {stats && stats.call_count > 0 ? `${Math.round(errRate * 100)}%` : '—'}
                                        </span>
                                        <span className="text-right text-[10px] text-gray-400">{params.length} {zh ? '参数' : 'args'}</span>
                                    </button>
                                    {isOpen ? (
                                        <div className="border-t border-gray-100 bg-gray-50/50 px-4 py-2.5">
                                            {params.length === 0 ? (
                                                <p className="text-[11px] text-gray-400">{zh ? '无参数' : 'No parameters'}</p>
                                            ) : (
                                                <table className="w-full text-left text-[11px]">
                                                    <thead>
                                                        <tr className="text-[10px] uppercase tracking-wide text-gray-400">
                                                            <th className="py-1 pr-3 font-semibold">{zh ? '参数' : 'Param'}</th>
                                                            <th className="py-1 pr-3 font-semibold">{zh ? '类型' : 'Type'}</th>
                                                            <th className="py-1 pr-3 font-semibold">{zh ? '必填' : 'Req'}</th>
                                                            <th className="py-1 font-semibold">{zh ? '说明' : 'Description'}</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {params.map((param) => (
                                                            <tr key={param.name} className="border-t border-gray-100">
                                                                <td className="py-1 pr-3 font-mono text-gray-800">{param.name}</td>
                                                                <td className="py-1 pr-3 font-mono text-gray-500">{param.type}</td>
                                                                <td className="py-1 pr-3">{param.required ? <span className="text-red-500">*</span> : <span className="text-gray-300">—</span>}</td>
                                                                <td className="py-1 text-gray-600">{param.description}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            )}
                                        </div>
                                    ) : null}
                                </div>
                            )
                        })}
                    </div>
                )}
                </div>
            </main>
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
