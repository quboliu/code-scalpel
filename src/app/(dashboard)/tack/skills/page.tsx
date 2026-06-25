'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, SlidersHorizontal, Sparkles, Wrench, Zap } from 'lucide-react'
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

const NAMESPACE_OPTIONS = ['doc', 'common', 'code', 'draw', 'system'] as const

type SkillNamespace = (typeof NAMESPACE_OPTIONS)[number]
type NamespaceFilter = 'all' | SkillNamespace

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

function parseList(json: string): string[] {
    try {
        const value = JSON.parse(json || '[]')
        return Array.isArray(value) ? value : []
    } catch {
        return []
    }
}

export default function TackSkillsPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [namespaceFilter, setNamespaceFilter] = useState<NamespaceFilter>('all')
    const [filtersOpen, setFiltersOpen] = useState(false)

    const { data, isLoading } = useQuery({
        queryKey: ['tack-skills'],
        queryFn: () => api.agent.listSkills(),
    })

    // Freeform skills carry a role prompt and decide their own tool calls.
    const freeformSkills = useMemo(
        () => (data?.skills ?? []).filter((skill) => skill.execution_mode === 'freeform'),
        [data?.skills],
    )

    const namespaceCounts = useMemo(() => {
        const counts = NAMESPACE_OPTIONS.reduce<Record<SkillNamespace, number>>((acc, namespace) => {
            acc[namespace] = 0
            return acc
        }, {} as Record<SkillNamespace, number>)
        for (const skill of freeformSkills) counts[getSkillNamespace(skill)] += 1
        return counts
    }, [freeformSkills])

    const skills = useMemo(
        () =>
            namespaceFilter === 'all'
                ? freeformSkills
                : freeformSkills.filter((skill) => getSkillNamespace(skill) === namespaceFilter),
        [freeformSkills, namespaceFilter],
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
                    count: freeformSkills.length,
                    icon: <Sparkles className="h-3.5 w-3.5" />,
                },
                ...NAMESPACE_OPTIONS.map((namespace) => ({
                    id: namespace,
                    label: namespaceLabel(namespace, zh),
                    selected: namespaceFilter === namespace,
                    onToggle: () => setNamespaceFilter(namespaceFilter === namespace ? 'all' : namespace),
                    count: namespaceCounts[namespace],
                    disabled: namespaceCounts[namespace] === 0 && namespaceFilter !== namespace,
                    icon: <Zap className="h-3.5 w-3.5" />,
                })),
            ],
        },
    ]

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
                                ? '给技能一个目标，它会根据角色定义决定下一步动作。'
                                : 'Give a skill a goal; it decides the next action from its role definition.'}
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
                            title={zh ? '当前 namespace 下暂无自主式技能' : 'No freeform skills in this namespace'}
                            description={zh ? '切换 namespace 或清除筛选。' : 'Switch namespace or clear filters.'}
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
                </main>
            </div>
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
                typeLabel={zh ? '自主式技能' : 'Freeform skill'}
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

                    {skill.prompt && (
                        <section>
                            <h4 className="mb-2 text-[12px] font-semibold text-neutral-900">{zh ? '角色定义' : 'Role prompt'}</h4>
                            <pre className="max-h-[300px] overflow-auto whitespace-pre-wrap rounded-lg border border-black/[0.06] bg-neutral-50 p-3 text-[11px] leading-5 text-neutral-600">
                                {skill.prompt}
                            </pre>
                        </section>
                    )}
                </div>
            )}
        </div>
    )
}
