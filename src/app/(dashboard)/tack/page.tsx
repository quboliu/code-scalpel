'use client'

import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Activity, ArrowUpRight, Brain, BrainCircuit, DatabaseZap, GitBranch, Settings, Webhook, Wrench, Zap } from 'lucide-react'
import { AssetCard } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { Tag } from '@/components/hf/Tag'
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
    const totalTokens = configData?.token_stats ? configData.token_stats.total_input + configData.token_stats.total_output : 0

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
            stat: configData ? `${configData.generation?.provider} / ${configData.embedding?.provider ?? 'embedding'}` : '...',
            description: zh ? '配置生成模型、Embedding 和路由绑定' : 'Configure generation, embeddings, and routing.',
            kind: zh ? '运行配置' : 'Runtime config',
        },
    ]

    return (
        <div>
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-lg font-semibold">{zh ? 'Agent 控制台' : 'Agent console'}</h1>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t('tack.subtitle')}</p>
                </div>
                <Link href="/tack/llm" className="btn rounded-lg">
                    <Settings className="h-3.5 w-3.5" />
                    {t('tack.tabLLM')}
                </Link>
            </div>

            <div className="space-y-4">
            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <RuntimeTile
                    icon={<BrainCircuit className="h-4 w-4" />}
                    label={zh ? '生成模型' : 'Generation'}
                    value={configData ? `${configData.generation.provider} / ${configData.generation.model}` : '...'}
                    active={Boolean(configData?.generation.configured)}
                />
                <RuntimeTile
                    icon={<DatabaseZap className="h-4 w-4" />}
                    label="Embedding"
                    value={configData ? `${configData.embedding?.provider ?? '-'} / ${configData.embedding?.model ?? '-'}` : '...'}
                    active={Boolean(configData?.embedding?.configured)}
                />
                <RuntimeTile
                    icon={<Settings className="h-4 w-4" />}
                    label={zh ? '配置来源' : 'Config Source'}
                    value={configData?.config_source ?? '...'}
                    active={configData?.config_source === 'database'}
                />
                <RuntimeTile
                    icon={<Activity className="h-4 w-4" />}
                    label={zh ? 'Token 用量' : 'Token Usage'}
                    value={totalTokens ? `${(totalTokens / 1000).toFixed(1)}K` : '0'}
                    active={totalTokens > 0}
                />
            </section>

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
        </div>
    )
}

function RuntimeTile({ icon, label, value, active }: { icon: ReactNode; label: string; value: string; active: boolean }) {
    return (
        <div className="rounded-xl border border-gray-100 bg-gradient-to-b from-gray-50 to-white px-4 py-3 shadow-sm dark:border-gray-800 dark:from-gray-900 dark:to-gray-950">
            <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">{icon}</span>
                    <span className="truncate text-[12px] font-medium text-gray-500">{label}</span>
                </div>
                <Tag label={active ? 'active' : 'idle'} variant="neutral" />
            </div>
            <div className="mt-2 truncate font-mono text-sm font-semibold text-gray-950 dark:text-gray-100">{value}</div>
        </div>
    )
}
