'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, GitBranch, ListChecks, Search } from 'lucide-react'
import { api, type Skill } from '@/lib/api'
import { AssetCard, type AssetCardTag } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { Pill } from '@/components/tack/Pill'
import { useI18n } from '@/lib/i18n'

// 工作流 = 「流程式」执行模式的技能（task 202605200632-unify-skill-set）。
// 内置 strategy 与文档抽取 workflow 已统一进 skills 表，此页只读展示。

const NAMESPACE_OPTIONS = ['doc', 'common', 'code', 'draw', 'system'] as const
const CATEGORY_ORDER = ['analysis', 'exploration', 'generation', 'custom'] as const

type SkillNamespace = (typeof NAMESPACE_OPTIONS)[number]
type NamespaceFilter = 'all' | SkillNamespace

interface Step {
    tool_name: string
    description: string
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

function parseSteps(json: string): Step[] {
    try {
        const value = JSON.parse(json || '[]')
        return Array.isArray(value) ? value : []
    } catch {
        return []
    }
}

export default function WorkflowsPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const [search, setSearch] = useState('')
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [categoryFilters, setCategoryFilters] = useState<Set<string>>(new Set())
    const [namespaceFilters, setNamespaceFilters] = useState<Set<SkillNamespace>>(new Set())

    const { data, isLoading } = useQuery({
        queryKey: ['tack-workflows'],
        queryFn: () => api.agent.listSkills(),
    })

    // Workflows = strategy-mode skills: a fixed, ordered multi-tool pipeline.
    const strategySkills = useMemo(
        () => (data?.skills ?? []).filter((skill) => skill.execution_mode === 'strategy'),
        [data?.skills],
    )

    const namespaceCounts = useMemo(() => {
        const counts = NAMESPACE_OPTIONS.reduce<Record<SkillNamespace, number>>((acc, namespace) => {
            acc[namespace] = 0
            return acc
        }, {} as Record<SkillNamespace, number>)
        for (const workflow of strategySkills) counts[getSkillNamespace(workflow)] += 1
        return counts
    }, [strategySkills])

    const categoryCounts = useMemo(() => {
        const counts = new Map<string, number>()
        for (const workflow of strategySkills) counts.set(workflow.category, (counts.get(workflow.category) || 0) + 1)
        return counts
    }, [strategySkills])

    const orderedCategories = useMemo(() => {
        const extras = Array.from(categoryCounts.keys()).filter((category) => !CATEGORY_ORDER.includes(category as (typeof CATEGORY_ORDER)[number]))
        return [...CATEGORY_ORDER.filter((category) => categoryCounts.has(category)), ...extras]
    }, [categoryCounts])

    const orderedNamespaces = useMemo(() => NAMESPACE_OPTIONS.filter((namespace) => namespaceCounts[namespace] > 0), [namespaceCounts])

    const workflows = useMemo(() => {
        const q = search.trim().toLowerCase()
        return strategySkills.filter((workflow) => {
            if (categoryFilters.size > 0 && !categoryFilters.has(workflow.category)) return false
            if (namespaceFilters.size > 0 && !namespaceFilters.has(getSkillNamespace(workflow))) return false
            if (!q) return true
            return [workflow.name, workflow.slug, workflow.description || '', workflow.category, getSkillNamespace(workflow)].some((value) => value.toLowerCase().includes(q))
        })
    }, [categoryFilters, namespaceFilters, search, strategySkills])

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

    const countLabel = `${workflows.length}${workflows.length !== strategySkills.length ? ` / ${strategySkills.length}` : ''} ${
        zh ? '个工作流' : workflows.length === 1 ? 'workflow' : 'workflows'
    }`

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.workflows.title')}
                count={countLabel}
                description={
                    zh
                        ? '工作流是固定步骤的多工具编排流程，按预定义顺序依次调用工具并汇总结果。'
                        : 'Workflows are fixed multi-tool pipelines that run predefined steps and synthesize results.'
                }
            />

            <main className="min-w-0 space-y-4">
                <div className="mb-4 space-y-2 border-b border-gray-100 pb-4 dark:border-gray-800">
                    <div className="relative max-w-xs">
                        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            aria-label={zh ? '搜索工作流' : 'Search workflows'}
                            placeholder={zh ? '搜索工作流...' : 'Search workflows...'}
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {orderedCategories.map((category) => (
                            <Pill
                                key={category}
                                active={categoryFilters.has(category)}
                                count={categoryCounts.get(category) || 0}
                                dot={categoryDot(category)}
                                onClick={() => toggleCategory(category)}
                            >
                                {categoryLabel(category, zh)}
                            </Pill>
                        ))}
                        {orderedNamespaces.length > 0 && <span className="mx-1 h-4 w-px bg-gray-200 dark:bg-gray-700" />}
                        {orderedNamespaces.map((namespace) => (
                            <Pill
                                key={namespace}
                                active={namespaceFilters.has(namespace)}
                                count={namespaceCounts[namespace]}
                                onClick={() => toggleNamespace(namespace)}
                            >
                                {namespaceLabel(namespace, zh)}
                            </Pill>
                        ))}
                        {activeFilterCount > 0 && (
                            <button type="button" onClick={clearFilters} className="ml-1 text-xs text-blue-600 hover:underline dark:text-blue-400">
                                {zh ? `清除 (${activeFilterCount})` : `Clear (${activeFilterCount})`}
                            </button>
                        )}
                    </div>
                </div>

                {isLoading ? (
                    <AssetGrid>
                        {Array.from({ length: 6 }).map((_, index) => (
                            <CardSkeleton key={index} />
                        ))}
                    </AssetGrid>
                ) : strategySkills.length === 0 ? (
                    <EmptyState
                        icon={<GitBranch className="h-10 w-10" />}
                        title={zh ? '尚无工作流' : 'No workflows yet'}
                        description={t('tack.workflows.empty')}
                    />
                ) : workflows.length === 0 ? (
                    <EmptyState
                        icon={<GitBranch className="h-10 w-10" />}
                        title={zh ? '当前筛选下暂无工作流' : 'No workflows match these filters'}
                        description={zh ? '调整搜索、分类或 namespace。' : 'Adjust search, category, or namespace filters.'}
                    />
                ) : (
                    <AssetGrid>
                        {workflows.map((workflow) => (
                            <WorkflowCard
                                key={workflow.slug}
                                workflow={workflow}
                                expanded={expanded.has(workflow.slug)}
                                onToggle={() => toggle(workflow.slug)}
                                zh={zh}
                            />
                        ))}
                    </AssetGrid>
                )}
            </main>
        </div>
    )
}

function WorkflowCard({
    workflow,
    expanded,
    onToggle,
    zh,
}: {
    workflow: Skill
    expanded: boolean
    onToggle: () => void
    zh: boolean
}) {
    const namespace = getSkillNamespace(workflow)
    const steps = parseSteps(workflow.steps)
    const isSystem = !workflow.owner_id
    const tags: AssetCardTag[] = [
        { key: 'category', label: categoryLabel(workflow.category, zh), variant: 'category', value: workflow.category },
        { key: 'namespace', label: namespaceLabel(namespace, zh), variant: 'neutral' },
    ]
    if (isSystem) tags.push({ key: 'system', label: zh ? '内置' : 'System', variant: 'neutral' })

    return (
        <div className="min-w-0 space-y-2">
            <AssetCard
                title={workflow.name}
                titleText={workflow.name}
                description={workflow.description || workflow.slug}
                typeLabel={zh ? '流程式技能' : 'Strategy workflow'}
                typeIcon={<GitBranch className="h-3.5 w-3.5" />}
                typeIconClassName={namespaceIconClass(namespace)}
                updatedLabel={workflow.slug}
                updatedTitle={workflow.slug}
                tags={tags}
                footer={
                    <div className="flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span>
                            {zh ? '步骤' : 'Steps'}: <strong className="font-semibold text-neutral-700">{steps.length}</strong>
                        </span>
                        <span className="text-neutral-300">•</span>
                        <span>{workflow.status}</span>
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
                            <ListChecks className="h-3.5 w-3.5 text-neutral-500" />
                            {zh ? '步骤' : 'Steps'} ({steps.length})
                        </h4>
                        <div className="space-y-1.5">
                            {steps.map((step, index) => (
                                <div key={`${step.tool_name}-${index}`} className="grid gap-2 rounded-lg bg-neutral-50 p-2.5 text-[12px] sm:grid-cols-[28px_minmax(0,0.9fr)_minmax(0,1.5fr)]">
                                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-neutral-900 text-[10px] font-semibold text-white">
                                        {index + 1}
                                    </span>
                                    <code className="truncate font-mono text-neutral-950">{step.tool_name}</code>
                                    <p className="min-w-0 text-neutral-500">{step.description}</p>
                                </div>
                            ))}
                            {steps.length === 0 && (
                                <p className="rounded-lg bg-neutral-50 p-2.5 text-[12px] text-neutral-500">
                                    {zh ? '该工作流尚未配置步骤。' : 'This workflow has no configured steps.'}
                                </p>
                            )}
                        </div>
                    </section>

                    {workflow.prompt && (
                        <section>
                            <h4 className="mb-2 text-[12px] font-semibold text-neutral-900">{zh ? '汇总提示词' : 'Synthesis prompt'}</h4>
                            <pre className="max-h-[300px] overflow-auto whitespace-pre-wrap rounded-lg border border-black/[0.06] bg-neutral-50 p-3 text-[11px] leading-5 text-neutral-600">
                                {workflow.prompt}
                            </pre>
                        </section>
                    )}
                </div>
            )}
        </div>
    )
}
