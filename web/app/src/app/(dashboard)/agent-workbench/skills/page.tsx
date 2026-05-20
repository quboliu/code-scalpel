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

function parseList(json: string): string[] {
    try {
        const v = JSON.parse(json || '[]')
        return Array.isArray(v) ? v : []
    } catch {
        return []
    }
}

export default function WorkbenchSkillsPage() {
    const [expanded, setExpanded] = useState<Set<string>>(new Set())

    const { data, isLoading } = useQuery({
        queryKey: ['workbench-skills'],
        queryFn: () => api.agent.listSkills(),
    })

    // Freeform skills carry a role prompt and decide their own tool calls.
    const skills = (data?.skills ?? []).filter((s) => s.execution_mode === 'freeform')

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

            {isLoading ? (
                <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="h-16 rounded-xl bg-muted/50 animate-pulse" />
                    ))}
                </div>
            ) : skills.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-500">
                        <Zap className="h-7 w-7" />
                    </div>
                    <h2 className="text-lg font-semibold text-foreground">尚无自主式技能</h2>
                    <p className="mt-2 max-w-md text-sm text-muted-foreground">
                        自主式技能由 <code className="rounded bg-muted px-1 text-xs">skills/</code> 目录下的 SKILL.md 定义，并在启动时载入技能库。
                    </p>
                </div>
            ) : (
                <div>
                    <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground">
                        <Zap className="h-4 w-4 text-amber-500" />
                        自主式技能 ({skills.length})
                    </h2>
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
                </div>
            )}
        </div>
    )
}

function SkillCard({ skill, expanded, onToggle }: { skill: Skill; expanded: boolean; onToggle: () => void }) {
    const catColor = CATEGORY_COLORS[skill.category] || 'bg-gray-100 text-gray-700'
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
