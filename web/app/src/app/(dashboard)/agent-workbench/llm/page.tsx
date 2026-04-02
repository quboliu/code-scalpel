'use client'

import { useQuery } from '@tanstack/react-query'
import { Settings, Cpu, ToggleLeft, Loader2, Info } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useI18n } from '@/lib/i18n'

export default function LLMConfigPage() {
    const { t } = useI18n()

    const { data, isLoading } = useQuery({
        queryKey: ['workbench-config'],
        queryFn: () => api.agent.getConfig(),
    })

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

    return (
        <div className="space-y-4">
            {/* LLM Provider */}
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
                                    <span className={`flex items-center gap-1 text-xs font-medium ${value ? 'text-green-600' : 'text-red-500'}`}>
                                        <span className={`h-2 w-2 rounded-full ${value ? 'bg-green-500' : 'bg-red-400'}`} />
                                        {value ? 'ON' : 'OFF'}
                                    </span>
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
