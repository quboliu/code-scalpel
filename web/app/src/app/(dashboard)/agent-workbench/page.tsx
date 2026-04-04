'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Wrench, Zap, GitBranch, Brain, Settings } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

export default function WorkbenchOverview() {
    const { t } = useI18n()

    const { data: toolsData } = useQuery({
        queryKey: ['workbench-tools'],
        queryFn: () => api.agent.listTools(),
    })

    const { data: strategiesData } = useQuery({
        queryKey: ['workbench-strategies'],
        queryFn: () => api.agent.strategies(),
    })

    const { data: skillsData } = useQuery({
        queryKey: ['workbench-skills-overview'],
        queryFn: () => api.agent.listSkills(),
    })

    const { data: decksData } = useQuery({
        queryKey: ['workbench-decks'],
        queryFn: () => api.agent.listCardDecks(),
    })

    const { data: memoryData } = useQuery({
        queryKey: ['workbench-memory-all'],
        queryFn: () => api.agent.listAllMemories(),
    })

    const { data: configData } = useQuery({
        queryKey: ['workbench-config'],
        queryFn: () => api.agent.getConfig(),
    })

    const workflows = (decksData?.card_decks ?? []).filter((d: any) => d.execution_mode === 'strategy')

    const cards = [
        {
            href: '/agent-workbench/tools',
            icon: Wrench,
            iconColor: 'text-blue-600',
            bgColor: 'bg-blue-50',
            title: t('workbench.tabTools'),
            stat: toolsData ? `${(toolsData as any).tools?.length ?? 0} tools` : '...',
        },
        {
            href: '/agent-workbench/skills',
            icon: Zap,
            iconColor: 'text-amber-600',
            bgColor: 'bg-amber-50',
            title: t('workbench.tabSkills'),
            stat: `${skillsData?.skills?.length ?? 0} skills`,
        },
        {
            href: '/agent-workbench/workflows',
            icon: GitBranch,
            iconColor: 'text-indigo-600',
            bgColor: 'bg-indigo-50',
            title: t('workbench.tabWorkflows'),
            stat: `${(strategiesData?.strategies?.length ?? 0) + workflows.length} workflows`,
        },
        {
            href: '/agent-workbench/memory',
            icon: Brain,
            iconColor: 'text-purple-600',
            bgColor: 'bg-purple-50',
            title: t('workbench.tabMemory'),
            stat: `${memoryData?.memories?.length ?? 0} entries`,
        },
        {
            href: '/agent-workbench/llm',
            icon: Settings,
            iconColor: 'text-emerald-600',
            bgColor: 'bg-emerald-50',
            title: t('workbench.tabLLM'),
            stat: configData ? `${configData.generation?.provider} / ${configData.generation?.model}` : '...',
        },
    ]

    return (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {cards.map((card) => (
                <Link key={card.href} href={card.href}>
                    <Card className="transition-shadow hover:shadow-md cursor-pointer h-full">
                        <CardContent className="p-5">
                            <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-lg ${card.bgColor}`}>
                                <card.icon className={`h-5 w-5 ${card.iconColor}`} />
                            </div>
                            <h3 className="font-medium text-foreground">{card.title}</h3>
                            <p className="mt-1 text-sm text-muted-foreground">{card.stat}</p>
                        </CardContent>
                    </Card>
                </Link>
            ))}
        </div>
    )
}
