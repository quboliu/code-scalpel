'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, GitBranch, ListChecks, SlidersHorizontal, Sparkles } from 'lucide-react'
import { api, type Skill } from '@/lib/api'
import { AssetCard, type AssetCardTag } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

// 工作流 = 「流程式」执行模式的技能（task 202605200632-unify-skill-set）。
// 内置 strategy 与文档抽取 workflow 已统一进 skills 表，此页只读展示。

const NAMESPACE_OPTIONS = ['doc', 'common', 'code', 'draw', 'system'] as const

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
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [namespaceFilter, setNamespaceFilter] = useState<NamespaceFilter>('all')
    const [filtersOpen, setFiltersOpen] = useState(false)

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

    const workflows = useMemo(
        () =>
            namespaceFilter === 'all'
                ? strategySkills
                : strategySkills.filter((workflow) => getSkillNamespace(workflow) === namespaceFilter),
        [namespaceFilter, strategySkills],
    )

    const toggle = (slug: string) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            if (next.has(slug)) next.delete(slug)
            else next.add(slug)
            return next
        })
    }

    const filterSections: FilterRailSection[] = [
        {
            id: 'namespace',
            title: 'Namespace',
            items: [
                {
                    id: 'all',
                    label: namespaceLabel('all', zh),
                    selected: namespaceFilter === 'all',
                    onToggle: () => setNamespaceFilter('all'),
                    count: strategySkills.length,
                    icon: <Sparkles className="h-3.5 w-3.5" />,
                },
                ...NAMESPACE_OPTIONS.map((namespace) => ({
                    id: namespace,
                    label: namespaceLabel(namespace, zh),
                    selected: namespaceFilter === namespace,
                    onToggle: () => setNamespaceFilter(namespaceFilter === namespace ? 'all' : namespace),
                    count: namespaceCounts[namespace],
                    disabled: namespaceCounts[namespace] === 0 && namespaceFilter !== namespace,
                    icon: <GitBranch className="h-3.5 w-3.5" />,
                })),
            ],
        },
    ]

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

            <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
                <FilterRail
                    title={zh ? '筛选' : 'Filters'}
                    activeCount={namespaceFilter === 'all' ? 0 : 1}
                    sections={filterSections}
                    clearLabel={zh ? '清除' : 'Clear'}
                    onClear={() => setNamespaceFilter('all')}
                    className="sticky top-4 hidden self-start lg:block"
                />

                <main className="min-w-0 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                        <div className="text-[12px] leading-5 text-neutral-500">
                            {zh
                                ? '流程式技能来自 skills 表中的 strategy 执行模式。'
                                : 'Workflow entries come from strategy-mode skills.'}
                        </div>
                        <button
                            type="button"
                            onClick={() => setFiltersOpen((value) => !value)}
                            className={cn(
                                'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors lg:hidden',
                                filtersOpen || namespaceFilter !== 'all'
                                    ? 'border-neutral-900 text-neutral-950'
                                    : 'border-black/[0.08] text-neutral-500 hover:text-neutral-950',
                            )}
                        >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            {zh ? '筛选' : 'Filters'}
                            {namespaceFilter !== 'all' && (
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
                                activeCount={namespaceFilter === 'all' ? 0 : 1}
                                sections={filterSections}
                                clearLabel={zh ? '清除' : 'Clear'}
                                onClear={() => setNamespaceFilter('all')}
                            />
                        </div>
                    )}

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
                            title={zh ? '当前 namespace 下暂无工作流' : 'No workflows in this namespace'}
                            description={zh ? '切换 namespace 或清除筛选。' : 'Switch namespace or clear filters.'}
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
