'use client'

import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Cpu, Info, Layers, Link2, Route, Settings, ToggleLeft } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const COMPONENT_LABELS: Record<string, string> = {
    loop: 'Agent Loop',
    planner: 'Planner',
    synthesizer: 'Synthesizer',
    evaluator: 'Evaluator',
    relay: 'Session Relay',
}

export default function LLMConfigPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const queryClient = useQueryClient()

    const { data, isLoading } = useQuery({
        queryKey: ['tack-config'],
        queryFn: () => api.agent.getConfig(),
    })

    const flagMutation = useMutation({
        mutationFn: ({ key, value }: { key: string; value: unknown }) =>
            api.agent.updateFlag(key, value),
        onSuccess: (_, { key }) => {
            queryClient.invalidateQueries({ queryKey: ['tack-config'] })
            toast.success(zh ? `Flag ${key} 已更新` : `Flag ${key} updated`)
        },
        onError: () => toast.error(zh ? '更新失败' : 'Update failed'),
    })

    const bindingMutation = useMutation({
        mutationFn: (bindings: Record<string, string>) =>
            api.agent.updateProviderBindings(bindings),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['tack-config'] })
            toast.success(zh ? 'Provider 绑定已更新' : 'Provider bindings updated')
        },
        onError: () => toast.error(zh ? '绑定更新失败' : 'Binding update failed'),
    })

    const { data: toolRoutesData } = useQuery({
        queryKey: ['tool-routes'],
        queryFn: () => api.agent.getToolRoutes(),
    })

    const toolRouteMutation = useMutation({
        mutationFn: (routes: Record<string, string>) =>
            api.agent.updateToolRoutes(routes),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['tool-routes'] })
            toast.success(zh ? 'Tool route 已更新' : 'Tool route updated')
        },
        onError: () => toast.error(zh ? 'Tool route 更新失败' : 'Tool route update failed'),
    })

    const toggleFlag = (key: string, current: unknown) => {
        if (typeof current === 'boolean') {
            flagMutation.mutate({ key, value: !current })
        }
    }

    if (isLoading) {
        return (
            <div className="space-y-5">
                <PageHeader title={t('tack.llm.title')} description={zh ? '正在读取 provider、路由和执行配置。' : 'Loading provider, routing, and execution configuration.'} />
                <div className="grid gap-3 lg:grid-cols-2">
                    {Array.from({ length: 4 }).map((_, index) => (
                        <CardSkeleton key={index} className="h-[220px]" />
                    ))}
                </div>
            </div>
        )
    }

    if (!data) return null

    const gen = data.generation
    const agent = data.agent
    const flags = data.feature_flags ?? {}
    const providers = data.providers ?? []
    const bindings = data.bindings ?? {}
    const defaultProvider = data.default_provider ?? ''
    const tokenStats = data.token_stats

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.llm.title')}
                count={providers.length > 0 ? `${providers.length} ${zh ? '个提供商' : providers.length === 1 ? 'provider' : 'providers'}` : undefined}
                description={zh ? '检查 provider、模型、组件绑定、工具路由和执行开关。' : 'Inspect providers, models, component bindings, tool routes, and execution flags.'}
            />

            {providers.length > 0 && (
                <ConfigSection
                    icon={<Layers className="h-4 w-4" />}
                    title={zh ? 'LLM 提供商' : 'LLM Providers'}
                    count={`${providers.length} ${zh ? '已注册' : 'registered'}`}
                >
                    <div className="divide-y divide-black/[0.06]">
                        {providers.map((provider) => {
                            const stat = tokenStats?.by_provider?.[provider.name]
                            const totalTokens = stat ? stat.total_input + stat.total_output : null
                            return (
                                <div key={provider.name} className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between">
                                    <div className="min-w-0">
                                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                                            <span className={cn('h-2 w-2 rounded-full', provider.available ? 'bg-emerald-500' : 'bg-rose-400')} />
                                            <span className="truncate text-sm font-semibold text-neutral-950">{provider.name}</span>
                                            <span className="truncate font-mono text-[12px] text-neutral-500">{provider.model}</span>
                                            {provider.name === defaultProvider && <Tag label="default" variant="neutral" />}
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {provider.context_window_size ? (
                                            <Tag label={`${(provider.context_window_size / 1000).toFixed(0)}K ctx`} variant="neutral" />
                                        ) : null}
                                        {totalTokens !== null && (
                                            <Tag label={`${(totalTokens / 1000).toFixed(1)}K tok`} variant="neutral" />
                                        )}
                                        {provider.supports_tool_use && <Tag label="tool_use" variant="engine" />}
                                        {provider.supports_streaming && <Tag label="streaming" variant="engine" />}
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </ConfigSection>
            )}

            {providers.length > 0 && Object.keys(bindings).length > 0 && (
                <ConfigSection icon={<Link2 className="h-4 w-4" />} title={zh ? '组件绑定' : 'Component Bindings'}>
                    <div className="divide-y divide-black/[0.06]">
                        {Object.entries(bindings).map(([component, detail]) => (
                            <ComponentBindingRow
                                key={component}
                                component={component}
                                label={COMPONENT_LABELS[component] ?? component}
                                currentProvider={detail.provider}
                                currentModel={detail.model}
                                providers={providers}
                                onUpdate={(providerName) => {
                                    bindingMutation.mutate({ [component]: providerName })
                                }}
                                isPending={bindingMutation.isPending}
                            />
                        ))}
                    </div>
                </ConfigSection>
            )}

            {providers.length > 0 && toolRoutesData && toolRoutesData.routable_tools.length > 0 && (
                <ConfigSection
                    icon={<Route className="h-4 w-4" />}
                    title={zh ? '工具路由' : 'Tool Routes'}
                    count={`${toolRoutesData.routable_tools.length} ${zh ? '可路由' : 'routable'}`}
                >
                    <div className="divide-y divide-black/[0.06]">
                        {toolRoutesData.routable_tools.map((toolName) => {
                            const route = toolRoutesData.routes[toolName]
                            return (
                                <ComponentBindingRow
                                    key={toolName}
                                    component={toolName}
                                    label={toolName}
                                    currentProvider={route?.provider ?? defaultProvider}
                                    currentModel={route?.model ?? providers[0]?.model ?? ''}
                                    providers={providers}
                                    onUpdate={(providerName) => {
                                        toolRouteMutation.mutate({ [toolName]: providerName })
                                    }}
                                    isPending={toolRouteMutation.isPending}
                                />
                            )
                        })}
                    </div>
                </ConfigSection>
            )}

            <div className="grid gap-4 xl:grid-cols-2">
                <ConfigSection icon={<Settings className="h-4 w-4" />} title={t('tack.llm.provider')}>
                    <div className="grid gap-2 sm:grid-cols-2">
                        <ConfigRow label="Provider" value={gen.provider} />
                        <ConfigRow label="Model" value={gen.model} />
                        <ConfigRow label="Base URL" value={gen.base_url} mono />
                        <ConfigRow label="API Key" value={gen.api_key_masked || '(not set)'} mono />
                        <ConfigRow label="Max Tokens" value={String(gen.max_tokens)} />
                        <ConfigRow label="Temperature" value={String(gen.temperature)} />
                        <ConfigRow label="Timeout" value={gen.timeout} />
                    </div>
                </ConfigSection>

                <ConfigSection icon={<Cpu className="h-4 w-4" />} title={t('tack.llm.agentConfig')}>
                    <div className="grid gap-2 sm:grid-cols-2">
                        <ConfigRow label="Max Steps" value={String(agent.max_steps)} />
                        <ConfigRow label="Step Timeout" value={agent.step_timeout} />
                        <ConfigRow label="Max Timeout" value={agent.max_timeout} />
                        <ConfigRow label="Token Budget" value={agent.token_budget === 0 ? (zh ? '无限制' : 'Unlimited') : String(agent.token_budget)} />
                        <ConfigRow label="Max Parallel" value={String(agent.max_parallel)} />
                        <ConfigRow label="Context Window" value={`${(agent.context_window_size / 1000).toFixed(0)}K tokens`} />
                        <ConfigRow label="Reserved Output" value={`${(agent.reserved_output_tokens / 1000).toFixed(0)}K tokens`} />
                        <ConfigRow label="Memory" value={agent.memory_enabled ? (zh ? '启用' : 'Enabled') : zh ? '停用' : 'Disabled'} badge={agent.memory_enabled} />
                        <ConfigRow label="Evaluation" value={agent.enable_evaluation ? (zh ? '启用' : 'Enabled') : zh ? '停用' : 'Disabled'} badge={agent.enable_evaluation} />
                    </div>
                </ConfigSection>
            </div>

            <ConfigSection icon={<ToggleLeft className="h-4 w-4" />} title={t('tack.llm.flags')}>
                {Object.keys(flags).length === 0 ? (
                    <EmptyState
                        icon={<ToggleLeft className="h-10 w-10" />}
                        title={zh ? '暂无功能开关' : 'No feature flags'}
                        className="border-0 bg-neutral-50"
                    />
                ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                        {Object.entries(flags).map(([key, value]) => (
                            <div key={key} className="flex items-center justify-between gap-3 rounded-lg border border-black/[0.07] bg-white px-3 py-2">
                                <span className="min-w-0 truncate font-mono text-[12px] text-neutral-600">{key}</span>
                                {typeof value === 'boolean' ? (
                                    <button
                                        type="button"
                                        onClick={() => toggleFlag(key, value)}
                                        disabled={flagMutation.isPending}
                                        className={cn(
                                            'inline-flex shrink-0 items-center gap-1.5 text-[12px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                                            value ? 'text-neutral-950' : 'text-neutral-500 hover:text-neutral-950',
                                        )}
                                    >
                                        <span className={cn('relative inline-flex h-5 w-9 items-center rounded-full transition-colors', value ? 'bg-primary' : 'bg-neutral-200')}>
                                            <span className={cn('inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform', value ? 'translate-x-4' : 'translate-x-1')} />
                                        </span>
                                        {value ? 'ON' : 'OFF'}
                                    </button>
                                ) : (
                                    <Tag label={String(value)} variant="neutral" />
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </ConfigSection>

            <div className="flex items-start gap-2 rounded-xl border border-black/[0.06] bg-neutral-50 px-3 py-3 text-[12px] leading-5 text-neutral-500">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                <span>{t('tack.llm.envNote')}</span>
            </div>
        </div>
    )
}

function ConfigSection({
    icon,
    title,
    count,
    children,
}: {
    icon: ReactNode
    title: ReactNode
    count?: ReactNode
    children: ReactNode
}) {
    return (
        <section className="overflow-hidden rounded-xl border border-black/[0.07] bg-white shadow-sm">
            <header className="flex items-center gap-2 border-b border-black/[0.06] px-4 py-3">
                <span className="text-neutral-500">{icon}</span>
                <h2 className="text-sm font-semibold text-neutral-950">{title}</h2>
                {count && <span className="ml-auto text-[12px] text-neutral-500">{count}</span>}
            </header>
            <div className="p-4">{children}</div>
        </section>
    )
}

function ComponentBindingRow({
    component,
    label,
    currentProvider,
    currentModel,
    providers,
    onUpdate,
    isPending,
}: {
    component: string
    label: string
    currentProvider: string
    currentModel: string
    providers: Array<{ name: string; model: string; available: boolean }>
    onUpdate: (providerName: string) => void
    isPending: boolean
}) {
    const [editing, setEditing] = useState(false)

    return (
        <div className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
                <span className="block truncate text-sm font-medium text-neutral-950">{label}</span>
                <span className="block truncate font-mono text-[11px] text-neutral-400">{component}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
                {editing ? (
                    <select
                        className="h-8 rounded-full border border-black/[0.08] bg-white px-3 text-[12px] text-neutral-700 outline-none focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                        defaultValue={currentProvider}
                        onChange={(event) => {
                            onUpdate(event.target.value)
                            setEditing(false)
                        }}
                        onBlur={() => setEditing(false)}
                        disabled={isPending}
                        autoFocus
                    >
                        {providers.filter((provider) => provider.available).map((provider) => (
                            <option key={provider.name} value={provider.name}>
                                {provider.name} ({provider.model})
                            </option>
                        ))}
                    </select>
                ) : (
                    <button
                        type="button"
                        onClick={() => setEditing(true)}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-black/[0.06] bg-neutral-50 px-3 py-1.5 text-[12px] text-neutral-600 transition-colors hover:border-black/15 hover:bg-white hover:text-neutral-950"
                    >
                        <span className="truncate font-mono">{currentProvider}</span>
                        <span className="hidden truncate text-neutral-400 sm:inline">({currentModel})</span>
                    </button>
                )}
            </div>
        </div>
    )
}

function ConfigRow({ label, value, mono, badge }: { label: string; value: string; mono?: boolean; badge?: boolean }) {
    return (
        <div className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-black/[0.07] bg-white px-3 py-2">
            <span className="text-[12px] text-neutral-500">{label}</span>
            {badge !== undefined ? (
                <span className={cn('inline-flex items-center gap-1 text-[12px] font-semibold', badge ? 'text-emerald-700' : 'text-rose-600')}>
                    <span className={cn('h-2 w-2 rounded-full', badge ? 'bg-emerald-500' : 'bg-rose-400')} />
                    {value}
                </span>
            ) : (
                <span className={cn('min-w-0 truncate text-right text-[12px] text-neutral-950', mono && 'font-mono')}>{value}</span>
            )}
        </div>
    )
}
