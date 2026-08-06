'use client'

import { Fragment, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, Wrench } from 'lucide-react'
import { api } from '@/lib/api'
import type { ToolCallStats } from '@/lib/api/types/observability'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { ErrorState } from '@/components/hf/ErrorState'
import { PageHeader } from '@/components/hf/PageHeader'
import { SearchInput } from '@/components/hf/SearchInput'
import { Pill } from '@/components/tack/Pill'
import { useI18n } from '@/lib/i18n'
import { paramDesc, toolDesc } from './lib/toolI18n'

const CATEGORIES = ['graph', 'file', 'generation', 'platform', 'retrieval', 'draw', 'meta'] as const

type TFn = (key: string, vars?: Record<string, string | number>) => string

interface ToolParam {
    name: string
    type: string
    required: boolean
    description: string
}

// 页面本地归一化形状。listTools 的 OpenAPI 事实是 ToolMeta | ToolInfo union：
// enriched 有 category/parameters/is_read_only/is_concurrency_safe；legacy 只有
// name/description/args[/example]。legacy 的能力位用 null 表示「未知」，绝不假造。
interface ToolEntry {
    name: string
    description: string
    category: string | null
    params: ToolParam[]
    isReadOnly: boolean | null
    isConcurrencySafe: boolean | null
}

function asText(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

function normalizeParam(raw: unknown): ToolParam {
    const record = (raw ?? {}) as Record<string, unknown>
    return {
        name: asText(record.name),
        type: asText(record.type),
        required: record.required === true,
        description: asText(record.description),
    }
}

function normalizeTool(raw: unknown): ToolEntry | null {
    if (!raw || typeof raw !== 'object') return null
    const record = raw as Record<string, unknown>
    const name = asText(record.name)
    if (!name) return null
    const description = asText(record.description)
    if (Array.isArray(record.parameters)) {
        // enriched ToolMeta
        return {
            name,
            description,
            category: asText(record.category) || null,
            params: (record.parameters as unknown[]).map(normalizeParam),
            isReadOnly: record.is_read_only === true,
            isConcurrencySafe: record.is_concurrency_safe === true,
        }
    }
    // legacy ToolInfo fallback：只有 args，category/能力位一律按未知处理
    const args = Array.isArray(record.args) ? (record.args as unknown[]) : []
    return {
        name,
        description,
        category: null,
        params: args.map(normalizeParam),
        isReadOnly: null,
        isConcurrencySafe: null,
    }
}

function toolCategoryDot(category: string | null) {
    const dots: Record<string, string> = {
        graph: '#2563eb',
        file: '#0d9488',
        generation: '#7c3aed',
        platform: '#d97706',
        retrieval: '#0891b2',
        draw: '#db2777',
        meta: '#6b7280',
    }
    return (category && dots[category]) || '#9ca3af'
}

// disclosure 区域 id：variant 后缀区分 mobile/desktop 两套并存 DOM。
// 名称编码必须无碰撞：字母数字原样保留，其余字符（含 - 与 _）一律编码为
// _<codepoint hex>_，形成一一对应（fs.read 与 fs-read 不会撞 id），且稳定可复现。
function encodeToolName(name: string) {
    return Array.from(name)
        .map((ch) => (/[a-zA-Z0-9]/.test(ch) ? ch : `_${(ch.codePointAt(0) as number).toString(16)}_`))
        .join('')
}

function detailRegionId(variant: 'mobile' | 'desktop', name: string) {
    return `tool-${variant}-detail-${encodeToolName(name)}`
}

interface StatView {
    calls: string
    avg: string
    err: string
    errRate: number | null
}

// 观测三态：查询失败/无该工具统计 = 未知；统计存在且 0 调用 = 明确零调用；非零 = 原格式。
function statView(stats: ToolCallStats | undefined, unavailable: boolean, unknownLabel: string, zeroCallsLabel: string): StatView {
    if (unavailable || !stats) return { calls: unknownLabel, avg: unknownLabel, err: unknownLabel, errRate: null }
    if (stats.call_count === 0) return { calls: '0', avg: zeroCallsLabel, err: zeroCallsLabel, errRate: null }
    return {
        calls: String(stats.call_count),
        avg: `${Math.round(stats.avg_duration_ms)}ms`,
        err: `${Math.round(stats.error_rate * 100)}%`,
        errRate: stats.error_rate,
    }
}

function CapabilityBadges({ tool, t }: { tool: ToolEntry; t: TFn }) {
    // 视觉缩写（RO / ∥）只做紧凑提示，aria-hidden；sr-only 提供全称，不依赖色彩/符号/title。
    return (
        <>
            {tool.isReadOnly === true ? (
                <span className="rounded bg-emerald-50 px-1 py-px text-[10px] font-medium text-emerald-700">
                    <span aria-hidden="true">RO</span>
                    <span className="sr-only">{t('tack.tools.readOnly')}</span>
                </span>
            ) : null}
            {tool.isConcurrencySafe === true ? (
                <span className="rounded bg-sky-50 px-1 py-px text-[10px] font-medium text-sky-700">
                    <span aria-hidden="true">∥</span>
                    <span className="sr-only">{t('tack.tools.concurrent')}</span>
                </span>
            ) : null}
        </>
    )
}

function ToolDetailContent({ tool, zh, t }: { tool: ToolEntry; zh: boolean; t: TFn }) {
    return (
        <div>
            {tool.params.length === 0 ? (
                <p className="text-[13px] text-gray-500">{t('tack.tools.noParams')}</p>
            ) : (
                <table className="w-full text-left text-[13px]">
                    <thead>
                        <tr className="text-[11px] uppercase tracking-wide text-gray-500">
                            <th scope="col" className="py-1 pr-3 font-semibold">{t('tack.tools.thParam')}</th>
                            <th scope="col" className="py-1 pr-3 font-semibold">{t('tack.tools.thType')}</th>
                            <th scope="col" className="py-1 pr-3 font-semibold">{t('tack.tools.thReq')}</th>
                            <th scope="col" className="py-1 font-semibold">{t('tack.tools.thDescription')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {tool.params.map((param) => (
                            <tr key={param.name} className="border-t border-gray-100">
                                <td className="py-1.5 pr-3 font-mono text-gray-900">{param.name}</td>
                                <td className="py-1.5 pr-3 font-mono text-xs text-gray-500">{param.type}</td>
                                <td className="py-1.5 pr-3">
                                    {param.required ? (
                                        <>
                                            <span aria-hidden="true" className="text-red-500">*</span>
                                            <span className="sr-only">{t('tack.tools.required')}</span>
                                        </>
                                    ) : (
                                        <span className="text-gray-300">—</span>
                                    )}
                                </td>
                                <td className="py-1.5 text-gray-700">{paramDesc(tool.name, param.name, param.description, zh)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            <details className="mt-2.5 border-t border-gray-100 pt-2">
                <summary className="cursor-pointer select-none text-[11px] font-semibold uppercase tracking-wide text-gray-400 hover:text-gray-600">
                    {t('tack.tools.rawContract')}
                </summary>
                <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-gray-500">{tool.description}</p>
            </details>
        </div>
    )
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

    const { data: obsData, isError: obsError } = useQuery({
        // 与 tasks 系页面共用 queryKey，命中同一缓存，避免对共享限流桶重复请求。
        queryKey: ['observability-agent'],
        queryFn: () => api.observability.getAgent(),
    })

    const tools = useMemo(() => {
        const raw = (data as { tools?: unknown } | undefined)?.tools
        if (!Array.isArray(raw)) return []
        return raw.map(normalizeTool).filter((tool): tool is ToolEntry => tool !== null)
    }, [data])

    const toolStats = useMemo(
        () => new Map((obsData?.tool_stats ?? []).map((s) => [s.tool_name, s] as const)),
        [obsData],
    )

    const categoryCounts = useMemo(() => {
        const counts = new Map<string, number>()
        for (const tool of tools) {
            if (tool.category) counts.set(tool.category, (counts.get(tool.category) || 0) + 1)
        }
        return counts
    }, [tools])

    const availableCategories = useMemo(() => {
        const extras = Array.from(categoryCounts.keys()).filter((item) => !CATEGORIES.includes(item as (typeof CATEGORIES)[number]))
        return [...CATEGORIES.filter((item) => categoryCounts.has(item)), ...extras]
    }, [categoryCounts])

    const categoryLabel = (category: string | null) => {
        if (!category) return t('tack.tools.categoryUnknown')
        const key = `tack.tools.categories.${category}`
        const label = t(key)
        return label === key ? category : label
    }

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        return tools.filter((tool) => {
            if (categoryFilters.size > 0 && (!tool.category || !categoryFilters.has(tool.category))) return false
            if (readOnlyOnly && tool.isReadOnly !== true) return false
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

    // clear 同时清除所有本地 facets（搜索词、分类、read-only）。
    const hasActiveFacets = categoryFilters.size > 0 || readOnlyOnly || search.trim().length > 0
    const clearFilters = () => {
        setCategoryFilters(new Set())
        setReadOnlyOnly(false)
        setSearch('')
    }

    const countLabel =
        filtered.length !== tools.length
            ? t('tack.tools.countFiltered', { filtered: filtered.length, total: tools.length })
            : t('tack.tools.countAll', { n: tools.length })

    const unknownLabel = t('tack.tools.telemetryUnknown')
    const zeroCallsLabel = t('tack.tools.noCallsYet')
    const statFor = (tool: ToolEntry) => statView(toolStats.get(tool.name), obsError, unknownLabel, zeroCallsLabel)

    const errClass = (stat: StatView) =>
        stat.errRate == null
            ? 'text-gray-400'
            : stat.errRate > 0.2
              ? 'font-semibold text-red-600'
              : stat.errRate > 0
                ? 'text-amber-600'
                : 'text-gray-400'

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.tools.title')}
                count={countLabel}
                description={t('tack.tools.pageDescription')}
            />

            <main className="min-w-0 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-6">
                <aside className="mb-4 space-y-4 lg:sticky lg:top-6 lg:mb-0 lg:self-start">
                    <SearchInput
                        value={search}
                        onChange={setSearch}
                        placeholder={t('tack.tools.searchPlaceholder')}
                        aria-label={t('tack.tools.searchAriaLabel')}
                        clearLabel={t('tack.tools.clearSearch')}
                    />
                    <div>
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">{t('tack.tools.filterCategory')}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {availableCategories.map((cat) => (
                                <Pill key={cat} active={categoryFilters.has(cat)} count={categoryCounts.get(cat) || 0} dot={toolCategoryDot(cat)} onClick={() => toggleCategory(cat)}>
                                    {categoryLabel(cat)}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">{t('tack.tools.filterTraits')}</p>
                        <Pill active={readOnlyOnly} onClick={() => setReadOnlyOnly((value) => !value)}>{t('tack.tools.readOnly')}</Pill>
                    </div>
                    {hasActiveFacets && (
                        <button type="button" onClick={clearFilters} className="text-xs text-blue-600 hover:underline dark:text-blue-400">
                            {t('tack.tools.clearFilters')}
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
                    tools.length === 0 ? (
                        <EmptyState
                            icon={<Wrench className="h-10 w-10" />}
                            title={t('tack.tools.emptyAll')}
                            description={t('tack.tools.emptyAllDescription')}
                        />
                    ) : (
                        <EmptyState
                            icon={<Wrench className="h-10 w-10" />}
                            title={t('tack.tools.empty')}
                            description={t('tack.tools.emptyFilteredDescription')}
                        />
                    )
                ) : (
                    <>
                        {obsError ? (
                            <p role="status" data-testid="tools-telemetry-note" className="mb-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                {t('tack.tools.telemetryUnavailable')}
                            </p>
                        ) : null}
                        <p data-testid="tools-badge-legend" className="mb-2 text-xs text-gray-500">
                            {t('tack.tools.badgesLegend')}
                        </p>

                        {/* <md：工具信息卡（名称/分类/简述/徽章/参数数/观测摘要 + disclosure） */}
                        <ul data-testid="tools-cards" className="space-y-3 md:hidden">
                            {filtered.map((tool) => {
                                const isOpen = expanded.has(tool.name)
                                const detailId = detailRegionId('mobile', tool.name)
                                const stat = statFor(tool)
                                return (
                                    <li
                                        key={tool.name}
                                        data-state={isOpen ? 'open' : 'closed'}
                                        className={`rounded-xl border bg-white ${isOpen ? 'border-blue-300 shadow-sm' : 'border-gray-300/80'}`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => toggle(tool.name)}
                                            aria-expanded={isOpen}
                                            aria-controls={isOpen ? detailId : undefined}
                                            aria-label={t('tack.tools.detailsFor', { name: tool.name })}
                                            className="w-full rounded-t-xl px-4 py-3 text-left transition-colors hover:bg-gray-50"
                                        >
                                            <span className="flex items-center gap-2">
                                                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: toolCategoryDot(tool.category) }} />
                                                <span className="truncate font-mono text-sm font-semibold text-gray-950">{tool.name}</span>
                                                <CapabilityBadges tool={tool} t={t} />
                                                <ChevronDown aria-hidden="true" className={`ml-auto h-4 w-4 shrink-0 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                                            </span>
                                            <span className="mt-1 block text-[13px] text-gray-600">{toolDesc(tool.name, tool.description, zh)}</span>
                                            <span className="mt-2 block text-xs text-gray-500">
                                                {categoryLabel(tool.category)} · {t('tack.tools.args', { n: tool.params.length })} ·{' '}
                                                {t('tack.tools.calls')}: {stat.calls} · {t('tack.tools.avgDuration')}: {stat.avg} · {t('tack.tools.errorRate')}: {stat.err}
                                            </span>
                                        </button>
                                        {isOpen ? (
                                            <div id={detailId} role="region" aria-label={t('tack.tools.detailsFor', { name: tool.name })} className="border-t border-gray-100 bg-gray-50/50 px-4 py-3">
                                                <ToolDetailContent tool={tool} zh={zh} t={t} />
                                            </div>
                                        ) : null}
                                    </li>
                                )
                            })}
                        </ul>

                        {/* md+：真语义 table，横向滚动容器包裹，min-w-[720px] 保留列对比能力 */}
                        <div className="hidden overflow-x-auto rounded-xl border border-gray-300/80 bg-white md:block">
                            <table data-testid="tools-table" className="w-full min-w-[720px] text-left">
                                <thead>
                                    <tr className="border-b border-gray-200 bg-gray-50/80 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                                        <th scope="col" className="px-3.5 py-2">{t('tack.tools.thTool')}</th>
                                        <th scope="col" className="px-2 py-2">{t('tack.tools.thCategory')}</th>
                                        <th scope="col" className="px-2 py-2 text-right">{t('tack.tools.calls')}</th>
                                        <th scope="col" className="px-2 py-2 text-right">{t('tack.tools.avgDuration')}</th>
                                        <th scope="col" className="px-2 py-2 text-right">{t('tack.tools.errorRate')}</th>
                                        <th scope="col" className="px-2 py-2 text-right">{t('tack.tools.params')}</th>
                                        <th scope="col" className="px-3.5 py-2 text-right">
                                            <span className="sr-only">{t('tack.tools.thDetails')}</span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filtered.map((tool) => {
                                        const isOpen = expanded.has(tool.name)
                                        const detailId = detailRegionId('desktop', tool.name)
                                        const stat = statFor(tool)
                                        return (
                                            <Fragment key={tool.name}>
                                                <tr data-state={isOpen ? 'open' : 'closed'} className={`border-b border-gray-100 ${isOpen ? 'bg-blue-50/40' : ''}`}>
                                                    <td className="max-w-0 px-3.5 py-2.5">
                                                        <span className="flex items-center gap-2">
                                                            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: toolCategoryDot(tool.category) }} />
                                                            <span className="truncate font-mono text-sm font-semibold text-gray-950">{tool.name}</span>
                                                            <CapabilityBadges tool={tool} t={t} />
                                                        </span>
                                                        <span className="mt-1 block truncate text-[13px] text-gray-600">{toolDesc(tool.name, tool.description, zh)}</span>
                                                    </td>
                                                    <td className="whitespace-nowrap px-2 py-2.5 text-[13px] text-gray-600">{categoryLabel(tool.category)}</td>
                                                    <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono text-[13px] tabular-nums text-gray-800">{stat.calls}</td>
                                                    <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono text-[13px] tabular-nums text-gray-800">{stat.avg}</td>
                                                    <td className={`whitespace-nowrap px-2 py-2.5 text-right font-mono text-[13px] tabular-nums ${errClass(stat)}`}>{stat.err}</td>
                                                    <td className="whitespace-nowrap px-2 py-2.5 text-right text-xs text-gray-500">{t('tack.tools.args', { n: tool.params.length })}</td>
                                                    <td className="px-3.5 py-2.5 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() => toggle(tool.name)}
                                                            aria-expanded={isOpen}
                                                            aria-controls={isOpen ? detailId : undefined}
                                                            aria-label={t('tack.tools.detailsFor', { name: tool.name })}
                                                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700"
                                                        >
                                                            <ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                                                        </button>
                                                    </td>
                                                </tr>
                                                {isOpen ? (
                                                    <tr data-state="open" className="border-b border-gray-100">
                                                        <td colSpan={7} className="bg-gray-50/50 px-4 py-3">
                                                            <div id={detailId} role="region" aria-label={t('tack.tools.detailsFor', { name: tool.name })}>
                                                                <ToolDetailContent tool={tool} zh={zh} t={t} />
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ) : null}
                                            </Fragment>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
                </div>
            </main>
        </div>
    )
}
