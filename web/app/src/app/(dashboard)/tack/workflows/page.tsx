'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, GitBranch } from 'lucide-react'
import { api, type Skill } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

// 工作流 = 「流程式」执行模式的技能（task 202605200632-unify-skill-set）。
// 内置 strategy 与文档抽取 workflow 已统一进 skills 表，此页只读展示。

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

interface Step {
    tool_name: string
    description: string
}

function parseSteps(json: string): Step[] {
    try {
        const v = JSON.parse(json || '[]')
        return Array.isArray(v) ? v : []
    } catch {
        return []
    }
}

export default function WorkflowsPage() {
    const [expanded, setExpanded] = useState<Set<string>>(new Set())
    const [namespaceFilter, setNamespaceFilter] = useState<NamespaceFilter>('all')

    const { data, isLoading } = useQuery({
        queryKey: ['tack-workflows'],
        queryFn: () => api.agent.listSkills(),
    })

    // Workflows = strategy-mode skills: a fixed, ordered multi-tool pipeline.
    const strategySkills = (data?.skills ?? []).filter((s) => s.execution_mode === 'strategy')
    const namespaceCounts = NAMESPACE_OPTIONS.reduce<Record<SkillNamespace, number>>((acc, namespace) => {
        acc[namespace] = 0
        return acc
    }, {} as Record<SkillNamespace, number>)
    for (const workflow of strategySkills) namespaceCounts[getSkillNamespace(workflow)] += 1
    const workflows = namespaceFilter === 'all'
        ? strategySkills
        : strategySkills.filter((s) => getSkillNamespace(s) === namespaceFilter)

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
                工作流是固定步骤的多工具编排流程，按预定义顺序依次调用工具，最终汇总生成报告——即「流程式」执行模式的技能。
            </p>

            <NamespaceFilterBar
                value={namespaceFilter}
                onChange={setNamespaceFilter}
                counts={namespaceCounts}
                total={strategySkills.length}
            />

            {isLoading ? (
                <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="h-16 rounded-xl bg-muted/50 animate-pulse" />
                    ))}
                </div>
            ) : strategySkills.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500">
                        <GitBranch className="h-7 w-7" />
                    </div>
                    <h2 className="text-lg font-semibold text-foreground">尚无工作流</h2>
                </div>
            ) : (
                <div>
                    <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground">
                        <GitBranch className="h-4 w-4 text-indigo-500" />
                        流程式技能 ({workflows.length})
                    </h2>
                    {workflows.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-border bg-card py-10 text-center text-sm text-muted-foreground">
                            当前 namespace 下暂无工作流
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {workflows.map((wf) => (
                                <WorkflowCard
                                    key={wf.slug}
                                    workflow={wf}
                                    expanded={expanded.has(wf.slug)}
                                    onToggle={() => toggle(wf.slug)}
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

function WorkflowCard({ workflow, expanded, onToggle }: { workflow: Skill; expanded: boolean; onToggle: () => void }) {
    const namespace = getSkillNamespace(workflow)
    const steps = parseSteps(workflow.steps)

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
                <span className="text-sm font-medium text-foreground">{workflow.name}</span>
                <Badge variant="outline" className="text-[10px]">
                    {workflow.category}
                </Badge>
                <Badge className={`text-[10px] ${NAMESPACE_BADGE_COLORS[namespace]}`}>{namespace}</Badge>
                {workflow.visibility === 'system' && (
                    <Badge variant="secondary" className="text-[10px]">
                        内置
                    </Badge>
                )}
                <span className="truncate text-xs text-muted-foreground">— {workflow.description}</span>
            </div>
            {expanded && (
                <CardContent className="space-y-3 px-4 pb-4 pt-0">
                    <div>
                        <h4 className="mb-2 text-xs font-medium text-foreground">步骤 ({steps.length})</h4>
                        <div className="ml-2 space-y-1">
                            {steps.map((step, i) => (
                                <div key={i} className="flex items-start gap-2">
                                    <div className="flex flex-col items-center">
                                        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-600">
                                            {i + 1}
                                        </div>
                                        {i < steps.length - 1 && <div className="h-4 w-px bg-border" />}
                                    </div>
                                    <div className="min-w-0 pb-1">
                                        <code className="font-mono text-xs text-foreground">{step.tool_name}</code>
                                        <p className="text-[11px] text-muted-foreground">{step.description}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    {workflow.prompt && (
                        <div>
                            <h4 className="mb-2 text-xs font-medium text-foreground">汇总提示词</h4>
                            <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-muted/50 p-3 text-[11px] text-muted-foreground">
                                {workflow.prompt}
                            </pre>
                        </div>
                    )}
                </CardContent>
            )}
        </Card>
    )
}
