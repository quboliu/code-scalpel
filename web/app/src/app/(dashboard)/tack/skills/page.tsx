'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Zap, Wrench } from 'lucide-react'
import { api, type Skill } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

const CATEGORY_COLORS: Record<string, string> = {
    analysis: 'bg-blue-100 text-blue-700',
    exploration: 'bg-emerald-100 text-emerald-700',
    generation: 'bg-purple-100 text-purple-700',
}

const NAMESPACE_OPTIONS = ['doc', 'common', 'code', 'draw', 'system'] as const

type SkillNamespace = (typeof NAMESPACE_OPTIONS)[number]
type NamespaceFilter = 'all' | SkillNamespace

const NAMESPACE_BADGE_COLORS: Record<SkillNamespace, string> = {
    doc: 'bg-sky-100 text-sky-700',
    common: 'bg-slate-100 text-slate-700',
    code: 'bg-emerald-100 text-emerald-700',
    draw: 'bg-fuchsia-100 text-fuchsia-700',
    system: 'bg-amber-100 text-amber-700',
}

function getSkillNamespace(skill: Skill): SkillNamespace {
    if (skill.namespace) return skill.namespace
    return skill.visibility === 'system' ? 'system' : 'common'
}

function filterButtonClass(active: boolean): string {
    return [
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-medium transition-colors',
        active
            ? 'bg-foreground text-background shadow-sm'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
    ].join(' ')
}

function parseList(json: string): string[] {
    try {
        const v = JSON.parse(json || '[]')
        return Array.isArray(v) ? v : []
    } catch {
        return []
    }
}

export default function TackSkillsPage() {
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [namespaceFilter, setNamespaceFilter] = useState<NamespaceFilter>('all')

    const { data, isLoading } = useQuery({
        queryKey: ['tack-skills'],
        queryFn: () => api.agent.listSkills(),
    })

    // Freeform skills carry a role prompt and decide their own tool calls.
    const freeformSkills = (data?.skills ?? []).filter((s) => s.execution_mode === 'freeform')
    const namespaceCounts = NAMESPACE_OPTIONS.reduce<Record<SkillNamespace, number>>((acc, namespace) => {
        acc[namespace] = 0
        return acc
    }, {} as Record<SkillNamespace, number>)
    for (const skill of freeformSkills) namespaceCounts[getSkillNamespace(skill)] += 1
    const skills = namespaceFilter === 'all'
        ? freeformSkills
        : freeformSkills.filter((s) => getSkillNamespace(s) === namespaceFilter)

    const toggle = (slug: string) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            if (next.has(slug)) next.delete(slug)
            else next.add(slug)
            return next
        })
    }

    return (
        <div className="space-y-6">
            <p className="text-xs text-muted-foreground">
                技能是 Agent 的原子能力单元。自主式技能拥有专属角色定义、限定工具集和自主决策能力——给它一个目标，它自己决定怎么做。
            </p>

            <NamespaceFilterBar
                value={namespaceFilter}
                onChange={setNamespaceFilter}
                counts={namespaceCounts}
                total={freeformSkills.length}
            />

            {isLoading ? (
                <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="h-16 rounded-xl bg-muted/50 animate-pulse" />
                    ))}
                </div>
            ) : freeformSkills.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-500">
                        <Zap className="h-7 w-7" />
                    </div>
                    <h2 className="text-lg font-semibold text-foreground">尚无自主式技能</h2>
                    <p className="mt-2 max-w-md text-sm text-muted-foreground">
                        自主式技能即「执行模式 = 自主式」的技能，统一收录在「SKILL集」中——既包含内置技能，也包含用户自建技能。
                    </p>
                </div>
            ) : (
                <div>
                    <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground">
                        <Zap className="h-4 w-4 text-amber-500" />
                        自主式技能 ({skills.length})
                    </h2>
                    {skills.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-border bg-card py-10 text-center text-sm text-muted-foreground">
                            当前 namespace 下暂无自主式技能
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {skills.map((skill) => (
                                <SkillCard
                                    key={skill.slug}
                                    skill={skill}
                                    expanded={expanded.has(skill.slug)}
                                    onToggle={() => toggle(skill.slug)}
                                />
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

function NamespaceFilterBar({
    value,
    onChange,
    counts,
    total,
}: {
    value: NamespaceFilter
    onChange: (value: NamespaceFilter) => void
    counts: Record<SkillNamespace, number>
    total: number
}) {
    return (
        <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-border/60 bg-card/60 p-1">
            <button type="button" onClick={() => onChange('all')} className={filterButtonClass(value === 'all')}>
                全部
                <span className={value === 'all' ? 'rounded-full bg-white/20 px-1.5 text-[10px]' : 'rounded-full bg-muted px-1.5 text-[10px]'}>
                    {total}
                </span>
            </button>
            {NAMESPACE_OPTIONS.map((namespace) => {
                const active = value === namespace
                return (
                    <button
                        key={namespace}
                        type="button"
                        onClick={() => onChange(active ? 'all' : namespace)}
                        className={filterButtonClass(active)}
                    >
                        {namespace}
                        <span className={active ? 'rounded-full bg-white/20 px-1.5 text-[10px]' : 'rounded-full bg-muted px-1.5 text-[10px]'}>
                            {counts[namespace]}
                        </span>
                    </button>
                )
            })}
        </div>
    )
}

function SkillCard({ skill, expanded, onToggle }: { skill: Skill; expanded: boolean; onToggle: () => void }) {
    const catColor = CATEGORY_COLORS[skill.category] || 'bg-gray-100 text-gray-700'
    const namespace = getSkillNamespace(skill)
    const tools = parseList(skill.allowed_tools)

    return (
        <Card>
            <div
                className="flex cursor-pointer items-center gap-3 p-4 transition-colors hover:bg-muted/30"
                onClick={onToggle}
            >
                {expanded ? (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                ) : (
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                )}
                <span className="text-sm font-medium text-foreground">{skill.name}</span>
                <Badge className={`text-[10px] ${catColor}`}>{skill.category}</Badge>
                <Badge className={`text-[10px] ${NAMESPACE_BADGE_COLORS[namespace]}`}>{namespace}</Badge>
                <span className="text-xs text-muted-foreground">— {skill.description}</span>
            </div>
            {expanded && (
                <CardContent className="space-y-4 px-4 pb-4 pt-0">
                    {tools.length > 0 && (
                        <div>
                            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-medium text-foreground">
                                <Wrench className="h-3 w-3" />
                                限定工具集 ({tools.length})
                            </h4>
                            <div className="flex flex-wrap gap-1.5">
                                {tools.map((tool) => (
                                    <span
                                        key={tool}
                                        className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                                    >
                                        {tool}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {skill.prompt && (
                        <div>
                            <h4 className="mb-2 text-xs font-medium text-foreground">角色定义</h4>
                            <pre className="max-h-[300px] overflow-x-auto overflow-y-auto whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-[11px] text-muted-foreground">
                                {skill.prompt}
                            </pre>
                        </div>
                    )}
                </CardContent>
            )}
        </Card>
    )
}
