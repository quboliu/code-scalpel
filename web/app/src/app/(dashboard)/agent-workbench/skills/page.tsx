'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, Zap, Wrench } from 'lucide-react'
import { api, type SkillDefinition } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'

const CATEGORY_COLORS: Record<string, string> = {
    analysis: 'bg-blue-100 text-blue-700',
    exploration: 'bg-emerald-100 text-emerald-700',
    generation: 'bg-purple-100 text-purple-700',
}

export default function SkillsPage() {
    const { t } = useI18n()
    const [expanded, setExpanded] = useState<Set<string>>(new Set())

    const { data, isLoading } = useQuery({
        queryKey: ['workbench-skills'],
        queryFn: () => api.agent.listSkills(),
    })

    const skills = data?.skills ?? []

    const toggle = (slug: string) => {
        setExpanded(prev => {
            const next = new Set(prev)
            next.has(slug) ? next.delete(slug) : next.add(slug)
            return next
        })
    }

    return (
        <div className="space-y-6">
            <p className="text-xs text-muted-foreground">
                技能是 Agent 的原子能力单元。每个技能拥有专属角色定义、限定工具集和自主决策能力——给它一个目标，它自己决定怎么做。
            </p>

            {isLoading ? (
                <div className="space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="h-16 rounded-xl bg-muted/50 animate-pulse" />
                    ))}
                </div>
            ) : skills.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-500 mb-4">
                        <Zap className="h-7 w-7" />
                    </div>
                    <h2 className="text-lg font-semibold text-foreground">尚无技能</h2>
                    <p className="mt-2 max-w-md text-sm text-muted-foreground">
                        请确保 <code className="bg-muted px-1 rounded text-xs">skills/</code> 目录下包含技能定义文件。
                    </p>
                </div>
            ) : (
                <div>
                    <h2 className="text-sm font-medium text-foreground mb-3 flex items-center gap-2">
                        <Zap className="h-4 w-4 text-amber-500" />
                        已加载技能 ({skills.length})
                    </h2>
                    <div className="space-y-2">
                        {skills.map(skill => (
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

function SkillCard({ skill, expanded, onToggle }: {
    skill: SkillDefinition
    expanded: boolean
    onToggle: () => void
}) {
    const catColor = CATEGORY_COLORS[skill.category] || 'bg-gray-100 text-gray-700'

    return (
        <Card>
            <div className="flex items-center gap-3 p-4 cursor-pointer hover:bg-muted/30 transition-colors" onClick={onToggle}>
                {expanded
                    ? <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    : <ChevronRight className="h-4 w-4 text-muted-foreground" />
                }
                <span className="text-sm font-medium text-foreground">{skill.name}</span>
                <Badge className={`text-[10px] ${catColor}`}>{skill.category}</Badge>
                <span className="text-xs text-muted-foreground">— {skill.description}</span>
            </div>
            {expanded && (
                <CardContent className="pt-0 pb-4 px-4 space-y-4">
                    {/* Allowed tools */}
                    {skill.allowed_tools && skill.allowed_tools.length > 0 && (
                        <div>
                            <h4 className="text-xs font-medium text-foreground mb-2 flex items-center gap-1.5">
                                <Wrench className="h-3 w-3" />
                                限定工具集 ({skill.allowed_tools.length})
                            </h4>
                            <div className="flex flex-wrap gap-1.5">
                                {skill.allowed_tools.map(tool => (
                                    <span key={tool} className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                                        {tool}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Skill prompt preview */}
                    {skill.prompt && (
                        <div>
                            <h4 className="text-xs font-medium text-foreground mb-2">角色定义</h4>
                            <pre className="text-[11px] text-muted-foreground bg-muted/50 rounded-md p-3 overflow-x-auto whitespace-pre-wrap max-h-[300px] overflow-y-auto">
                                {skill.prompt}
                            </pre>
                        </div>
                    )}
                </CardContent>
            )}
        </Card>
    )
}
