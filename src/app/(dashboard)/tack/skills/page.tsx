'use client'

import { Suspense, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Search, Wrench, Zap } from 'lucide-react'
import { api, type Skill } from '@/lib/api'
import { AssetCard, type AssetCardTag } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { ErrorState } from '@/components/hf/ErrorState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { Pill } from '@/components/tack/Pill'
import { useI18n } from '@/lib/i18n'

const NAMESPACE_OPTIONS = ['doc', 'common', 'code', 'draw', 'system'] as const
const CATEGORY_ORDER = ['analysis', 'exploration', 'generation', 'custom'] as const

type SkillNamespace = (typeof NAMESPACE_OPTIONS)[number]
type NamespaceFilter = 'all' | SkillNamespace
type SkillMode = 'all' | 'freeform' | 'strategy'

// mode 的唯一真源是 URL ?mode=；白名单（freeform/strategy）之外一律回落 all，不做任何同步。
function deriveSkillMode(param: string | null): SkillMode {
    return param === 'freeform' || param === 'strategy' ? param : 'all'
}

function getSkillNamespace(skill: Skill): SkillNamespace {
    if (skill.namespace) return skill.namespace
    return !skill.owner_id ? 'system' : 'common'
}

function namespaceLabel(namespace: NamespaceFilter, zh: boolean) {
    const labels: Record<NamespaceFilter, { zh: string; en: string }> = {
        all: { zh: '全部', en: 'All' },
        doc: { zh: '文档', en: 'Docs' },
        common: { zh: '通用', en: 'Common' },
        code: { zh: '代码', en: 'Code' },
        draw: { zh: '绘图', en: 'Draw' },
        system: { zh: '系统', en: 'System' },
    }
    return zh ? labels[namespace].zh : labels[namespace].en
}

function categoryLabel(category: string, zh: boolean) {
    const labels: Record<string, { zh: string; en: string }> = {
        analysis: { zh: '分析', en: 'Analysis' },
        generation: { zh: '生成', en: 'Generation' },
        exploration: { zh: '探索', en: 'Exploration' },
        custom: { zh: '自定义', en: 'Custom' },
    }
    const item = labels[category]
    if (!item) return category
    return zh ? item.zh : item.en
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

function parseList(json: string): string[] {
    try {
        const value = JSON.parse(json || '[]')
        return Array.isArray(value) ? value : []
    } catch {
        return []
    }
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
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const router = useRouter()
    const searchParams = useSearchParams()
    const [search, setSearch] = useState('')
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [categoryFilters, setCategoryFilters] = useState<Set<string>>(new Set())
    const [namespaceFilters, setNamespaceFilters] = useState<Set<SkillNamespace>>(new Set())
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
            if (!q) return true
            return [skill.name, skill.slug, skill.description || '', skill.category, getSkillNamespace(skill)].some((value) => value.toLowerCase().includes(q))
        })
    }, [categoryFilters, freeformSkills, namespaceFilters, search])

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

    const toggle = (slug: string) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            if (next.has(slug)) next.delete(slug)
            else next.add(slug)
            return next
        })
    }

    const activeFilterCount = categoryFilters.size + namespaceFilters.size
    const clearFilters = () => {
        setCategoryFilters(new Set<string>())
        setNamespaceFilters(new Set<SkillNamespace>())
    }

    const countLabel = `${skills.length}${skills.length !== freeformSkills.length ? ` / ${freeformSkills.length}` : ''} ${
        zh ? '个自主式技能' : skills.length === 1 ? 'freeform skill' : 'freeform skills'
    }`

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.skills.title')}
                count={countLabel}
                description={
                    zh
                        ? '自主式技能拥有专属角色定义、限定工具集和自主决策能力。'
                        : 'Freeform skills carry a role prompt, allowed tools, and autonomous decision-making behavior.'
                }
            />

            <main className="min-w-0 lg:grid lg:grid-cols-[230px_minmax(0,1fr)] lg:items-start lg:gap-6">
                <aside className="mb-4 space-y-4 lg:sticky lg:top-6 lg:mb-0 lg:self-start">
                    <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            aria-label={zh ? '搜索技能' : 'Search skills'}
                            placeholder={zh ? '搜索技能...' : 'Search skills...'}
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                        />
                    </div>
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{zh ? '执行模式' : 'Execution mode'}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {([['all', zh ? '全部' : 'All', modeCounts.all], ['freeform', zh ? '自主式技能' : 'Freeform', modeCounts.freeform], ['strategy', zh ? '策略工作流' : 'Strategy', modeCounts.strategy]] as Array<[SkillMode, string, number]>).map(([value, label, count]) => (
                                <Pill key={value} active={mode === value} count={count} onClick={() => handleModeChange(value)}>
                                    {label}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{zh ? '分类' : 'Category'}</p>
                        <div className="flex flex-col items-start gap-1.5">
                            {orderedCategories.map((category) => (
                                <Pill key={category} active={categoryFilters.has(category)} count={categoryCounts.get(category) || 0} dot={categoryDot(category)} onClick={() => toggleCategory(category)}>
                                    {categoryLabel(category, zh)}
                                </Pill>
                            ))}
                        </div>
                    </div>
                    {orderedNamespaces.length > 0 && (
                        <div>
                            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Namespace</p>
                            <div className="flex flex-col items-start gap-1.5">
                                {orderedNamespaces.map((namespace) => (
                                    <Pill key={namespace} active={namespaceFilters.has(namespace)} count={namespaceCounts[namespace]} onClick={() => toggleNamespace(namespace)}>
                                        {namespaceLabel(namespace, zh)}
                                    </Pill>
                                ))}
                            </div>
                        </div>
                    )}
                    {activeFilterCount > 0 && (
                        <button type="button" onClick={clearFilters} className="text-xs text-blue-600 hover:underline dark:text-blue-400">
                            {zh ? `清除筛选 (${activeFilterCount})` : `Clear (${activeFilterCount})`}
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
                        title={zh ? '尚无自主式技能' : 'No freeform skills yet'}
                        description={
                            zh
                                ? '自主式技能即「执行模式 = 自主式」的技能，包含内置技能和用户自建技能。'
                                : 'Freeform skills are skills whose execution mode is freeform, including built-in and user-created skills.'
                        }
                    />
                ) : skills.length === 0 ? (
                    <EmptyState
                        icon={<Zap className="h-10 w-10" />}
                        title={zh ? '当前筛选下暂无自主式技能' : 'No freeform skills match these filters'}
                        description={zh ? '调整搜索、分类或 namespace。' : 'Adjust search, category, or namespace filters.'}
                    />
                ) : (
                    <AssetGrid>
                        {skills.map((skill) => (
                            <SkillCard
                                key={skill.slug}
                                skill={skill}
                                expanded={expanded.has(skill.slug)}
                                onToggle={() => toggle(skill.slug)}
                                zh={zh}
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
    zh,
}: {
    skill: Skill
    expanded: boolean
    onToggle: () => void
    zh: boolean
}) {
    const namespace = getSkillNamespace(skill)
    const tools = parseList(skill.allowed_tools)
    const isSystem = !skill.owner_id
    const tags: AssetCardTag[] = [
        { key: 'category', label: categoryLabel(skill.category, zh), variant: 'category', value: skill.category },
        { key: 'namespace', label: namespaceLabel(namespace, zh), variant: 'neutral' },
    ]
    if (isSystem) tags.push({ key: 'system', label: zh ? '内置' : 'System', variant: 'neutral' })

    return (
        <div className="min-w-0 space-y-2">
            <AssetCard
                title={skill.name}
                titleText={skill.name}
                description={skill.description || skill.slug}
                typeLabel={skill.execution_mode === 'strategy' ? (zh ? '策略工作流' : 'Strategy workflow') : (zh ? '自主式技能' : 'Freeform skill')}
                typeIcon={<Zap className="h-3.5 w-3.5" />}
                typeIconClassName={namespaceIconClass(namespace)}
                updatedLabel={skill.slug}
                updatedTitle={skill.slug}
                tags={tags}
                footer={
                    <div className="flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span>
                            {zh ? '限定工具' : 'Allowed tools'}: <strong className="font-semibold text-neutral-700">{tools.length || (zh ? '全部' : 'all')}</strong>
                        </span>
                        <span className="text-neutral-300">•</span>
                        <span>{skill.status}</span>
                        <button
                            type="button"
                            onClick={onToggle}
                            className="ml-auto inline-flex items-center gap-1 rounded-full border border-black/[0.06] bg-white px-2 py-0.5 text-[11px] font-medium text-neutral-600 transition-colors hover:border-black/15 hover:text-neutral-950"
                        >
                            {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                            {zh ? '详情' : 'Details'}
                        </button>
                    </div>
                }
            />

            {expanded && (
                <div className="space-y-3 rounded-xl border border-black/[0.07] bg-white p-3 shadow-sm">
                    <section>
                        <h4 className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-neutral-900">
                            <Wrench className="h-3.5 w-3.5 text-neutral-500" />
                            {zh ? '限定工具集' : 'Allowed tools'} ({tools.length})
                        </h4>
                        {tools.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                                {tools.map((tool) => (
                                    <Tag key={tool} label={tool} variant="neutral" className="font-mono" />
                                ))}
                            </div>
                        ) : (
                            <p className="text-[12px] text-neutral-500">{zh ? '未限定工具，可调用全部工具。' : 'No allow-list is set; all tools are available.'}</p>
                        )}
                    </section>

                    {skill.execution_mode === 'strategy' && parseList(skill.steps).length > 0 && (
                        <section>
                            <h4 className="mb-2 text-[12px] font-semibold text-neutral-900">{zh ? '步骤序列' : 'Steps'}</h4>
                            <ol className="space-y-1">
                                {parseList(skill.steps).map((step, index) => (
                                    <li key={index} className="flex gap-2 text-[12px] text-neutral-600">
                                        <span className="shrink-0 font-mono text-neutral-400">{index + 1}.</span>
                                        <span className="min-w-0 break-words">{typeof step === 'string' ? step : JSON.stringify(step)}</span>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    )}

                    {skill.prompt && (
                        <section>
                            <h4 className="mb-2 text-[12px] font-semibold text-neutral-900">{zh ? '角色定义' : 'Role prompt'}</h4>
                            <pre className="max-h-[300px] overflow-auto whitespace-pre-wrap rounded-lg border border-black/[0.06] bg-neutral-50 p-3 text-xs leading-5 text-neutral-700">
                                {skill.prompt}
                            </pre>
                        </section>
                    )}
                </div>
            )}
        </div>
    )
}
