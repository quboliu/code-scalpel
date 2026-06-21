'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { ArrowUpRight, Brain, GitBranch, Settings, Webhook, Wrench, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AssetCard } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { PageHeader } from '@/components/hf/PageHeader'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

export default function TackOverview() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'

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
            typeIconClassName: 'border-sky-100 bg-sky-50 text-sky-700',
            title: t('tack.tabTools'),
            stat: toolsData ? `${(toolsData as any).tools?.length ?? 0} tools` : '...',
            description: zh ? '浏览 agent 可调用工具和运行指标' : 'Browse callable agent tools and runtime metrics.',
            kind: zh ? '工具目录' : 'Tool directory',
        },
        {
            href: '/tack/skills',
            icon: Zap,
            typeIconClassName: 'border-violet-100 bg-violet-50 text-violet-700',
            title: t('tack.tabSkills'),
            stat: `${skillsData?.skills?.length ?? 0} skills`,
            description: zh ? '管理可命名、可复用的 agent 能力' : 'Manage named reusable agent capabilities.',
            kind: zh ? '技能中心' : 'Skills center',
        },
        {
            href: '/tack/workflows',
            icon: GitBranch,
            typeIconClassName: 'border-indigo-100 bg-indigo-50 text-indigo-700',
            title: t('tack.tabWorkflows'),
            stat: `${workflows.length} workflows`,
            description: zh ? '组织多步骤策略和工作流编排' : 'Organize multi-step strategies and workflow runs.',
            kind: zh ? '工作流' : 'Workflows',
        },
        {
            href: '/tack/memory',
            icon: Brain,
            typeIconClassName: 'border-fuchsia-100 bg-fuchsia-50 text-fuchsia-700',
            title: t('tack.tabMemory'),
            stat: `${memoryData?.memories?.length ?? 0} entries`,
            description: zh ? '查看跨项目记忆和可检索上下文' : 'Review cross-project memory and retrievable context.',
            kind: zh ? '记忆' : 'Memory',
        },
        {
            href: '/tack/hooks',
            icon: Webhook,
            typeIconClassName: 'border-cyan-100 bg-cyan-50 text-cyan-700',
            title: 'Hooks',
            stat: `${hooksData?.hooks?.length ?? 0} hooks`,
            description: zh ? '配置事件驱动的 agent 自动化入口' : 'Configure event-driven agent automation hooks.',
            kind: 'Hooks',
        },
        {
            href: '/tack/llm',
            icon: Settings,
            typeIconClassName: 'border-emerald-100 bg-emerald-50 text-emerald-700',
            title: t('tack.tabLLM'),
            stat: configData ? `${configData.generation?.provider} / ${configData.generation?.model}` : '...',
            description: zh ? '检查 provider、模型和执行配置' : 'Inspect provider, model, and execution configuration.',
            kind: zh ? '配置' : 'Config',
        },
    ]

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.tabOverview')}
                count={`${cards.length} ${zh ? '个配置面板' : 'configuration panels'}`}
                description={t('tack.subtitle')}
                action={
                    <Link href="/tack/llm">
                        <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                            <Settings className="h-3.5 w-3.5" />
                            {t('tack.tabLLM')}
                        </Button>
                    </Link>
                }
            />

            <AssetGrid className="xl:grid-cols-3 2xl:grid-cols-6">
                {cards.map((card) => {
                    const Icon = card.icon
                    return (
                        <AssetCard
                            key={card.href}
                            href={card.href}
                            title={card.title}
                            titleText={String(card.title)}
                            description={card.description}
                            typeLabel={card.kind}
                            typeIcon={<Icon className="h-3.5 w-3.5" />}
                            typeIconClassName={card.typeIconClassName}
                            tags={[{ key: 'stat', label: card.stat, variant: 'neutral' }]}
                            footerItems={[
                                {
                                    key: 'open',
                                    icon: <ArrowUpRight className="h-3 w-3" />,
                                    label: zh ? '打开面板' : 'Open panel',
                                },
                            ]}
                            ariaLabel={String(card.title)}
                        />
                    )
                })}
            </AssetGrid>
        </div>
    )
}
