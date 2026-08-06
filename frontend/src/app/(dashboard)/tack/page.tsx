'use client'

// TACK Overview —— 配置资产台账（task 202607050155-console-monitor-redesign）。
// 原六张「Open panel」导航卡（与侧栏重复的摆设）替换为：运行时状态条 + 资产 KPI
//（注册表驱动，带分布微图）+ 资产分布图卡 + 最近变更流。导航职责归还侧栏。
import { useMemo } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, BrainCircuit, Clock3, Coins, DatabaseZap, GitBranch, Settings, Webhook, Wrench, Zap } from 'lucide-react'

import { PageHeader } from '@/components/hf/PageHeader'
import { ErrorState } from '@/components/hf/ErrorState'
import { BarRow } from '@/components/viz/BarRow'
import { Donut } from '@/components/viz/Donut'
import { StatTile, type StatTileProps } from '@/components/viz/StatTile'
import { formatNumber, seriesColor } from '@/components/viz/theme'
import { api, type AgentMemoryEntry, type Skill } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'

function countBy<T>(items: T[], pick: (item: T) => string): Array<{ label: string; value: number }> {
    const counts = new Map<string, number>()
    for (const item of items) {
        const key = pick(item) || 'other'
        counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return Array.from(counts.entries())
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)
}

export default function TackOverview() {
    const { locale } = useI18n()
    const zh = locale === 'zh'

    const toolsQuery = useQuery({ queryKey: ['tack-tools'], queryFn: () => api.agent.listTools() })
    const skillsQuery = useQuery({ queryKey: ['tack-skills-overview'], queryFn: () => api.agent.listSkills() })
    const memoryQuery = useQuery({ queryKey: ['tack-memory-all'], queryFn: () => api.agent.listAllMemories() })
    const configQuery = useQuery({ queryKey: ['tack-config'], queryFn: () => api.agent.getConfig() })
    const hooksQuery = useQuery({ queryKey: ['tack-hooks-overview'], queryFn: () => api.hooks.list() })

    // 派生数组用 useMemo 钉住引用（依赖稳定的 query.data），避免 `?? []` 每渲染新建
    // 导致下游 useMemo 依赖抖动（exhaustive-deps 警告）。
    const tools = useMemo(
        () => (toolsQuery.data as { tools?: Array<{ name: string; category?: string; is_read_only?: boolean }> } | undefined)?.tools ?? [],
        [toolsQuery.data],
    )
    const skills = useMemo(() => (skillsQuery.data?.skills ?? []) as Skill[], [skillsQuery.data])
    const freeform = useMemo(() => skills.filter((skill) => skill.execution_mode === 'freeform'), [skills])
    const workflows = useMemo(() => skills.filter((skill) => skill.execution_mode === 'strategy'), [skills])
    const memories = useMemo(() => (memoryQuery.data?.memories ?? []) as AgentMemoryEntry[], [memoryQuery.data])
    const hooks = useMemo(() => hooksQuery.data?.hooks ?? [], [hooksQuery.data])
    const config = configQuery.data

    // ── 查询状态聚合：任一失败 → 页首信息条（可重试），不静默吞成空数组 ─────
    const queryStates = [
        { label: zh ? '工具' : 'Tools', query: toolsQuery },
        { label: zh ? '技能' : 'Skills', query: skillsQuery },
        { label: zh ? '记忆' : 'Memory', query: memoryQuery },
        { label: zh ? 'LLM 配置' : 'LLM config', query: configQuery },
        { label: 'Hooks', query: hooksQuery },
    ]
    const isAnyLoading = queryStates.some(({ query }) => query.isLoading)
    const failedQueries = queryStates.filter(({ query }) => query.isError)
    const failedNames = failedQueries.map(({ label }) => label).join(zh ? '、' : ', ')
    const retryFailed = () => {
        for (const { query } of failedQueries) void query.refetch()
    }

    const tokenStats = config?.token_stats
    const totalTokens = tokenStats ? tokenStats.total_input + tokenStats.total_output : 0
    const flags = Object.entries(config?.feature_flags ?? {})
    const flagsOn = flags.filter(([, value]) => value === true || value === 'true').length

    // ── 资产 KPI 注册表：新增资产类型 = 追加一条定义 ─────────────────────────
    const metrics = useMemo<StatTileProps[]>(() => [
        {
            label: zh ? '工具' : 'Tools',
            value: String(tools.length),
            icon: Wrench,
            hint: zh ? `${tools.filter((tool) => tool.is_read_only).length} 只读` : `${tools.filter((tool) => tool.is_read_only).length} read-only`,
            href: '/tack/tools',
            loading: toolsQuery.isLoading,
        },
        {
            label: zh ? '技能' : 'Skills',
            value: String(freeform.length),
            icon: Zap,
            hint: `${countBy(freeform, (skill) => skill.category)[0]?.label ?? '—'} ${zh ? '为主' : 'leading'}`,
            href: '/tack/skills',
            loading: skillsQuery.isLoading,
        },
        {
            label: zh ? '工作流' : 'Workflows',
            value: String(workflows.length),
            icon: GitBranch,
            href: '/tack/skills?mode=strategy',
            loading: skillsQuery.isLoading,
        },
        {
            label: zh ? '记忆' : 'Memory',
            value: String(memories.length),
            icon: BrainCircuit,
            hint: zh ? `${memories.filter((memory) => memory.source === 'confirmed').length} 已确认` : `${memories.filter((memory) => memory.source === 'confirmed').length} confirmed`,
            href: '/tack/memory',
            loading: memoryQuery.isLoading,
        },
        {
            label: 'Hooks',
            value: `${hooks.filter((hook) => hook.enabled).length}/${hooks.length}`,
            icon: Webhook,
            hint: zh ? '启用/总数' : 'enabled/total',
            tone: hooks.length > 0 && hooks.every((hook) => !hook.enabled) ? 'warning' : 'default',
            href: '/tack/hooks',
            loading: hooksQuery.isLoading,
        },
        {
            label: 'Feature flags',
            value: `${flagsOn}/${flags.length}`,
            icon: Settings,
            hint: zh ? '开启/总数' : 'on/total',
            href: '/tack/llm#flags',
            loading: configQuery.isLoading,
        },
    ], [flags.length, flagsOn, freeform, hooks, memories, tools, workflows.length, zh, toolsQuery.isLoading, skillsQuery.isLoading, memoryQuery.isLoading, hooksQuery.isLoading, configQuery.isLoading])

    const skillCategoryBars = countBy([...freeform, ...workflows], (skill) => skill.category).map((item, index) => ({ ...item, color: seriesColor(index) }))
    const toolCategoryBars = countBy(tools, (tool) => tool.category ?? 'other').map((item, index) => ({ ...item, color: seriesColor(index) }))
    const memoryKindDonut = countBy(memories, (memory) => memory.kind ?? 'note').map((item, index) => ({ ...item, color: seriesColor(index), value: item.value }))
    const topMemories = memories.slice().sort((a, b) => (b.use_count ?? 0) - (a.use_count ?? 0)).slice(0, 5)
    const tokenByProvider = Object.entries(tokenStats?.by_provider ?? {}).map(([provider, stats], index) => ({
        label: provider,
        value: stats.total_input + stats.total_output,
        color: seriesColor(index),
    }))

    // 最近变更流：三类资产按 updated_at 合流（有价值的动态，替代导航卡）。
    const recentChanges = useMemo(() => {
        const entries: Array<{ key: string; label: string; kind: string; at: string; href: string }> = []
        for (const skill of skills) {
            entries.push({ key: `skill-${skill.id}`, label: skill.name, kind: skill.execution_mode === 'strategy' ? (zh ? '工作流' : 'Workflow') : (zh ? '技能' : 'Skill'), at: skill.updated_at, href: skill.execution_mode === 'strategy' ? '/tack/skills?mode=strategy' : '/tack/skills' })
        }
        for (const hook of hooks) {
            entries.push({ key: `hook-${hook.id}`, label: hook.event_type, kind: 'Hook', at: hook.updated_at, href: '/tack/hooks' })
        }
        for (const memory of memories.slice(0, 60)) {
            entries.push({ key: `memory-${memory.id}`, label: memory.title, kind: zh ? '记忆' : 'Memory', at: memory.updated_at ?? memory.created_at, href: '/tack/memory' })
        }
        return entries
            .filter((entry) => entry.at)
            .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
            .slice(0, 8)
    }, [hooks, memories, skills, zh])

    return (
        <div className="space-y-5">
            <PageHeader
                title={zh ? 'Agent 控制台' : 'Agent console'}
                description={zh ? '技能、工作流、工具、记忆与 LLM 运行配置的定义层台账。' : 'The definition-layer ledger: skills, workflows, tools, memory and LLM runtime config.'}
                action={
                    <Link href="/tack/llm" className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:border-gray-400">
                        <Settings className="h-3.5 w-3.5" /> LLM Config
                    </Link>
                }
            />

            {/* 查询失败页首信息条：成功/缓存分区照常展示，失败可整体重试 */}
            {failedQueries.length > 0 ? (
                <ErrorState
                    variant="inline"
                    title={zh ? '部分数据加载失败' : 'Some data failed to load'}
                    description={zh ? `以下分区暂时不可用：${failedNames}。其余数据不受影响。` : `These sections are temporarily unavailable: ${failedNames}. Other data is unaffected.`}
                    error={failedQueries[0]?.query.error}
                    onRetry={retryFailed}
                    retryLabel={zh ? '重试' : 'Retry'}
                />
            ) : null}

            {/* 运行时状态条 */}
            <section className="grid gap-3 md:grid-cols-3" data-testid="tack-runtime">
                <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500"><Zap className="h-3.5 w-3.5 text-gray-400" /> {zh ? '生成模型' : 'Generation'}</p>
                    <p className="mt-1 truncate font-mono text-sm text-gray-950">{config?.generation ? `${config.generation.provider} / ${config.generation.model}` : '—'}</p>
                    <p className="mt-0.5 text-[11px] text-gray-400">
                        <span className={config?.generation?.configured ? 'rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700' : 'rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500'}>{config?.generation?.configured ? (zh ? '已配置' : 'active') : (zh ? '未配置' : 'not configured')}</span>
                        <span className="ml-2">{zh ? '配置来源' : 'source'}: {config?.config_source ?? '—'}</span>
                    </p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500"><DatabaseZap className="h-3.5 w-3.5 text-gray-400" /> Embedding</p>
                    <p className="mt-1 truncate font-mono text-sm text-gray-950">{config?.embedding ? `${config.embedding.provider} / ${config.embedding.model}` : '—'}</p>
                    <p className="mt-0.5 text-[11px] text-gray-400">{config?.embedding?.dimensions ? `${config.embedding.dimensions} dims` : ''}</p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-white px-4 py-3" data-testid="tack-token-usage">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500"><Coins className="h-3.5 w-3.5 text-gray-400" /> {zh ? 'Token 用量（累计）' : 'Token usage (total)'}</p>
                    {tokenByProvider.length > 0 ? (
                        <div className="mt-1.5">
                            <BarRow data={tokenByProvider} maxItems={3} unit="tokens" />
                        </div>
                    ) : (
                        <p className="mt-1 text-sm font-semibold text-gray-950">{formatNumber(totalTokens)}</p>
                    )}
                </div>
            </section>

            {/* 资产 KPI 行（注册表渲染） */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" data-testid="tack-kpis">
                {metrics.map((metric) => (
                    <StatTile key={metric.label} {...metric} />
                ))}
            </div>

            {/* 资产分布 + 记忆画像 */}
            <div className="grid gap-4 xl:grid-cols-3">
                <section className="rounded-xl border border-gray-200 bg-white p-4" data-testid="tack-skill-dist">
                    <header className="mb-3 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-gray-950">{zh ? '技能分布' : 'Skills by category'}</h2>
                        <Link href="/tack/skills" className="flex items-center gap-0.5 text-[11px] text-gray-400 hover:text-gray-700">{zh ? '管理' : 'Manage'} <ArrowUpRight className="h-3 w-3" /></Link>
                    </header>
                    <BarRow data={skillCategoryBars} maxItems={6} />
                </section>
                <section className="rounded-xl border border-gray-200 bg-white p-4">
                    <header className="mb-3 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-gray-950">{zh ? '工具分布' : 'Tools by category'}</h2>
                        <Link href="/tack/tools" className="flex items-center gap-0.5 text-[11px] text-gray-400 hover:text-gray-700">{zh ? '目录' : 'Directory'} <ArrowUpRight className="h-3 w-3" /></Link>
                    </header>
                    <BarRow data={toolCategoryBars} maxItems={6} />
                </section>
                <section className="rounded-xl border border-gray-200 bg-white p-4" data-testid="tack-memory-profile">
                    <header className="mb-3 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-gray-950">{zh ? '记忆画像' : 'Memory profile'}</h2>
                        <Link href="/tack/memory" className="flex items-center gap-0.5 text-[11px] text-gray-400 hover:text-gray-700">{zh ? '全部' : 'All'} <ArrowUpRight className="h-3 w-3" /></Link>
                    </header>
                    <Donut data={memoryKindDonut} size={96} centerLabel={zh ? '条' : 'entries'} />
                    {topMemories.length > 0 ? (
                        <div className="mt-3 border-t border-gray-100 pt-2">
                            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400">{zh ? '最常用' : 'Most used'}</p>
                            {topMemories.map((memory) => (
                                <p key={memory.id} className="flex items-center gap-2 truncate py-0.5 text-[11px] text-gray-600">
                                    <span className="truncate">{memory.title}</span>
                                    <span className="ml-auto shrink-0 font-mono text-[10px] text-gray-400">×{memory.use_count ?? 0}</span>
                                </p>
                            ))}
                        </div>
                    ) : null}
                </section>
            </div>

            {/* 最近变更流 */}
            <section className="rounded-xl border border-gray-200 bg-white p-4" data-testid="tack-recent">
                <header className="mb-2 flex items-center gap-2">
                    <Clock3 className="h-4 w-4 text-gray-400" />
                    <h2 className="text-sm font-semibold text-gray-950">{zh ? '最近变更' : 'Recent changes'}</h2>
                </header>
                {isAnyLoading ? (
                    <div className="space-y-1.5 py-1" data-testid="tack-recent-skeleton" aria-busy="true">
                        {Array.from({ length: 4 }, (_, index) => (
                            <div key={index} className="h-5 animate-pulse rounded bg-gray-100" aria-hidden="true" />
                        ))}
                    </div>
                ) : recentChanges.length === 0 ? (
                    <p className="py-4 text-center text-xs text-gray-400">—</p>
                ) : (
                    <div className="divide-y divide-gray-50">
                        {recentChanges.map((entry) => (
                            <Link key={entry.key} href={entry.href} className="flex items-center gap-2 py-1.5 text-xs hover:bg-gray-50">
                                <span className="w-14 shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-center text-[10px] text-gray-500">{entry.kind}</span>
                                <span className="min-w-0 flex-1 truncate text-gray-800">{entry.label}</span>
                                <span className="shrink-0 text-[10px] text-gray-400">{formatDate(entry.at, locale)}</span>
                            </Link>
                        ))}
                    </div>
                )}
            </section>
        </div>
    )
}
