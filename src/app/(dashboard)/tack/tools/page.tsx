'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, Wrench } from 'lucide-react'
import { api, type AgentToolMeta } from '@/lib/api'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { ErrorState } from '@/components/hf/ErrorState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Pill } from '@/components/tack/Pill'
import { useI18n } from '@/lib/i18n'
import { paramDesc, toolDesc } from './lib/toolI18n'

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

export default function ToolsPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const [search, setSearch] = useState('')
    const [categoryFilters, setCategoryFilters] = useState<Set<string>>(new Set())
    const [readOnlyOnly, setReadOnlyOnly] = useState(false)
    const [expanded, setExpanded] = useState<Set<string>>(new Set())

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['tack-tools-detail'],
        queryFn: () => api.agent.listTools(),
    })

    const { data: obsData } = useQuery({
        // 与 tasks 系页面共用 queryKey，命中同一缓存，避免对共享限流桶重复请求。
        queryKey: ['observability-agent'],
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
            return (
                tool.name.toLowerCase().includes(q) ||
                tool.description.toLowerCase().includes(q) ||
                toolDesc(tool.name, tool.description, zh).toLowerCase().includes(q)
            )
        })
    }, [categoryFilters, readOnlyOnly, search, tools, zh])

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
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">{zh ? '分类' : 'Category'}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {availableCategories.map((cat) => (
                                <Pill key={cat} active={categoryFilters.has(cat)} count={categoryCounts.get(cat) || 0} dot={toolCategoryDot(cat)} onClick={() => toggleCategory(cat)}>
                                    {categoryLabel(cat, zh)}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">{zh ? '属性' : 'Traits'}</p>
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
                ) : isError ? (
                    <ErrorState
                        title={t('tack.tools.loadErrorTitle')}
                        description={t('tack.tools.loadErrorDescription')}
                        error={error}
                        onRetry={() => void refetch()}
                        retryLabel={t('common.retry')}
                    />
                ) : filtered.length === 0 ? (
                    <EmptyState
                        icon={<Wrench className="h-10 w-10" />}
                        title={zh ? '暂无匹配工具' : 'No matching tools'}
                        description={zh ? '尝试调整分类或搜索关键词。' : 'Try another category or search term.'}
                    />
                ) : (
                    <div className="overflow-hidden rounded-xl border border-gray-300/80 bg-white" data-testid="tools-table">
                        <div className="grid grid-cols-[minmax(0,2.2fr)_96px_72px_78px_72px_72px] items-center gap-2 border-b border-gray-200 bg-gray-50/80 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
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
                                <div key={tool.name} className="border-b border-gray-100 last:border-0">
                                    <button type="button" onClick={() => toggle(tool.name)} className="grid w-full grid-cols-[minmax(0,2.2fr)_96px_72px_78px_72px_72px] items-center gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-gray-50">
                                        <span className="min-w-0">
                                            <span className="flex items-center gap-2">
                                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: toolCategoryDot(tool.category) }} />
                                                <span className="truncate font-mono text-sm font-semibold text-gray-950">{tool.name}</span>
                                                {tool.is_read_only ? <span className="rounded bg-emerald-50 px-1 py-px text-[10px] font-medium text-emerald-700">RO</span> : null}
                                                {tool.is_concurrency_safe ? <span className="rounded bg-sky-50 px-1 py-px text-[10px] font-medium text-sky-700">∥</span> : null}
                                            </span>
                                            <span className="mt-1 block truncate text-[13px] text-gray-600">{toolDesc(tool.name, tool.description, zh)}</span>
                                        </span>
                                        <span className="truncate text-[13px] text-gray-600">{categoryLabel(tool.category, zh)}</span>
                                        <span className="text-right font-mono text-[13px] tabular-nums text-gray-800">{stats ? stats.call_count : '—'}</span>
                                        <span className="text-right font-mono text-[13px] tabular-nums text-gray-800">{stats ? `${Math.round(stats.avg_duration_ms)}ms` : '—'}</span>
                                        <span className={`text-right font-mono text-[13px] tabular-nums ${errRate > 0.2 ? 'font-semibold text-red-600' : errRate > 0 ? 'text-amber-600' : 'text-gray-400'}`}>
                                            {stats && stats.call_count > 0 ? `${Math.round(errRate * 100)}%` : '—'}
                                        </span>
                                        <span className="text-right text-xs text-gray-500">{params.length} {zh ? '参数' : 'args'}</span>
                                    </button>
                                    {isOpen ? (
                                        <div className="border-t border-gray-100 bg-gray-50/50 px-4 py-3">
                                            {params.length === 0 ? (
                                                <p className="text-[13px] text-gray-500">{zh ? '无参数' : 'No parameters'}</p>
                                            ) : (
                                                <table className="w-full text-left text-[13px]">
                                                    <thead>
                                                        <tr className="text-[11px] uppercase tracking-wide text-gray-500">
                                                            <th className="py-1 pr-3 font-semibold">{zh ? '参数' : 'Param'}</th>
                                                            <th className="py-1 pr-3 font-semibold">{zh ? '类型' : 'Type'}</th>
                                                            <th className="py-1 pr-3 font-semibold">{zh ? '必填' : 'Req'}</th>
                                                            <th className="py-1 font-semibold">{zh ? '说明' : 'Description'}</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {params.map((param) => (
                                                            <tr key={param.name} className="border-t border-gray-100">
                                                                <td className="py-1.5 pr-3 font-mono text-gray-900">{param.name}</td>
                                                                <td className="py-1.5 pr-3 font-mono text-xs text-gray-500">{param.type}</td>
                                                                <td className="py-1.5 pr-3">{param.required ? <span className="text-red-500">*</span> : <span className="text-gray-300">—</span>}</td>
                                                                <td className="py-1.5 text-gray-700">{paramDesc(tool.name, param.name, param.description, zh)}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            )}
                                            <details className="mt-2.5 border-t border-gray-100 pt-2">
                                                <summary className="cursor-pointer select-none text-[11px] font-semibold uppercase tracking-wide text-gray-400 hover:text-gray-600">
                                                    {zh ? 'Agent 契约原文' : 'Raw agent contract'}
                                                </summary>
                                                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-gray-500">{tool.description}</p>
                                            </details>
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
