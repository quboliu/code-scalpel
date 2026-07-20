'use client'

import { useEffect, useMemo, useState, type FormEventHandler, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, BrainCircuit, DatabaseZap, KeyRound, PlugZap, Route, Save, Settings, ToggleLeft } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError, type RuntimeEmbeddingConfig, type RuntimeGenerationConfig } from '@/lib/api'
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

const GENERATION_PROVIDERS = [
    { value: 'deepseek', label: 'DeepSeek' },
    { value: 'openai', label: 'OpenAI' },
    { value: 'qwen', label: 'Qwen' },
    { value: 'minimax', label: 'MiniMax' },
    { value: 'glm', label: 'GLM' },
    { value: 'custom', label: 'Custom' },
]

const EMBEDDING_PROVIDERS = [
    { value: 'siliconflow', label: 'SiliconFlow' },
    { value: 'openai', label: 'OpenAI-compatible' },
    { value: 'custom', label: 'Custom' },
]

const DEFAULT_GENERATION: RuntimeGenerationConfig = {
    provider: 'deepseek',
    model: 'deepseek-chat',
    base_url: 'https://api.deepseek.com',
    api_key_masked: '',
    configured: false,
    max_tokens: 4000,
    temperature: 0.2,
    timeout: '90s',
    context_window_size: 128000,
}

const DEFAULT_EMBEDDING: RuntimeEmbeddingConfig = {
    provider: 'siliconflow',
    model: 'BAAI/bge-m3',
    base_url: 'https://api.siliconflow.com/v1',
    api_key_masked: '',
    configured: false,
    dimensions: 1024,
    send_dimensions: false,
}

type RuntimeConfigSection = 'generation' | 'embedding' | 'bindings' | 'toolRoutes' | 'flags'

export default function LLMConfigPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const queryClient = useQueryClient()

    const { data, isLoading } = useQuery({
        queryKey: ['tack-config'],
        queryFn: () => api.agent.getConfig(),
    })

    const { data: toolRoutesData } = useQuery({
        queryKey: ['tool-routes'],
        queryFn: () => api.agent.getToolRoutes(),
    })

    const generation = data?.generation ?? DEFAULT_GENERATION
    const embedding = data?.embedding ?? DEFAULT_EMBEDDING
    const providers = data?.providers ?? []
    const bindings = data?.bindings ?? {}
    const defaultProvider = data?.default_provider ?? ''
    const flags = data?.feature_flags ?? {}
    const tokenStats = data?.token_stats

    const [genDraft, setGenDraft] = useState({ ...DEFAULT_GENERATION, api_key: '' })
    const [embDraft, setEmbDraft] = useState({ ...DEFAULT_EMBEDDING, api_key: '' })

    useEffect(() => {
        setGenDraft({ ...generation, api_key: '' })
    }, [generation])

    useEffect(() => {
        setEmbDraft({ ...embedding, api_key: '' })
    }, [embedding])

    const invalidateConfig = () => {
        queryClient.invalidateQueries({ queryKey: ['tack-config'] })
        queryClient.invalidateQueries({ queryKey: ['tool-routes'] })
    }

    // 403 锁定状态：仅本页会话内累积，按可见写分区独立维护。
    const [lockedSections, setLockedSections] = useState<Record<RuntimeConfigSection, boolean>>({
        generation: false,
        embedding: false,
        bindings: false,
        toolRoutes: false,
        flags: false,
    })

    // 统一 403 契约：只以 ApiError.status === 403 判定真实禁止；锁定对应分区并提示，非 403 走原错误语义。
    const handleRuntimeConfigError = (section: RuntimeConfigSection, error: Error, fallback: () => void) => {
        if (error instanceof ApiError && error.status === 403) {
            setLockedSections((locked) => (locked[section] ? locked : { ...locked, [section]: true }))
            toast.error(t('tack.llm.adminOnlyRuntimeConfig'))
            return
        }
        fallback()
    }

    const generationMutation = useMutation({
        mutationFn: () => api.agent.updateGenerationConfig({
            provider: genDraft.provider,
            model: genDraft.model,
            base_url: genDraft.base_url,
            max_tokens: Number(genDraft.max_tokens),
            temperature: Number(genDraft.temperature),
            timeout: genDraft.timeout,
            context_window_size: Number(genDraft.context_window_size),
            ...(genDraft.api_key.trim() ? { api_key: genDraft.api_key.trim() } : {}),
        }),
        onSuccess: () => {
            invalidateConfig()
            toast.success(zh ? '生成模型配置已保存' : 'Generation configuration saved')
            setGenDraft((draft) => ({ ...draft, api_key: '' }))
        },
        onError: (error: Error) => handleRuntimeConfigError('generation', error, () => toast.error(error.message || (zh ? '保存失败' : 'Save failed'))),
    })

    const embeddingMutation = useMutation({
        mutationFn: () => api.agent.updateEmbeddingConfig({
            provider: embDraft.provider,
            model: embDraft.model,
            base_url: embDraft.base_url,
            dimensions: Number(embDraft.dimensions),
            send_dimensions: Boolean(embDraft.send_dimensions),
            ...(embDraft.api_key.trim() ? { api_key: embDraft.api_key.trim() } : {}),
        }),
        onSuccess: () => {
            invalidateConfig()
            toast.success(zh ? 'Embedding 配置已保存' : 'Embedding configuration saved')
            setEmbDraft((draft) => ({ ...draft, api_key: '' }))
        },
        onError: (error: Error) => handleRuntimeConfigError('embedding', error, () => toast.error(error.message || (zh ? '保存失败' : 'Save failed'))),
    })

    const flagMutation = useMutation({
        mutationFn: ({ key, value }: { key: string; value: unknown }) => api.agent.updateFlag(key, value),
        onSuccess: (_, { key }) => {
            invalidateConfig()
            toast.success(zh ? `Flag ${key} 已更新` : `Flag ${key} updated`)
        },
        onError: (error: Error) => handleRuntimeConfigError('flags', error, () => toast.error(zh ? '更新失败' : 'Update failed')),
    })

    const bindingMutation = useMutation({
        mutationFn: (nextBindings: Record<string, string>) => api.agent.updateProviderBindings(nextBindings),
        onSuccess: () => {
            invalidateConfig()
            toast.success(zh ? 'Provider 绑定已更新' : 'Provider bindings updated')
        },
        onError: (error: Error) => handleRuntimeConfigError('bindings', error, () => toast.error(zh ? '绑定更新失败' : 'Binding update failed')),
    })

    const toolRouteMutation = useMutation({
        mutationFn: (routes: Record<string, string>) => api.agent.updateToolRoutes(routes),
        onSuccess: () => {
            invalidateConfig()
            toast.success(zh ? 'Tool route 已更新' : 'Tool route updated')
        },
        onError: (error: Error) => handleRuntimeConfigError('toolRoutes', error, () => toast.error(zh ? 'Tool route 更新失败' : 'Tool route update failed')),
    })

    const totalTokens = useMemo(() => {
        if (!tokenStats) return 0
        return tokenStats.total_input + tokenStats.total_output
    }, [tokenStats])

    if (isLoading) {
        return (
            <div className="space-y-5">
                <PageHeader title={t('tack.llm.title')} description={zh ? '读取运行时配置。' : 'Loading runtime configuration.'} />
                <div className="grid gap-3 xl:grid-cols-2">
                    {Array.from({ length: 4 }).map((_, index) => (
                        <CardSkeleton key={index} className="h-[220px]" />
                    ))}
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.llm.title')}
                count={data?.config_source ?? 'runtime'}
                description={zh ? '模型、Embedding、路由和执行开关。' : 'Models, embeddings, routing, and execution switches.'}
            />

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <StatusTile icon={<BrainCircuit className="h-4 w-4" />} label={zh ? '生成模型' : 'Generation'} value={`${generation.provider} / ${generation.model}`} active={generation.configured} />
                <StatusTile icon={<DatabaseZap className="h-4 w-4" />} label="Embedding" value={`${embedding.provider} / ${embedding.model}`} active={embedding.configured} />
                <StatusTile icon={<PlugZap className="h-4 w-4" />} label={zh ? '默认路由' : 'Default Route'} value={defaultProvider || generation.provider || 'unbound'} active={Boolean(defaultProvider || generation.configured)} />
                <StatusTile icon={<Activity className="h-4 w-4" />} label={zh ? 'Token' : 'Tokens'} value={totalTokens ? `${(totalTokens / 1000).toFixed(1)}K` : '0'} active={totalTokens > 0} />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
                <ConfigPanel
                    icon={<BrainCircuit className="h-4 w-4" />}
                    title={zh ? '生成模型' : 'Generation Model'}
                    badge={generation.configured ? (zh ? '已配置' : 'configured') : (zh ? '未配置' : 'missing key')}
                    onSubmit={(event) => {
                        event.preventDefault()
                        generationMutation.mutate()
                    }}
                    pending={generationMutation.isPending}
                    locked={lockedSections.generation}
                    notice={lockedSections.generation ? t('tack.llm.adminOnlyRuntimeConfig') : undefined}
                >
                    <SelectField label="Provider" value={genDraft.provider} options={GENERATION_PROVIDERS} onChange={(value) => setGenDraft((draft) => ({ ...draft, provider: value }))} />
                    <TextField label="Model" value={genDraft.model} onChange={(value) => setGenDraft((draft) => ({ ...draft, model: value }))} />
                    <TextField label="Base URL" value={genDraft.base_url} mono onChange={(value) => setGenDraft((draft) => ({ ...draft, base_url: value }))} />
                    <SecretField label="API Key" masked={generation.api_key_masked} value={genDraft.api_key} onChange={(value) => setGenDraft((draft) => ({ ...draft, api_key: value }))} />
                    <NumberField label="Max Tokens" value={genDraft.max_tokens} onChange={(value) => setGenDraft((draft) => ({ ...draft, max_tokens: value }))} />
                    <NumberField label="Temperature" step="0.1" value={genDraft.temperature} onChange={(value) => setGenDraft((draft) => ({ ...draft, temperature: value }))} />
                    <TextField label="Timeout" value={genDraft.timeout} hint={humanizeGoDuration(genDraft.timeout, zh) !== genDraft.timeout ? humanizeGoDuration(genDraft.timeout, zh) : undefined} onChange={(value) => setGenDraft((draft) => ({ ...draft, timeout: value }))} />
                    <NumberField label="Context Window" value={genDraft.context_window_size} onChange={(value) => setGenDraft((draft) => ({ ...draft, context_window_size: value }))} />
                </ConfigPanel>

                <ConfigPanel
                    icon={<DatabaseZap className="h-4 w-4" />}
                    title={zh ? 'Embedding / RAG' : 'Embedding / RAG'}
                    badge={embedding.configured ? (zh ? '已配置' : 'configured') : (zh ? '未配置' : 'missing key')}
                    onSubmit={(event) => {
                        event.preventDefault()
                        embeddingMutation.mutate()
                    }}
                    pending={embeddingMutation.isPending}
                    locked={lockedSections.embedding}
                    notice={lockedSections.embedding ? t('tack.llm.adminOnlyRuntimeConfig') : undefined}
                >
                    <SelectField label="Provider" value={embDraft.provider} options={EMBEDDING_PROVIDERS} onChange={(value) => setEmbDraft((draft) => ({ ...draft, provider: value }))} />
                    <TextField label="Model" value={embDraft.model} onChange={(value) => setEmbDraft((draft) => ({ ...draft, model: value }))} />
                    <TextField label="Base URL" value={embDraft.base_url} mono onChange={(value) => setEmbDraft((draft) => ({ ...draft, base_url: value }))} />
                    <SecretField label="API Key" masked={embedding.api_key_masked} value={embDraft.api_key} onChange={(value) => setEmbDraft((draft) => ({ ...draft, api_key: value }))} />
                    <NumberField label="Dimensions" value={embDraft.dimensions} onChange={(value) => setEmbDraft((draft) => ({ ...draft, dimensions: value }))} />
                    <ToggleField label="Send dimensions" checked={embDraft.send_dimensions} onChange={(value) => setEmbDraft((draft) => ({ ...draft, send_dimensions: value }))} />
                </ConfigPanel>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
                <ConfigSection icon={<Route className="h-4 w-4" />} title={zh ? 'Agent 路由' : 'Agent Routing'} count={providers.length ? `${providers.length} providers` : undefined} notice={lockedSections.bindings ? t('tack.llm.adminOnlyRuntimeConfig') : undefined}>
                    {providers.length === 0 ? (
                        <EmptyState icon={<Route className="h-10 w-10" />} title={zh ? '暂无可路由 provider' : 'No routable providers'} className="border-0 bg-gray-50 dark:bg-gray-900" />
                    ) : (
                        <div className="divide-y divide-gray-100 dark:divide-gray-800">
                            {Object.entries(bindings).map(([component, detail]) => (
                                <RouteRow
                                    key={component}
                                    name={component}
                                    label={COMPONENT_LABELS[component] ?? component}
                                    currentProvider={detail.provider}
                                    currentModel={detail.model}
                                    providers={providers}
                                    pending={bindingMutation.isPending || lockedSections.bindings}
                                    onUpdate={(providerName) => bindingMutation.mutate({ [component]: providerName })}
                                />
                            ))}
                        </div>
                    )}
                </ConfigSection>

                <ConfigSection icon={<Settings className="h-4 w-4" />} title={zh ? '执行参数' : 'Execution'} count={data?.config_updated_at ? new Date(data.config_updated_at).toLocaleString() : undefined}>
                    <div className="grid gap-2 sm:grid-cols-2">
                        <ReadOnlyRow label="Max Steps" value={String(data?.agent.max_steps ?? 0)} />
                        <ReadOnlyRow label="Step Timeout" value={humanizeGoDuration(data?.agent.step_timeout, zh)} />
                        <ReadOnlyRow label="Max Timeout" value={humanizeGoDuration(data?.agent.max_timeout, zh)} />
                        <ReadOnlyRow label="Max Parallel" value={String(data?.agent.max_parallel ?? 0)} />
                        <ReadOnlyRow label="Memory" value={data?.agent.memory_enabled ? (zh ? '启用' : 'Enabled') : zh ? '停用' : 'Disabled'} active={data?.agent.memory_enabled} />
                        <ReadOnlyRow label="Evaluation" value={data?.agent.enable_evaluation ? (zh ? '启用' : 'Enabled') : zh ? '停用' : 'Disabled'} active={data?.agent.enable_evaluation} />
                    </div>
                </ConfigSection>
            </div>

            {toolRoutesData && toolRoutesData.routable_tools.length > 0 && (
                <ConfigSection icon={<Route className="h-4 w-4" />} title={zh ? '工具级路由' : 'Tool Routing'} count={`${toolRoutesData.routable_tools.length}`} notice={lockedSections.toolRoutes ? t('tack.llm.adminOnlyRuntimeConfig') : undefined}>
                    <div className="divide-y divide-gray-100 dark:divide-gray-800">
                        {toolRoutesData.routable_tools.map((toolName) => {
                            const route = toolRoutesData.routes[toolName]
                            return (
                                <RouteRow
                                    key={toolName}
                                    name={toolName}
                                    label={toolName}
                                    currentProvider={route?.provider ?? defaultProvider}
                                    currentModel={route?.model ?? generation.model}
                                    providers={providers}
                                    pending={toolRouteMutation.isPending || lockedSections.toolRoutes}
                                    onUpdate={(providerName) => toolRouteMutation.mutate({ [toolName]: providerName })}
                                />
                            )
                        })}
                    </div>
                </ConfigSection>
            )}

            <ConfigSection icon={<ToggleLeft className="h-4 w-4" />} title={t('tack.llm.flags')} notice={lockedSections.flags ? t('tack.llm.adminOnlyRuntimeConfig') : undefined}>
                {Object.keys(flags).length === 0 ? (
                    <EmptyState icon={<ToggleLeft className="h-10 w-10" />} title={zh ? '暂无功能开关' : 'No feature flags'} className="border-0 bg-gray-50 dark:bg-gray-900" />
                ) : (
                    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {Object.entries(flags).map(([key, value]) => (
                            <div key={key} className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-gray-100 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-950">
                                <span className="min-w-0 truncate font-mono text-[12px] text-gray-600 dark:text-gray-300">{key}</span>
                                {typeof value === 'boolean' ? (
                                    <button
                                        type="button"
                                        onClick={() => flagMutation.mutate({ key, value: !value })}
                                        disabled={flagMutation.isPending || lockedSections.flags}
                                        className={cn('relative h-5 w-9 flex-none rounded-full transition-colors disabled:opacity-50', value ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-700')}
                                        aria-pressed={value}
                                    >
                                        <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all', value ? 'left-[18px]' : 'left-0.5')} />
                                    </button>
                                ) : (
                                    <Tag label={String(value)} variant="neutral" />
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </ConfigSection>
        </div>
    )
}

function StatusTile({ icon, label, value, active }: { icon: ReactNode; label: string; value: string; active: boolean }) {
    return (
        <div className="min-w-0 rounded-xl border border-gray-100 bg-gradient-to-b from-gray-50 to-white p-4 dark:border-gray-800 dark:from-gray-900 dark:to-gray-950">
            <div className="flex items-center gap-2 text-[12px] text-gray-500 dark:text-gray-400">
                <span className={cn('inline-flex h-7 w-7 items-center justify-center rounded-md', active ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-gray-100 text-gray-400 dark:bg-gray-800')}>{icon}</span>
                <span>{label}</span>
            </div>
            <div className="mt-2 truncate font-mono text-sm font-semibold text-gray-950 dark:text-gray-100">{value}</div>
        </div>
    )
}

function ConfigPanel({ icon, title, badge, pending, locked, notice, onSubmit, children }: { icon: ReactNode; title: string; badge: string; pending: boolean; locked?: boolean; notice?: ReactNode; onSubmit: FormEventHandler<HTMLFormElement>; children: ReactNode }) {
    return (
        <form onSubmit={onSubmit} className="overflow-hidden rounded-xl border border-gray-100 bg-gradient-to-b from-gray-50 to-white dark:border-gray-800 dark:from-gray-900 dark:to-gray-950">
            <header className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
                <span className="text-gray-500">{icon}</span>
                <h2 className="text-sm font-semibold text-gray-950 dark:text-gray-100">{title}</h2>
                <Tag label={badge} variant="neutral" className="ml-auto" />
            </header>
            {notice && (
                <div className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-[12px] text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300">{notice}</div>
            )}
            <fieldset disabled={locked} className="m-0 grid min-w-0 gap-3 border-0 p-4 sm:grid-cols-2">{children}</fieldset>
            <footer className="flex justify-end border-t border-gray-100 px-4 py-3 dark:border-gray-800">
                <button type="submit" disabled={pending || locked} className="inline-flex h-8 items-center gap-2 rounded-md bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
                    <Save className="h-4 w-4" />
                    {pending ? 'Saving' : 'Save'}
                </button>
            </footer>
        </form>
    )
}

function ConfigSection({ icon, title, count, notice, children }: { icon: ReactNode; title: ReactNode; count?: ReactNode; notice?: ReactNode; children: ReactNode }) {
    return (
        <section className="overflow-hidden rounded-xl border border-gray-100 bg-gradient-to-b from-gray-50 to-white dark:border-gray-800 dark:from-gray-900 dark:to-gray-950">
            <header className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
                <span className="text-gray-500">{icon}</span>
                <h2 className="text-sm font-semibold text-gray-950 dark:text-gray-100">{title}</h2>
                {count && <span className="ml-auto truncate text-[12px] text-gray-400">{count}</span>}
            </header>
            {notice && (
                <div className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-[12px] text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300">{notice}</div>
            )}
            <div className="p-4">{children}</div>
        </section>
    )
}

function TextField({ label, value, mono, hint, onChange }: { label: string; value: string; mono?: boolean; hint?: string; onChange: (value: string) => void }) {
    return (
        <label className="grid gap-1.5">
            <span className="flex items-baseline justify-between gap-2 text-xs text-gray-400">
                {label}
                {hint && <span className="truncate text-[11px] text-gray-400/80">{hint}</span>}
            </span>
            <input value={value} onChange={(event) => onChange(event.target.value)} className={cn(inputClassName, mono && 'font-mono')} />
        </label>
    )
}

// 后端把 time.Duration 以 Go 字面量（如「5m0s」）直出；展示层转人话，提交值不动。
function humanizeGoDuration(raw: string | undefined | null, zh: boolean): string {
    if (!raw) return '-'
    const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/.exec(raw.trim())
    if (!match || (!match[1] && !match[2] && !match[3])) return raw
    const hours = Number(match[1] ?? 0)
    const minutes = Number(match[2] ?? 0)
    const seconds = Number(match[3] ?? 0)
    const parts: string[] = []
    if (hours) parts.push(zh ? `${hours} 小时` : `${hours}h`)
    if (minutes) parts.push(zh ? `${minutes} 分钟` : `${minutes} min`)
    if (seconds) parts.push(zh ? `${seconds} 秒` : `${seconds}s`)
    return parts.length ? parts.join(' ') : raw
}

function SecretField({ label, masked, value, onChange }: { label: string; masked: string; value: string; onChange: (value: string) => void }) {
    return (
        <label className="grid gap-1.5">
            <span className="flex items-center gap-1.5 text-xs text-gray-400">
                <KeyRound className="h-3.5 w-3.5" />
                {label}
                {masked && <span className="font-mono text-gray-400">{masked}</span>}
            </span>
            <input type="password" value={value} placeholder={masked ? 'leave blank to keep' : ''} onChange={(event) => onChange(event.target.value)} className={cn(inputClassName, 'font-mono')} />
        </label>
    )
}

function NumberField({ label, value, step, onChange }: { label: string; value: number; step?: string; onChange: (value: number) => void }) {
    return (
        <label className="grid gap-1.5">
            <span className="text-xs text-gray-400">{label}</span>
            <input type="number" step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className={inputClassName} />
        </label>
    )
}

function SelectField({ label, value, options, onChange }: { label: string; value: string; options: Array<{ value: string; label: string }>; onChange: (value: string) => void }) {
    return (
        <label className="grid gap-1.5">
            <span className="text-xs text-gray-400">{label}</span>
            <select value={value} onChange={(event) => onChange(event.target.value)} className={selectClassName}>
                {options.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                ))}
            </select>
        </label>
    )
}

function ToggleField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
    return (
        <label className="flex min-h-[48px] items-center justify-between gap-3 rounded-lg border border-gray-100 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-950">
            <span className="text-xs text-gray-500 dark:text-gray-400">{label}</span>
            <button
                type="button"
                onClick={() => onChange(!checked)}
                className={cn('relative h-5 w-9 flex-none rounded-full transition-colors', checked ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-700')}
                aria-pressed={checked}
            >
                <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
            </button>
        </label>
    )
}

function RouteRow({ name, label, currentProvider, currentModel, providers, pending, onUpdate }: { name: string; label: string; currentProvider: string; currentModel: string; providers: Array<{ name: string; model: string; available: boolean }>; pending: boolean; onUpdate: (provider: string) => void }) {
    const availableProviders = providers.filter((provider) => provider.available)
    return (
        <div className="grid gap-2 px-1 py-3 md:grid-cols-[minmax(0,1fr)_260px] md:items-center">
            <div className="min-w-0">
                <div className="truncate text-sm font-medium text-gray-950 dark:text-gray-100">{label}</div>
                <div className="truncate font-mono text-[11px] text-gray-400">{name}</div>
            </div>
            <select value={currentProvider} disabled={pending || availableProviders.length === 0} onChange={(event) => onUpdate(event.target.value)} className={selectClassName}>
                {availableProviders.map((provider) => (
                    <option key={provider.name} value={provider.name}>{provider.name} ({provider.model || currentModel})</option>
                ))}
            </select>
        </div>
    )
}

function ReadOnlyRow({ label, value, active }: { label: string; value: string; active?: boolean }) {
    return (
        <div className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-gray-100 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-950">
            <span className="text-xs text-gray-400">{label}</span>
            <span className={cn('truncate text-right text-[12px] font-semibold', active === undefined ? 'text-gray-950 dark:text-gray-100' : active ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600')}>{value}</span>
        </div>
    )
}

const inputClassName = 'h-8 w-full rounded-md border border-gray-200 bg-white px-2 text-sm text-gray-950 outline-none focus:border-blue-400 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-100'
const selectClassName = 'cs-select cs-select--block h-8 pl-2 text-gray-950 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400 dark:text-gray-100'
