'use client'

import { Suspense, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Wrench, Zap } from 'lucide-react'
import { api, type Skill } from '@/lib/api'
import { AssetCard, type AssetCardTag } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { ErrorState } from '@/components/hf/ErrorState'
import { PageHeader } from '@/components/hf/PageHeader'
import { SearchInput } from '@/components/hf/SearchInput'
import { Tag } from '@/components/hf/Tag'
import { Pill } from '@/components/tack/Pill'
import { useI18n } from '@/lib/i18n'

const NAMESPACE_OPTIONS = ['doc', 'common', 'code', 'draw', 'system'] as const
const CATEGORY_ORDER = ['analysis', 'exploration', 'generation', 'custom'] as const

type SkillNamespace = (typeof NAMESPACE_OPTIONS)[number]
type SkillMode = 'all' | 'freeform' | 'strategy'
// owner_id 为空/缺失 = 内置技能；有值 = 用户技能。
type SkillSource = 'builtin' | 'user'
// parseList 的稳定返回形状：非法 JSON 或非数组落 error，绝不静默吞成空数组伪装「无限制／无步骤」。
type ParsedList = { items: unknown[]; error: boolean }

const NAMESPACE_LABEL_KEYS: Record<SkillNamespace, string> = {
    doc: 'tack.skills.namespaceDoc',
    common: 'tack.skills.namespaceCommon',
    code: 'tack.skills.namespaceCode',
    draw: 'tack.skills.namespaceDraw',
    system: 'tack.skills.namespaceSystem',
}

const CATEGORY_LABEL_KEYS: Record<string, string> = {
    analysis: 'tack.skills.categoryAnalysis',
    exploration: 'tack.skills.categoryExploration',
    generation: 'tack.skills.categoryGeneration',
    custom: 'tack.skills.categoryCustom',
}

// mode 的唯一真源是 URL ?mode=；白名单（freeform/strategy）之外一律回落 all，不做任何同步。
function deriveSkillMode(param: string | null): SkillMode {
    return param === 'freeform' || param === 'strategy' ? param : 'all'
}

function getSkillNamespace(skill: Skill): SkillNamespace {
    if (skill.namespace) return skill.namespace
    return !skill.owner_id ? 'system' : 'common'
}

function categoryLabel(category: string, t: (key: string) => string) {
    const key = CATEGORY_LABEL_KEYS[category]
    return key ? t(key) : category
}

function categoryDot(category: string) {
    const dots: Record<string, string> = {
        analysis: '#2563eb',
        exploration: '#d97706',
        generation: '#7c3aed',
        custom: '#6b7280',
    }
    return dots[category] || '#9ca3af'
}

function namespaceIconClass(namespace: SkillNamespace) {
    if (namespace === 'doc') return 'border-sky-100 bg-sky-50 text-sky-700'
    if (namespace === 'code') return 'border-emerald-100 bg-emerald-50 text-emerald-700'
    if (namespace === 'draw') return 'border-fuchsia-100 bg-fuchsia-50 text-fuchsia-700'
    if (namespace === 'system') return 'border-neutral-200 bg-neutral-50 text-neutral-700'
    return 'border-slate-200 bg-slate-50 text-slate-700'
}

// 空串/null 视为「未设置」= 合法空列表（保持既有语义）；非法 JSON 或合法但非数组均为 error。
function parseList(json: string | null | undefined): ParsedList {
    if (json == null || json.trim() === '') return { items: [], error: false }
    try {
        const value: unknown = JSON.parse(json)
        return Array.isArray(value) ? { items: value, error: false } : { items: [], error: true }
    } catch {
        return { items: [], error: true }
    }
}

function renderListItem(item: unknown): string {
    return typeof item === 'string' ? item : JSON.stringify(item)
}

export default function TackSkillsPage() {
    return (
        <Suspense
            fallback={
                <AssetGrid>
                    {Array.from({ length: 6 }).map((_, index) => (
                        <CardSkeleton key={index} />
                    ))}
                </AssetGrid>
            }
        >
            <TackSkillsContent />
        </Suspense>
    )
}

function TackSkillsContent() {
    const { t } = useI18n()
    const router = useRouter()
    const searchParams = useSearchParams()
    const [search, setSearch] = useState('')
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [categoryFilters, setCategoryFilters] = useState<Set<string>>(new Set())
    const [namespaceFilters, setNamespaceFilters] = useState<Set<SkillNamespace>>(new Set())
    const [sourceFilter, setSourceFilter] = useState<SkillSource | null>(null)
    // Skills 与 Workflows 已合并为一个一级 tab；执行模式成为纵向筛选维度，唯一真源为 URL ?mode= 深链接。
    const mode = deriveSkillMode(searchParams.get('mode'))

    // Pill 点击只改 URL：all 删除 mode 参数，其余写入 mode；其它 query 参数原样保留。
    const handleModeChange = (value: SkillMode) => {
        const params = new URLSearchParams(searchParams.toString())
        if (value === 'all') params.delete('mode')
        else params.set('mode', value)
        const query = params.toString()
        router.replace(query ? `/tack/skills?${query}` : '/tack/skills', { scroll: false })
    }

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['tack-skills'],
        queryFn: () => api.agent.listSkills(),
    })

    const freeformSkills = useMemo(
        () => (data?.skills ?? []).filter((skill) => (mode === 'all' ? true : skill.execution_mode === mode)),
        [data?.skills, mode],
    )
    const modeCounts = useMemo(() => {
        const all = data?.skills ?? []
        return {
            all: all.length,
            freeform: all.filter((skill) => skill.execution_mode === 'freeform').length,
            strategy: all.filter((skill) => skill.execution_mode === 'strategy').length,
        }
    }, [data?.skills])

    const namespaceCounts = useMemo(() => {
        const counts = NAMESPACE_OPTIONS.reduce<Record<SkillNamespace, number>>((acc, namespace) => {
            acc[namespace] = 0
            return acc
        }, {} as Record<SkillNamespace, number>)
        for (const skill of freeformSkills) counts[getSkillNamespace(skill)] += 1
        return counts
    }, [freeformSkills])

    const categoryCounts = useMemo(() => {
        const counts = new Map<string, number>()
        for (const skill of freeformSkills) counts.set(skill.category, (counts.get(skill.category) || 0) + 1)
        return counts
    }, [freeformSkills])

    // 内置/用户计数基于当前 mode 数据集（freeformSkills），与其它 facet 计数口径一致。
    const sourceCounts = useMemo(() => {
        const counts: Record<SkillSource, number> = { builtin: 0, user: 0 }
        for (const skill of freeformSkills) counts[skill.owner_id ? 'user' : 'builtin'] += 1
        return counts
    }, [freeformSkills])

    const orderedCategories = useMemo(() => {
        const extras = Array.from(categoryCounts.keys()).filter((category) => !CATEGORY_ORDER.includes(category as (typeof CATEGORY_ORDER)[number]))
        return [...CATEGORY_ORDER.filter((category) => categoryCounts.has(category)), ...extras]
    }, [categoryCounts])

    const orderedNamespaces = useMemo(() => NAMESPACE_OPTIONS.filter((namespace) => namespaceCounts[namespace] > 0), [namespaceCounts])

    const skills = useMemo(() => {
        const q = search.trim().toLowerCase()
        return freeformSkills.filter((skill) => {
            if (categoryFilters.size > 0 && !categoryFilters.has(skill.category)) return false
            if (namespaceFilters.size > 0 && !namespaceFilters.has(getSkillNamespace(skill))) return false
            if (sourceFilter === 'builtin' && skill.owner_id) return false
            if (sourceFilter === 'user' && !skill.owner_id) return false
            if (!q) return true
            return [skill.name, skill.slug, skill.description || '', skill.category, getSkillNamespace(skill)].some((value) => value.toLowerCase().includes(q))
        })
    }, [categoryFilters, freeformSkills, namespaceFilters, search, sourceFilter])

    const toggleCategory = (category: string) => {
        setCategoryFilters((prev) => {
            const next = new Set(prev)
            next.has(category) ? next.delete(category) : next.add(category)
            return next
        })
    }

    const toggleNamespace = (namespace: SkillNamespace) => {
        setNamespaceFilters((prev) => {
            const next = new Set(prev)
            next.has(namespace) ? next.delete(namespace) : next.add(namespace)
            return next
        })
    }

    // 同一来源重复点击即取消该 facet。
    const toggleSource = (source: SkillSource) => {
        setSourceFilter((prev) => (prev === source ? null : source))
    }

    const toggle = (slug: string) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            if (next.has(slug)) next.delete(slug)
            else next.add(slug)
            return next
        })
    }

    const activeFilterCount = categoryFilters.size + namespaceFilters.size + (sourceFilter ? 1 : 0)
    const clearFilters = () => {
        setCategoryFilters(new Set<string>())
        setNamespaceFilters(new Set<SkillNamespace>())
        setSourceFilter(null)
    }

    const countLabel =
        skills.length !== freeformSkills.length
            ? t('tack.skills.countFiltered', { shown: skills.length, total: freeformSkills.length })
            : t('tack.skills.countAll', { count: skills.length })

    return (
        <div className="space-y-5">
            <PageHeader title={t('tack.skills.title')} count={countLabel} description={t('tack.skills.subtitle')} />

            <main className="min-w-0 lg:grid lg:grid-cols-[230px_minmax(0,1fr)] lg:items-start lg:gap-6">
                <aside className="mb-4 space-y-4 lg:sticky lg:top-6 lg:mb-0 lg:self-start">
                    <SearchInput
                        value={search}
                        onChange={setSearch}
                        aria-label={t('tack.skills.searchAriaLabel')}
                        placeholder={t('tack.skills.searchPlaceholder')}
                        clearLabel={t('tack.skills.searchClear')}
                    />
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{t('tack.skills.modeHeading')}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {([['all', t('tack.skills.modeAll'), modeCounts.all], ['freeform', t('tack.skills.modeFreeform'), modeCounts.freeform], ['strategy', t('tack.skills.modeStrategy'), modeCounts.strategy]] as Array<[SkillMode, string, number]>).map(([value, label, count]) => (
                                <Pill key={value} active={mode === value} count={count} onClick={() => handleModeChange(value)}>
                                    {label}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{t('tack.skills.categoryHeading')}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {orderedCategories.map((category) => (
                                <Pill key={category} active={categoryFilters.has(category)} count={categoryCounts.get(category) || 0} dot={categoryDot(category)} onClick={() => toggleCategory(category)}>
                                    {categoryLabel(category, t)}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    {(sourceCounts.builtin > 0 || sourceCounts.user > 0) && (
                        <div>
                            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{t('tack.skills.sourceHeading')}</p>
                            <div className="flex flex-col items-start gap-1.5">
                                {sourceCounts.builtin > 0 && (
                                    <Pill active={sourceFilter === 'builtin'} count={sourceCounts.builtin} onClick={() => toggleSource('builtin')}>
                                        {t('tack.skills.sourceBuiltin')}
                                    </Pill>
                                )}
                                {sourceCounts.user > 0 && (
                                    <Pill active={sourceFilter === 'user'} count={sourceCounts.user} onClick={() => toggleSource('user')}>
                                        {t('tack.skills.sourceUser')}
                                    </Pill>
                                )}
                            </div>
                        </div>
                    )}
                    {orderedNamespaces.length > 0 && (
                        <div>
                            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{t('tack.skills.namespaceHeading')}</p>
                            <div className="flex flex-col items-start gap-1.5">
                                {orderedNamespaces.map((namespace) => (
                                    <Pill key={namespace} active={namespaceFilters.has(namespace)} count={namespaceCounts[namespace]} onClick={() => toggleNamespace(namespace)}>
                                        {t(NAMESPACE_LABEL_KEYS[namespace])}
                                    </Pill>
                                ))}
                            </div>
                        </div>
                    )}
                    {activeFilterCount > 0 && (
                        <button type="button" onClick={clearFilters} className="text-xs text-blue-600 hover:underline dark:text-blue-400">
                            {t('tack.skills.clearFilters', { count: activeFilterCount })}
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
                        title={t('tack.skills.loadErrorTitle')}
                        description={t('tack.skills.loadErrorDescription')}
                        error={error}
                        onRetry={() => void refetch()}
                        retryLabel={t('common.retry')}
                    />
                ) : freeformSkills.length === 0 ? (
                    <EmptyState
                        icon={<Zap className="h-10 w-10" />}
                        title={t('tack.skills.emptyNoneTitle')}
                        description={t('tack.skills.emptyNoneDescription')}
                    />
                ) : skills.length === 0 ? (
                    <EmptyState
                        icon={<Zap className="h-10 w-10" />}
                        title={t('tack.skills.emptyFilteredTitle')}
                        description={t('tack.skills.emptyFilteredDescription')}
                    />
                ) : (
                    <AssetGrid>
                        {skills.map((skill) => (
                            <SkillCard
                                key={skill.slug}
                                skill={skill}
                                expanded={expanded.has(skill.slug)}
                                onToggle={() => toggle(skill.slug)}
                            />
                        ))}
                    </AssetGrid>
                )}
                </div>
            </main>
        </div>
    )
}

function SkillCard({
    skill,
    expanded,
    onToggle,
}: {
    skill: Skill
    expanded: boolean
    onToggle: () => void
}) {
    const { t } = useI18n()
    const namespace = getSkillNamespace(skill)
    // allowed_tools 与 steps 各解析一次；error 时详情区诚实降级，绝不伪装成「全部工具可用／无步骤」。
    const tools = parseList(skill.allowed_tools)
    const steps = parseList(skill.steps)
    const isSystem = !skill.owner_id
    const detailsId = `skill-${skill.slug}-details`
    const tags: AssetCardTag[] = [
        { key: 'category', label: categoryLabel(skill.category, t), variant: 'category', value: skill.category },
        { key: 'namespace', label: t(NAMESPACE_LABEL_KEYS[namespace]), variant: 'neutral' },
    ]
    if (isSystem) tags.push({ key: 'system', label: t('tack.skills.builtinTag'), variant: 'neutral' })

    return (
        <AssetCard
            title={skill.name}
            titleText={skill.name}
            description={skill.description || skill.slug}
            typeLabel={skill.execution_mode === 'strategy' ? t('tack.skills.typeStrategy') : t('tack.skills.typeFreeform')}
            typeIcon={<Zap className="h-3.5 w-3.5" />}
            typeIconClassName={namespaceIconClass(namespace)}
            updatedLabel={skill.slug}
            updatedTitle={skill.slug}
            tags={tags}
            footer={
                <div className="flex w-full min-w-0 flex-col gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span>
                            {t('tack.skills.allowedToolsLabel')}:{' '}
                            <strong
                                className="font-semibold text-neutral-700"
                                title={tools.error ? t('tack.skills.allowedToolsInvalid') : undefined}
                            >
                                {tools.error ? '—' : tools.items.length || t('tack.skills.allTools')}
                            </strong>
                        </span>
                        <span className="text-neutral-300">•</span>
                        <span>{skill.status}</span>
                        <button
                            type="button"
                            onClick={onToggle}
                            aria-expanded={expanded}
                            aria-controls={expanded ? detailsId : undefined}
                            className="ml-auto inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-white px-2 py-0.5 text-[11px] font-medium text-neutral-600 transition-colors hover:border-black/15 hover:text-neutral-950"
                        >
                            {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                            {t('tack.skills.detailsToggle')}
                        </button>
                    </div>

                    {expanded && (
                        <div
                            id={detailsId}
                            role="region"
                            aria-label={t('tack.skills.detailsRegion', { name: skill.name })}
                            className="space-y-3 rounded-lg border border-black/[0.06] bg-neutral-50/60 p-3"
                        >
                            <section>
                                <h4 className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-neutral-900">
                                    <Wrench className="h-3.5 w-3.5 text-neutral-500" />
                                    {t('tack.skills.allowedToolsHeading', { count: tools.error ? '—' : tools.items.length })}
                                </h4>
                                {tools.error ? (
                                    <p role="status" className="text-[12px] text-amber-700">
                                        {t('tack.skills.allowedToolsInvalid')}
                                    </p>
                                ) : tools.items.length > 0 ? (
                                    <div className="flex flex-wrap gap-1.5">
                                        {tools.items.map((tool, index) => (
                                            <Tag key={index} label={renderListItem(tool)} variant="neutral" className="font-mono" />
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-[12px] text-neutral-500">{t('tack.skills.allowedToolsNone')}</p>
                                )}
                            </section>

                            {skill.execution_mode === 'strategy' && (steps.error || steps.items.length > 0) && (
                                <section>
                                    <h4 className="mb-2 text-[12px] font-semibold text-neutral-900">{t('tack.skills.stepsHeading')}</h4>
                                    {steps.error ? (
                                        <p role="status" className="text-[12px] text-amber-700">
                                            {t('tack.skills.stepsInvalid')}
                                        </p>
                                    ) : (
                                        <ol className="space-y-1">
                                            {steps.items.map((step, index) => (
                                                <li key={index} className="flex gap-2 text-[12px] text-neutral-600">
                                                    <span className="shrink-0 font-mono text-neutral-400">{index + 1}.</span>
                                                    <span className="min-w-0 break-words">{renderListItem(step)}</span>
                                                </li>
                                            ))}
                                        </ol>
                                    )}
                                </section>
                            )}

                            {skill.prompt && (
                                <section>
                                    <h4 className="mb-2 text-[12px] font-semibold text-neutral-900">{t('tack.skills.promptHeading')}</h4>
                                    <pre
                                        tabIndex={0}
                                        aria-label={t('tack.skills.promptAriaLabel', { name: skill.name })}
                                        className="max-h-[300px] overflow-auto whitespace-pre-wrap rounded-lg border border-black/[0.06] bg-white p-3 text-xs leading-5 text-neutral-700"
                                    >
                                        {skill.prompt}
                                    </pre>
                                </section>
                            )}
                        </div>
                    )}
                </div>
            }
        />
    )
}
