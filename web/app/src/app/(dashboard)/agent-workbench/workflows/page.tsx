'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, GitBranch } from 'lucide-react'
import { api, type Skill } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

// 工作流 = 「流程式」执行模式的技能（task 202605200632-unify-skill-set）。
// 内置 strategy 与文档抽取 workflow 已统一进 skills 表，此页只读展示。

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

    const { data, isLoading } = useQuery({
        queryKey: ['workbench-workflows'],
        queryFn: () => api.agent.listSkills(),
    })

    // Workflows = strategy-mode skills: a fixed, ordered multi-tool pipeline.
    const workflows = (data?.skills ?? []).filter((s) => s.execution_mode === 'strategy')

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

            {isLoading ? (
                <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="h-16 rounded-xl bg-muted/50 animate-pulse" />
                    ))}
                </div>
            ) : workflows.length === 0 ? (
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
                </div>
            )}
        </div>
    )
}

function WorkflowCard({ workflow, expanded, onToggle }: { workflow: Skill; expanded: boolean; onToggle: () => void }) {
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
