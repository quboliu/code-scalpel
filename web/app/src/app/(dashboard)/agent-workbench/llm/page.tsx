'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Settings, Cpu, ToggleLeft, Loader2, Info, Layers, Link2, Route } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'
import { useState } from 'react'

const COMPONENT_LABELS: Record<string, string> = {
    loop: 'Agent Loop',
    planner: 'Planner',
    synthesizer: 'Synthesizer',
    evaluator: 'Evaluator',
    relay: 'Session Relay',
}

export default function LLMConfigPage() {
    const { t } = useI18n()
    const queryClient = useQueryClient()

    const { data, isLoading } = useQuery({
        queryKey: ['workbench-config'],
        queryFn: () => api.agent.getConfig(),
    })

    const flagMutation = useMutation({
        mutationFn: ({ key, value }: { key: string; value: unknown }) =>
            api.agent.updateFlag(key, value),
        onSuccess: (_, { key }) => {
            queryClient.invalidateQueries({ queryKey: ['workbench-config'] })
            toast.success(`Flag ${key} updated`)
        },
        onError: () => toast.error('Update failed'),
    })

    const bindingMutation = useMutation({
        mutationFn: (bindings: Record<string, string>) =>
            api.agent.updateProviderBindings(bindings),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['workbench-config'] })
            toast.success('Provider bindings updated')
        },
        onError: () => toast.error('Binding update failed'),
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
            toast.success('Tool route updated')
        },
        onError: () => toast.error('Tool route update failed'),
    })

    const toggleFlag = (key: string, current: unknown) => {
        if (typeof current === 'boolean') {
            flagMutation.mutate({ key, value: !current })
        }
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
                <Loader2 className="h-5 w-5 mr-2 animate-spin" /> Loading configuration...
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
        <div className="space-y-4">
            {/* Registered Providers */}
            {providers.length > 0 && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Layers className="h-4 w-4 text-violet-500" />
                            LLM Providers
                            <Badge variant="secondary" className="text-xs ml-auto">{providers.length} registered</Badge>
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {providers.map((p) => (
                                <div key={p.name} className="flex items-center justify-between rounded-lg border px-3 py-2">
                                    <div className="flex items-center gap-2">
                                        <span className={`h-2 w-2 rounded-full ${p.available ? 'bg-green-500' : 'bg-red-400'}`} />
                                        <span className="text-sm font-medium">{p.name}</span>
                                        <span className="text-xs text-muted-foreground font-mono">{p.model}</span>
                                        {p.name === defaultProvider && (
                                            <Badge variant="outline" className="text-[10px] px-1.5">default</Badge>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        {p.context_window_size ? (
                                            <Badge variant="outline" className="text-[10px]">{(p.context_window_size / 1000).toFixed(0)}K ctx</Badge>
                                        ) : null}
                                        {tokenStats?.by_provider?.[p.name] && (
                                            <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                                {((tokenStats.by_provider[p.name].total_input + tokenStats.by_provider[p.name].total_output) / 1000).toFixed(1)}K tok
                                            </Badge>
                                        )}
                                        {p.supports_tool_use && <Badge variant="secondary" className="text-[10px]">tool_use</Badge>}
                                        {p.supports_streaming && <Badge variant="secondary" className="text-[10px]">streaming</Badge>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Component Bindings */}
            {providers.length > 0 && Object.keys(bindings).length > 0 && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Link2 className="h-4 w-4 text-cyan-500" />
                            Component Bindings
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {Object.entries(bindings).map(([comp, detail]) => (
                                <ComponentBindingRow
                                    key={comp}
                                    component={comp}
                                    label={COMPONENT_LABELS[comp] ?? comp}
                                    currentProvider={detail.provider}
                                    currentModel={detail.model}
                                    providers={providers}
                                    onUpdate={(providerName) => {
                                        bindingMutation.mutate({ [comp]: providerName })
                                    }}
                                    isPending={bindingMutation.isPending}
                                />
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Per-Tool LLM Routes */}
            {providers.length > 0 && toolRoutesData && toolRoutesData.routable_tools.length > 0 && (
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Route className="h-4 w-4 text-orange-500" />
                            Tool Routes
                            <Badge variant="secondary" className="text-xs ml-auto">
                                {toolRoutesData.routable_tools.length} routable
                            </Badge>
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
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
                    </CardContent>
                </Card>
            )}

            {/* LLM Provider (legacy single-provider view) */}
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                        <Settings className="h-4 w-4 text-emerald-500" />
                        {t('workbench.llm.provider')}
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <ConfigRow label="Provider" value={gen.provider} />
                        <ConfigRow label="Model" value={gen.model} />
                        <ConfigRow label="Base URL" value={gen.base_url} mono />
                        <ConfigRow label="API Key" value={gen.api_key_masked || '(not set)'} mono />
                        <ConfigRow label="Max Tokens" value={String(gen.max_tokens)} />
                        <ConfigRow label="Temperature" value={String(gen.temperature)} />
                        <ConfigRow label="Timeout" value={gen.timeout} />
                    </div>
                </CardContent>
            </Card>

            {/* Agent Execution */}
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                        <Cpu className="h-4 w-4 text-blue-500" />
                        {t('workbench.llm.agentConfig')}
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <ConfigRow label="Max Steps" value={String(agent.max_steps)} />
                        <ConfigRow label="Step Timeout" value={agent.step_timeout} />
                        <ConfigRow label="Max Timeout" value={agent.max_timeout} />
                        <ConfigRow label="Token Budget" value={agent.token_budget === 0 ? 'Unlimited' : String(agent.token_budget)} />
                        <ConfigRow label="Max Parallel" value={String(agent.max_parallel)} />
                        <ConfigRow label="Context Window" value={`${(agent.context_window_size / 1000).toFixed(0)}K tokens`} />
                        <ConfigRow label="Reserved Output" value={`${(agent.reserved_output_tokens / 1000).toFixed(0)}K tokens`} />
                        <ConfigRow label="Memory" value={agent.memory_enabled ? 'Enabled' : 'Disabled'} badge={agent.memory_enabled} />
                        <ConfigRow label="Evaluation" value={agent.enable_evaluation ? 'Enabled' : 'Disabled'} badge={agent.enable_evaluation} />
                    </div>
                </CardContent>
            </Card>

            {/* Feature Flags */}
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                        <ToggleLeft className="h-4 w-4 text-amber-500" />
                        {t('workbench.llm.flags')}
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="grid gap-2 sm:grid-cols-2">
                        {Object.entries(flags).map(([key, value]) => (
                            <div key={key} className="flex items-center justify-between rounded-lg border px-3 py-2">
                                <span className="text-sm font-mono text-muted-foreground">{key}</span>
                                {typeof value === 'boolean' ? (
                                    <button
                                        onClick={() => toggleFlag(key, value)}
                                        disabled={flagMutation.isPending}
                                        className={`flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors ${value ? 'text-green-600 hover:text-green-700' : 'text-red-500 hover:text-red-600'}`}
                                    >
                                        <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${value ? 'bg-green-500' : 'bg-gray-300'}`}>
                                            <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${value ? 'translate-x-4' : 'translate-x-1'}`} />
                                        </span>
                                        {value ? 'ON' : 'OFF'}
                                    </button>
                                ) : (
                                    <Badge variant="secondary" className="text-xs">{String(value)}</Badge>
                                )}
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* Info note */}
            <div className="flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                <Info className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{t('workbench.llm.envNote')}</span>
            </div>
        </div>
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
        <div className="flex items-center justify-between rounded-lg border px-3 py-2">
            <div className="flex items-center gap-2">
                <span className="text-sm font-medium w-28">{label}</span>
            </div>
            <div className="flex items-center gap-2">
                {editing ? (
                    <select
                        className="text-xs border rounded px-2 py-1 bg-background"
                        defaultValue={currentProvider}
                        onChange={(e) => {
                            onUpdate(e.target.value)
                            setEditing(false)
                        }}
                        onBlur={() => setEditing(false)}
                        disabled={isPending}
                        autoFocus
                    >
                        {providers.filter(p => p.available).map(p => (
                            <option key={p.name} value={p.name}>{p.name} ({p.model})</option>
                        ))}
                    </select>
                ) : (
                    <button
                        onClick={() => setEditing(true)}
                        className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                        <span className="font-mono">{currentProvider}</span>
                        <span className="text-muted-foreground/50">({currentModel})</span>
                    </button>
                )}
            </div>
        </div>
    )
}

function ConfigRow({ label, value, mono, badge }: { label: string; value: string; mono?: boolean; badge?: boolean }) {
    return (
        <div className="flex items-center justify-between rounded-lg border px-3 py-2">
            <span className="text-sm text-muted-foreground">{label}</span>
            {badge !== undefined ? (
                <span className={`flex items-center gap-1 text-xs font-medium ${badge ? 'text-green-600' : 'text-red-500'}`}>
                    <span className={`h-2 w-2 rounded-full ${badge ? 'bg-green-500' : 'bg-red-400'}`} />
                    {value}
                </span>
            ) : (
                <span className={`text-sm text-foreground ${mono ? 'font-mono text-xs' : ''}`}>{value}</span>
            )}
        </div>
    )
}
