'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Wrench, Zap, GitBranch, Brain, Settings, Webhook } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

export default function TackOverview() {
    const { t } = useI18n()

    const { data: toolsData } = useQuery({
        queryKey: ['tack-tools'],
        queryFn: () => api.agent.listTools(),
    })

    const { data: skillsData } = useQuery({
        queryKey: ['tack-skills-overview'],
        queryFn: () => api.agent.listSkills(),
    })

    const { data: decksData } = useQuery({
        queryKey: ['tack-decks'],
        queryFn: () => api.agent.listSkills(),
    })

    const { data: memoryData } = useQuery({
        queryKey: ['tack-memory-all'],
        queryFn: () => api.agent.listAllMemories(),
    })

    const { data: configData } = useQuery({
        queryKey: ['tack-config'],
        queryFn: () => api.agent.getConfig(),
    })

    const { data: hooksData } = useQuery({
        queryKey: ['tack-hooks-overview'],
        queryFn: () => api.hooks.list(),
    })

    const workflows = (decksData?.skills ?? []).filter((d: any) => d.execution_mode === 'strategy')

    const cards = [
        {
            href: '/tack/tools',
            icon: Wrench,
            iconColor: 'text-blue-600',
            bgColor: 'bg-blue-50',
            title: t('tack.tabTools'),
            stat: toolsData ? `${(toolsData as any).tools?.length ?? 0} tools` : '...',
        },
        {
            href: '/tack/skills',
            icon: Zap,
            iconColor: 'text-amber-600',
            bgColor: 'bg-amber-50',
            title: t('tack.tabSkills'),
            stat: `${skillsData?.skills?.length ?? 0} skills`,
        },
        {
            href: '/tack/workflows',
            icon: GitBranch,
            iconColor: 'text-indigo-600',
            bgColor: 'bg-indigo-50',
            title: t('tack.tabWorkflows'),
            stat: `${workflows.length} workflows`,
        },
        {
            href: '/tack/memory',
            icon: Brain,
            iconColor: 'text-fuchsia-600',
            bgColor: 'bg-fuchsia-50',
            title: t('tack.tabMemory'),
            stat: `${memoryData?.memories?.length ?? 0} entries`,
        },
        {
            href: '/tack/hooks',
            icon: Webhook,
            iconColor: 'text-cyan-600',
            bgColor: 'bg-cyan-50',
            title: 'Hooks',
            stat: `${hooksData?.hooks?.length ?? 0} hooks`,
        },
        {
            href: '/tack/llm',
            icon: Settings,
            iconColor: 'text-emerald-600',
            bgColor: 'bg-emerald-50',
            title: t('tack.tabLLM'),
            stat: configData ? `${configData.generation?.provider} / ${configData.generation?.model}` : '...',
        },
    ]

    return (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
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
