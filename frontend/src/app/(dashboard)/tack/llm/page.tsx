'use client'

import { useEffect, useId, useMemo, useRef, useState, type FormEventHandler, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, BrainCircuit, DatabaseZap, KeyRound, PlugZap, Route, Save, Settings, ToggleLeft } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError, type RuntimeEmbeddingConfig, type RuntimeGenerationConfig } from '@/lib/api'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { ErrorState } from '@/components/hf/ErrorState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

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
    const { t } = useI18n()
    const queryClient = useQueryClient()

    // 可见文案全部走 messages；品牌名/技术常量（DeepSeek、SiliconFlow、OpenAI-compatible 等）保持字面量。
    const componentLabels: Record<string, string> = {
        loop: t('tack.llm.componentLoop'),
        planner: t('tack.llm.componentPlanner'),
        synthesizer: t('tack.llm.componentSynthesizer'),
        evaluator: t('tack.llm.componentEvaluator'),
        relay: t('tack.llm.componentRelay'),
    }
    const generationProviderOptions = [
        { value: 'deepseek', label: 'DeepSeek' },
        { value: 'openai', label: 'OpenAI' },
        { value: 'qwen', label: 'Qwen' },
        { value: 'minimax', label: 'MiniMax' },
        { value: 'glm', label: 'GLM' },
        { value: 'custom', label: t('tack.llm.providerCustom') },
    ]
    const embeddingProviderOptions = [
        { value: 'siliconflow', label: 'SiliconFlow' },
        { value: 'openai', label: 'OpenAI-compatible' },
        { value: 'custom', label: t('tack.llm.providerCustom') },
    ]

    const { data, isLoading, isError: isConfigError, error: configError, refetch: refetchConfig } = useQuery({
        queryKey: ['tack-config'],
        queryFn: () => api.agent.getConfig(),
    })

    const { data: toolRoutesData, isError: isToolRoutesError, error: toolRoutesError, refetch: refetchToolRoutes } = useQuery({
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
    // P30 #2：脏草稿标记。任何可见字段（含 API Key 密文框）编辑都会置脏；脏时服务器 refetch 不得覆盖本地草稿。
    const [genDirty, setGenDirty] = useState(false)
    const [embDirty, setEmbDirty] = useState(false)

    const updateGenDraft = (patch: Partial<typeof genDraft>) => {
        setGenDirty(true)
        setGenDraft((draft) => ({ ...draft, ...patch }))
    }
    const updateEmbDraft = (patch: Partial<typeof embDraft>) => {
        setEmbDirty(true)
        setEmbDraft((draft) => ({ ...draft, ...patch }))
    }

    // 快照水合只随服务器快照引用真实变化触发；dirty 翻 false 本身不得用旧快照回灌草稿，
    // 否则保存成功后、invalidate refetch 返回前会把可见字段回退到保存前的陈旧快照。
    const lastGenSnapshot = useRef<RuntimeGenerationConfig | null>(null)
    useEffect(() => {
        if (generation === lastGenSnapshot.current) return
        lastGenSnapshot.current = generation
        if (!genDirty) setGenDraft({ ...generation, api_key: '' })
    }, [generation, genDirty])

    const lastEmbSnapshot = useRef<RuntimeEmbeddingConfig | null>(null)
    useEffect(() => {
        if (embedding === lastEmbSnapshot.current) return
        lastEmbSnapshot.current = embedding
        if (!embDirty) setEmbDraft({ ...embedding, api_key: '' })
    }, [embedding, embDirty])

    // 显式重置：恢复最新服务器快照、清空 api_key 并清除脏标记。
    const resetGenerationDraft = () => {
        setGenDraft({ ...generation, api_key: '' })
        setGenDirty(false)
    }
    const resetEmbeddingDraft = () => {
        setEmbDraft({ ...embedding, api_key: '' })
        setEmbDirty(false)
    }

    // P30 #6：数值校验。错误随字段内联展示并阻断提交。
    const genErrors = {
        max_tokens: isPositiveInteger(genDraft.max_tokens) ? undefined : t('tack.llm.validationPositiveInteger'),
        temperature: genDraft.temperature >= 0 && genDraft.temperature <= 2 ? undefined : t('tack.llm.validationTemperatureRange'),
        context_window_size: isPositiveInteger(genDraft.context_window_size) ? undefined : t('tack.llm.validationPositiveInteger'),
    }
    const embErrors = {
        dimensions: isPositiveInteger(embDraft.dimensions) ? undefined : t('tack.llm.validationPositiveInteger'),
    }
    const genHasErrors = Boolean(genErrors.max_tokens || genErrors.temperature || genErrors.context_window_size)
    const embHasErrors = Boolean(embErrors.dimensions)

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
            toast.success(t('tack.llm.toastGenerationSaved'))
            setGenDirty(false)
            setGenDraft((draft) => ({ ...draft, api_key: '' }))
        },
        onError: (error: Error) => handleRuntimeConfigError('generation', error, () => toast.error(error.message || t('tack.llm.saveFailed'))),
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
            toast.success(t('tack.llm.toastEmbeddingSaved'))
            setEmbDirty(false)
            setEmbDraft((draft) => ({ ...draft, api_key: '' }))
        },
        onError: (error: Error) => handleRuntimeConfigError('embedding', error, () => toast.error(error.message || t('tack.llm.saveFailed'))),
    })

    const flagMutation = useMutation({
        mutationFn: ({ key, value }: { key: string; value: unknown }) => api.agent.updateFlag(key, value),
        onSuccess: (_, { key }) => {
            invalidateConfig()
            toast.success(t('tack.llm.toastFlagUpdated', { key }))
        },
        onError: (error: Error) => handleRuntimeConfigError('flags', error, () => toast.error(t('tack.llm.updateFailed'))),
    })

    const bindingMutation = useMutation({
        mutationFn: (nextBindings: Record<string, string>) => api.agent.updateProviderBindings(nextBindings),
        onSuccess: () => {
            invalidateConfig()
            toast.success(t('tack.llm.toastBindingsUpdated'))
        },
        onError: (error: Error) => handleRuntimeConfigError('bindings', error, () => toast.error(t('tack.llm.bindingUpdateFailed'))),
    })

    const toolRouteMutation = useMutation({
        mutationFn: (routes: Record<string, string>) => api.agent.updateToolRoutes(routes),
        onSuccess: () => {
            invalidateConfig()
            toast.success(t('tack.llm.toastToolRouteUpdated'))
        },
        onError: (error: Error) => handleRuntimeConfigError('toolRoutes', error, () => toast.error(t('tack.llm.toolRouteUpdateFailed'))),
    })

    const totalTokens = useMemo(() => {
        if (!tokenStats) return 0
        return tokenStats.total_input + tokenStats.total_output
    }, [tokenStats])

    if (isLoading) {
        return (
            <div className="space-y-5">
                <PageHeader title={t('tack.llm.title')} description={t('tack.llm.loadingDescription')} />
                <div className="grid gap-3 xl:grid-cols-2">
                    {Array.from({ length: 4 }).map((_, index) => (
                        <CardSkeleton key={index} className="h-[220px]" />
                    ))}
                </div>
            </div>
        )
    }

    // P30 #1：主配置查询失败时整页错误态，不渲染任何表单/状态/默认陈旧值；重试走配置查询 refetch。
    if (isConfigError) {
        return (
            <div className="space-y-5">
                <PageHeader title={t('tack.llm.title')} description={t('tack.llm.loadErrorDescription')} />
                <ErrorState
                    title={t('tack.llm.loadErrorTitle')}
                    description={t('tack.llm.loadErrorDescription')}
                    error={configError}
                    onRetry={() => refetchConfig()}
                    retryLabel={t('tack.llm.retry')}
                />
            </div>
        )
    }

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('tack.llm.title')}
                count={data?.config_source ?? 'runtime'}
                description={t('tack.llm.pageDescription')}
            />

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <StatusTile icon={<BrainCircuit className="h-4 w-4" />} label={t('tack.llm.tileGeneration')} value={`${generation.provider} / ${generation.model}`} active={generation.configured} />
                <StatusTile icon={<DatabaseZap className="h-4 w-4" />} label={t('tack.llm.tileEmbedding')} value={`${embedding.provider} / ${embedding.model}`} active={embedding.configured} />
                <StatusTile icon={<PlugZap className="h-4 w-4" />} label={t('tack.llm.tileDefaultRoute')} value={defaultProvider || generation.provider || t('tack.llm.statusUnbound')} active={Boolean(defaultProvider || generation.configured)} />
                <StatusTile icon={<Activity className="h-4 w-4" />} label={t('tack.llm.tileTokens')} value={totalTokens ? `${(totalTokens / 1000).toFixed(1)}K` : '0'} active={totalTokens > 0} />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
                <ConfigPanel
                    icon={<BrainCircuit className="h-4 w-4" />}
                    title={t('tack.llm.generationTitle')}
                    badge={generation.configured ? t('tack.llm.badgeConfigured') : t('tack.llm.badgeMissingKey')}
                    onSubmit={(event) => {
                        event.preventDefault()
                        generationMutation.mutate()
                    }}
                    pending={generationMutation.isPending}
                    locked={lockedSections.generation}
                    dirty={genDirty}
                    hasErrors={genHasErrors}
                    onReset={resetGenerationDraft}
                    notice={lockedSections.generation ? t('tack.llm.adminOnlyRuntimeConfig') : undefined}
                >
                    <FieldGroup label={t('tack.llm.groupConnection')}>
                        <SelectField label={t('tack.llm.fieldProvider')} value={genDraft.provider} options={generationProviderOptions} onChange={(value) => updateGenDraft({ provider: value })} />
                        <TextField label={t('tack.llm.fieldModel')} value={genDraft.model} onChange={(value) => updateGenDraft({ model: value })} />
                        <TextField label={t('tack.llm.fieldBaseUrl')} value={genDraft.base_url} mono onChange={(value) => updateGenDraft({ base_url: value })} />
                        <SecretField label={t('tack.llm.fieldApiKey')} masked={generation.api_key_masked} value={genDraft.api_key} onChange={(value) => updateGenDraft({ api_key: value })} />
                    </FieldGroup>
                    <FieldGroup label={t('tack.llm.groupRuntime')}>
                        <NumberField label={t('tack.llm.fieldMaxTokens')} value={genDraft.max_tokens} error={genErrors.max_tokens} onChange={(value) => updateGenDraft({ max_tokens: value })} />
                        <NumberField label={t('tack.llm.fieldTemperature')} step="0.1" value={genDraft.temperature} error={genErrors.temperature} onChange={(value) => updateGenDraft({ temperature: value })} />
                        <TextField label={t('tack.llm.fieldTimeout')} value={genDraft.timeout} hint={humanizeGoDuration(genDraft.timeout, t) !== genDraft.timeout ? humanizeGoDuration(genDraft.timeout, t) : undefined} onChange={(value) => updateGenDraft({ timeout: value })} />
                        <NumberField label={t('tack.llm.fieldContextWindow')} value={genDraft.context_window_size} error={genErrors.context_window_size} onChange={(value) => updateGenDraft({ context_window_size: value })} />
                    </FieldGroup>
                </ConfigPanel>

                <ConfigPanel
                    icon={<DatabaseZap className="h-4 w-4" />}
                    title={t('tack.llm.embeddingTitle')}
                    badge={embedding.configured ? t('tack.llm.badgeConfigured') : t('tack.llm.badgeMissingKey')}
                    onSubmit={(event) => {
                        event.preventDefault()
                        embeddingMutation.mutate()
                    }}
                    pending={embeddingMutation.isPending}
                    locked={lockedSections.embedding}
                    dirty={embDirty}
                    hasErrors={embHasErrors}
                    onReset={resetEmbeddingDraft}
                    notice={lockedSections.embedding ? t('tack.llm.adminOnlyRuntimeConfig') : undefined}
                >
                    <FieldGroup label={t('tack.llm.groupConnection')}>
                        <SelectField label={t('tack.llm.fieldProvider')} value={embDraft.provider} options={embeddingProviderOptions} onChange={(value) => updateEmbDraft({ provider: value })} />
                        <TextField label={t('tack.llm.fieldModel')} value={embDraft.model} onChange={(value) => updateEmbDraft({ model: value })} />
                        <TextField label={t('tack.llm.fieldBaseUrl')} value={embDraft.base_url} mono onChange={(value) => updateEmbDraft({ base_url: value })} />
                        <SecretField label={t('tack.llm.fieldApiKey')} masked={embedding.api_key_masked} value={embDraft.api_key} onChange={(value) => updateEmbDraft({ api_key: value })} />
                    </FieldGroup>
                    <FieldGroup label={t('tack.llm.groupDimensions')}>
                        <NumberField label={t('tack.llm.fieldDimensions')} value={embDraft.dimensions} error={embErrors.dimensions} onChange={(value) => updateEmbDraft({ dimensions: value })} />
                        <ToggleField label={t('tack.llm.fieldSendDimensions')} checked={embDraft.send_dimensions} onChange={(value) => updateEmbDraft({ send_dimensions: value })} />
                    </FieldGroup>
                </ConfigPanel>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
                <ConfigSection icon={<Route className="h-4 w-4" />} title={t('tack.llm.agentRoutingTitle')} count={providers.length ? t('tack.llm.providersCount', { count: providers.length }) : undefined} notice={lockedSections.bindings ? t('tack.llm.adminOnlyRuntimeConfig') : undefined} description={`${t('tack.llm.agentRoutingDescription')} ${t('tack.llm.rowScopeHint')}`}>
                    {providers.length === 0 ? (
                        <EmptyState icon={<Route className="h-10 w-10" />} title={t('tack.llm.noRoutableProviders')} className="border-0 bg-gray-50 dark:bg-gray-900" />
                    ) : (
                        <div className="divide-y divide-gray-100 dark:divide-gray-800">
                            {Object.entries(bindings).map(([component, detail]) => (
                                <RouteRow
                                    key={component}
                                    name={component}
                                    label={componentLabels[component] ?? component}
                                    currentProvider={detail.provider}
                                    currentModel={detail.model}
                                    providers={providers}
                                    pending={lockedSections.bindings || (bindingMutation.isPending && bindingMutation.variables !== undefined && component in bindingMutation.variables)}
                                    onUpdate={(providerName) => bindingMutation.mutate({ [component]: providerName })}
                                />
                            ))}
                        </div>
                    )}
                </ConfigSection>

                <ConfigSection icon={<Settings className="h-4 w-4" />} title={t('tack.llm.executionTitle')} count={data?.config_updated_at ? new Date(data.config_updated_at).toLocaleString() : undefined}>
                    <div className="grid gap-2 sm:grid-cols-2">
                        <ReadOnlyRow label={t('tack.llm.execMaxSteps')} value={String(data?.agent.max_steps ?? 0)} />
                        <ReadOnlyRow label={t('tack.llm.execStepTimeout')} value={humanizeGoDuration(data?.agent.step_timeout, t)} />
                        <ReadOnlyRow label={t('tack.llm.execMaxTimeout')} value={humanizeGoDuration(data?.agent.max_timeout, t)} />
                        <ReadOnlyRow label={t('tack.llm.execMaxParallel')} value={String(data?.agent.max_parallel ?? 0)} />
                        <ReadOnlyRow label={t('tack.llm.execMemory')} value={data?.agent.memory_enabled ? t('tack.llm.enabled') : t('tack.llm.disabled')} active={data?.agent.memory_enabled} />
                        <ReadOnlyRow label={t('tack.llm.execEvaluation')} value={data?.agent.enable_evaluation ? t('tack.llm.enabled') : t('tack.llm.disabled')} active={data?.agent.enable_evaluation} />
                    </div>
                </ConfigSection>
            </div>

            {/* P30 #9：tool-routes 查询失败不等于空态；仅该分区渲染 inline 错误，页面其余部分保持可见。 */}
            {(isToolRoutesError || (toolRoutesData && toolRoutesData.routable_tools.length > 0)) && (
                <ConfigSection icon={<Route className="h-4 w-4" />} title={t('tack.llm.toolRoutingTitle')} count={toolRoutesData ? `${toolRoutesData.routable_tools.length}` : undefined} notice={lockedSections.toolRoutes ? t('tack.llm.adminOnlyRuntimeConfig') : undefined} description={`${t('tack.llm.toolRoutingDescription')} ${t('tack.llm.rowScopeHint')}`}>
                    {isToolRoutesError ? (
                        <ErrorState
                            variant="inline"
                            title={t('tack.llm.toolRoutesErrorTitle')}
                            description={t('tack.llm.toolRoutesErrorDescription')}
                            error={toolRoutesError}
                            onRetry={() => refetchToolRoutes()}
                            retryLabel={t('tack.llm.retry')}
                        />
                    ) : (
                        <div className="divide-y divide-gray-100 dark:divide-gray-800">
                            {toolRoutesData?.routable_tools.map((toolName) => {
                                const route = toolRoutesData.routes[toolName]
                                return (
                                    <RouteRow
                                        key={toolName}
                                        name={toolName}
                                        label={toolName}
                                        currentProvider={route?.provider ?? defaultProvider}
                                        currentModel={route?.model ?? generation.model}
                                        providers={providers}
                                        pending={lockedSections.toolRoutes || (toolRouteMutation.isPending && toolRouteMutation.variables !== undefined && toolName in toolRouteMutation.variables)}
                                        onUpdate={(providerName) => toolRouteMutation.mutate({ [toolName]: providerName })}
                                    />
                                )
                            })}
                        </div>
                    )}
                </ConfigSection>
            )}

            <ConfigSection id="flags" icon={<ToggleLeft className="h-4 w-4" />} title={t('tack.llm.flags')} notice={lockedSections.flags ? t('tack.llm.adminOnlyRuntimeConfig') : undefined} description={t('tack.llm.rowScopeHint')}>
                {Object.keys(flags).length === 0 ? (
                    <EmptyState icon={<ToggleLeft className="h-10 w-10" />} title={t('tack.llm.noFeatureFlags')} className="border-0 bg-gray-50 dark:bg-gray-900" />
                ) : (
                    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {Object.entries(flags).map(([key, value]) => (
                            <div key={key} className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-gray-100 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-950">
                                <span className="min-w-0 truncate font-mono text-[12px] text-gray-600 dark:text-gray-300">{key}</span>
                                {typeof value === 'boolean' ? (
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={value}
                                        aria-label={key}
                                        onClick={() => flagMutation.mutate({ key, value: !value })}
                                        disabled={lockedSections.flags || (flagMutation.isPending && flagMutation.variables?.key === key)}
                                        className={cn('relative h-5 w-9 flex-none rounded-full transition-colors disabled:opacity-50', value ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-700')}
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

function ConfigPanel({ icon, title, badge, pending, locked, dirty, hasErrors, onReset, notice, onSubmit, children }: { icon: ReactNode; title: string; badge: string; pending: boolean; locked?: boolean; dirty: boolean; hasErrors: boolean; onReset: () => void; notice?: ReactNode; onSubmit: FormEventHandler<HTMLFormElement>; children: ReactNode }) {
    const { t } = useI18n()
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
            <fieldset disabled={locked} className="m-0 grid min-w-0 gap-4 border-0 p-4">{children}</fieldset>
            <footer className="flex justify-end gap-2 border-t border-gray-100 px-4 py-3 dark:border-gray-800">
                <button type="button" onClick={onReset} disabled={!dirty || pending || locked} className="inline-flex h-8 items-center rounded-md border border-gray-200 px-3 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-900">
                    {t('tack.llm.reset')}
                </button>
                {/* P30 #3：提交门控 = 锁定 / pending / 非脏 / 数值校验错误 任一即禁用。 */}
                <button type="submit" disabled={pending || locked || !dirty || hasErrors} className="inline-flex h-8 items-center gap-2 rounded-md bg-blue-600 px-3 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
                    <Save className="h-4 w-4" />
                    {pending ? t('tack.llm.saving') : t('tack.llm.save')}
                </button>
            </footer>
        </form>
    )
}

// P30 #4：可访问字段分组。可见组标签 + role="group"/aria-label，避免 fieldset 嵌套。
function FieldGroup({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div role="group" aria-label={label} className="grid gap-3 sm:grid-cols-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400 sm:col-span-2">{label}</p>
            {children}
        </div>
    )
}

function ConfigSection({ id, icon, title, count, notice, description, children }: { id?: string; icon: ReactNode; title: ReactNode; count?: ReactNode; notice?: ReactNode; description?: ReactNode; children: ReactNode }) {
    return (
        <section id={id} className="overflow-hidden rounded-xl border border-gray-100 bg-gradient-to-b from-gray-50 to-white dark:border-gray-800 dark:from-gray-900 dark:to-gray-950">
            <header className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
                <span className="text-gray-500">{icon}</span>
                <h2 className="text-sm font-semibold text-gray-950 dark:text-gray-100">{title}</h2>
                {count && <span className="ml-auto truncate text-[12px] text-gray-400">{count}</span>}
            </header>
            {notice && (
                <div className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-[12px] text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300">{notice}</div>
            )}
            <div className="p-4">
                {description && <p className="mb-3 text-xs text-gray-400">{description}</p>}
                {children}
            </div>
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

function isPositiveInteger(value: number): boolean {
    return Number.isInteger(value) && value > 0
}

// 后端把 time.Duration 以 Go 字面量（如「5m0s」）直出；展示层转人话，提交值不动。
function humanizeGoDuration(raw: string | undefined | null, t: (key: string, vars?: Record<string, string | number>) => string): string {
    if (!raw) return '-'
    const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/.exec(raw.trim())
    if (!match || (!match[1] && !match[2] && !match[3])) return raw
    const hours = Number(match[1] ?? 0)
    const minutes = Number(match[2] ?? 0)
    const seconds = Number(match[3] ?? 0)
    const parts: string[] = []
    if (hours) parts.push(t('tack.llm.durationHours', { count: hours }))
    if (minutes) parts.push(t('tack.llm.durationMinutes', { count: minutes }))
    if (seconds) parts.push(t('tack.llm.durationSeconds', { count: seconds }))
    return parts.length ? parts.join(' ') : raw
}

function SecretField({ label, masked, value, onChange }: { label: string; masked: string; value: string; onChange: (value: string) => void }) {
    const { t } = useI18n()
    return (
        <label className="grid gap-1.5">
            <span className="flex items-center gap-1.5 text-xs text-gray-400">
                <KeyRound className="h-3.5 w-3.5" />
                {label}
                {masked && <span className="font-mono text-gray-400">{masked}</span>}
            </span>
            <input type="password" value={value} placeholder={masked ? t('tack.llm.secretKeepPlaceholder') : ''} onChange={(event) => onChange(event.target.value)} className={cn(inputClassName, 'font-mono')} />
        </label>
    )
}

function NumberField({ label, value, step, error, onChange }: { label: string; value: number; step?: string; error?: string; onChange: (value: number) => void }) {
    const errorId = useId()
    return (
        <label className="grid gap-1.5">
            <span className="text-xs text-gray-400">{label}</span>
            <input type="number" step={step} value={value} aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} onChange={(event) => onChange(Number(event.target.value))} className={inputClassName} />
            {error && <span id={errorId} className="text-[11px] text-rose-600 dark:text-rose-400">{error}</span>}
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
                role="switch"
                aria-checked={checked}
                aria-label={label}
                onClick={() => onChange(!checked)}
                className={cn('relative h-5 w-9 flex-none rounded-full transition-colors', checked ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-700')}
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
            <select value={currentProvider} disabled={pending || availableProviders.length === 0} aria-label={label} onChange={(event) => onUpdate(event.target.value)} className={selectClassName}>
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
