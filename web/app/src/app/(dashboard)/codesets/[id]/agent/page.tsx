'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams } from 'next/navigation'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
    Bot,
    ChevronDown,
    ChevronRight,
    CircleCheck,
    CircleDot,
    CircleX,
    Loader2,
    Search,
    Send,
    Shield,
    Sparkles,
    Users,
    Wrench,
} from 'lucide-react'
import { api, AgentSession, AgentStep } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'

const STRATEGIES = [
    {
        id: 'architecture_review',
        icon: Search,
        titleKey: 'agent.architectureReview' as const,
        descKey: 'agent.architectureReviewDesc' as const,
        gradient: 'from-blue-500/10 to-cyan-500/10',
        iconColor: 'text-blue-600',
    },
    {
        id: 'change_impact',
        icon: Shield,
        titleKey: 'agent.changeImpact' as const,
        descKey: 'agent.changeImpactDesc' as const,
        gradient: 'from-amber-500/10 to-orange-500/10',
        iconColor: 'text-amber-600',
    },
    {
        id: 'onboarding',
        icon: Users,
        titleKey: 'agent.onboarding' as const,
        descKey: 'agent.onboardingDesc' as const,
        gradient: 'from-green-500/10 to-emerald-500/10',
        iconColor: 'text-green-600',
    },
]

export default function AgentPage() {
    const { t } = useI18n()
    const params = useParams()
    const projectId = params.id as string

    const [sessionId, setSessionId] = useState<string | null>(null)
    const [query, setQuery] = useState('')
    const resultRef = useRef<HTMLDivElement>(null)

    // Fetch session status (polls while running)
    const { data: session } = useQuery({
        queryKey: ['agent-session', sessionId],
        queryFn: () => api.agent.getSession(sessionId!),
        enabled: !!sessionId,
        refetchInterval: (query) => {
            const s = query.state.data as AgentSession | undefined
            if (!s) return 2000
            return s.status === 'pending' || s.status === 'running' ? 2000 : false
        },
    })

    // Fetch steps (polls while running)
    const { data: stepsData } = useQuery({
        queryKey: ['agent-steps', sessionId],
        queryFn: () => api.agent.getSteps(sessionId!),
        enabled: !!sessionId,
        refetchInterval: (query) => {
            if (!session) return 2000
            return session.status === 'pending' || session.status === 'running' ? 2000 : false
        },
    })

    const steps = stepsData?.steps || []

    // Start analysis mutation
    const analyzeMutation = useMutation({
        mutationFn: (strategy: string) =>
            api.agent.analyze(projectId, { strategy }),
        onSuccess: (data) => setSessionId(data.session_id),
    })

    // Ask mutation
    const askMutation = useMutation({
        mutationFn: (q: string) =>
            api.agent.ask(projectId, { query: q }),
        onSuccess: (data) => {
            setSessionId(data.session_id)
            setQuery('')
        },
    })

    // Cancel mutation
    const cancelMutation = useMutation({
        mutationFn: () => api.agent.cancel(sessionId!),
    })

    const isActive = session?.status === 'pending' || session?.status === 'running'
    const isLoading = analyzeMutation.isPending || askMutation.isPending

    // Auto-scroll to result when complete
    useEffect(() => {
        if (session?.status === 'success' && resultRef.current) {
            resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
    }, [session?.status])

    const handleAsk = () => {
        const trimmed = query.trim()
        if (!trimmed || isLoading || isActive) return
        askMutation.mutate(trimmed)
    }

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            handleAsk()
        }
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div>
                <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                    <Bot className="h-5 w-5" />
                    {t('agent.title')}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">{t('agent.subtitle')}</p>
            </div>

            {/* Strategy cards */}
            <div>
                <h3 className="mb-3 text-sm font-medium text-foreground">{t('agent.strategies')}</h3>
                <div className="grid gap-3 sm:grid-cols-3">
                    {STRATEGIES.map((s) => {
                        const Icon = s.icon
                        return (
                            <button
                                key={s.id}
                                onClick={() => analyzeMutation.mutate(s.id)}
                                disabled={isLoading || isActive}
                                className={cn(
                                    'group relative rounded-xl border border-border/60 bg-gradient-to-br p-4 text-left transition-all hover:shadow-hf hover:border-border',
                                    'disabled:opacity-50 disabled:cursor-not-allowed',
                                    s.gradient
                                )}
                            >
                                <div className={cn('mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-white shadow-sm', s.iconColor)}>
                                    <Icon className="h-4 w-4" />
                                </div>
                                <p className="text-sm font-medium text-foreground">{t(s.titleKey)}</p>
                                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{t(s.descKey)}</p>
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Free question */}
            <div>
                <h3 className="mb-3 text-sm font-medium text-foreground">{t('agent.freeQuestion')}</h3>
                <div className="flex gap-2">
                    <Textarea
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder={t('agent.freeQuestionPlaceholder')}
                        className="min-h-[44px] max-h-[120px] resize-none"
                        disabled={isLoading || isActive}
                    />
                    <Button
                        onClick={handleAsk}
                        disabled={!query.trim() || isLoading || isActive}
                        size="icon"
                        className="h-[44px] w-[44px] shrink-0"
                    >
                        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                </div>
            </div>

            {/* Session result area */}
            {sessionId && (
                <div className="space-y-4">
                    {/* Status bar */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <StatusBadge status={session?.status || 'pending'} t={t} />
                            {session?.strategy && session.strategy !== 'free' && (
                                <span className="text-xs text-muted-foreground">
                                    {session.strategy.replace(/_/g, ' ')}
                                </span>
                            )}
                            {session && (
                                <span className="text-xs text-muted-foreground">
                                    {session.step_count} {t('agent.steps').toLowerCase()}
                                </span>
                            )}
                        </div>
                        {isActive && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => cancelMutation.mutate()}
                                disabled={cancelMutation.isPending}
                            >
                                {t('agent.cancel')}
                            </Button>
                        )}
                    </div>

                    {/* Steps */}
                    {steps.length > 0 && (
                        <StepsList steps={steps} t={t} />
                    )}

                    {/* Running indicator */}
                    {isActive && (
                        <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {t('agent.asking')}
                        </div>
                    )}

                    {/* Final report */}
                    {session?.status === 'success' && session.result && (
                        <div ref={resultRef}>
                            <h3 className="mb-3 text-sm font-medium text-foreground flex items-center gap-2">
                                <Sparkles className="h-4 w-4" />
                                {t('agent.result')}
                            </h3>
                            <Card>
                                <CardContent className="p-5">
                                    <div className="prose prose-sm max-w-none whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                                        {session.result}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* Error */}
                    {session?.status === 'failed' && session.error_message && (
                        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                            {session.error_message}
                        </div>
                    )}
                </div>
            )}

            {/* Empty state */}
            {!sessionId && (
                <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                    <Bot className="mb-3 h-10 w-10 opacity-30" />
                    <p className="text-sm">{t('agent.noResult')}</p>
                </div>
            )}
        </div>
    )
}

function StatusBadge({ status, t }: { status: string; t: (key: string) => string }) {
    const config: Record<string, { variant: 'default' | 'secondary' | 'destructive' | 'outline'; label: string }> = {
        pending: { variant: 'secondary', label: t('agent.pending') },
        running: { variant: 'default', label: t('agent.running') },
        success: { variant: 'outline', label: t('agent.success') },
        failed: { variant: 'destructive', label: t('agent.failed') },
        cancelled: { variant: 'secondary', label: t('agent.cancelled') },
    }
    const c = config[status] || config.pending
    return <Badge variant={c.variant}>{c.label}</Badge>
}

function StepsList({ steps, t }: { steps: AgentStep[]; t: (key: string) => string }) {
    const [expandedSteps, setExpandedSteps] = useState<Set<number>>(new Set())

    const toggleStep = (n: number) => {
        setExpandedSteps((prev) => {
            const next = new Set(prev)
            if (next.has(n)) next.delete(n)
            else next.add(n)
            return next
        })
    }

    return (
        <div>
            <h3 className="mb-3 text-sm font-medium text-foreground flex items-center gap-2">
                <Wrench className="h-4 w-4" />
                {t('agent.steps')}
            </h3>
            <div className="space-y-1">
                {steps.map((step) => {
                    const expanded = expandedSteps.has(step.step_number)
                    const isReason = step.step_type === 'reason'
                    const StepIcon = step.status === 'success'
                        ? CircleCheck
                        : step.status === 'failed'
                            ? CircleX
                            : step.status === 'running'
                                ? Loader2
                                : CircleDot

                    return (
                        <div key={step.step_number} className="rounded-lg border border-border/50 bg-white">
                            <button
                                onClick={() => toggleStep(step.step_number)}
                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/30 transition-colors rounded-lg"
                            >
                                <StepIcon className={cn(
                                    'h-3.5 w-3.5 shrink-0',
                                    step.status === 'success' && 'text-green-600',
                                    step.status === 'failed' && 'text-destructive',
                                    step.status === 'running' && 'text-blue-600 animate-spin',
                                    step.status === 'pending' && 'text-muted-foreground',
                                )} />
                                <span className="font-mono text-xs text-muted-foreground w-5">#{step.step_number}</span>
                                <span className="text-xs font-medium text-foreground">
                                    {isReason ? t('agent.stepReason') : step.tool_name || t('agent.stepAct')}
                                </span>
                                {step.duration_ms > 0 && (
                                    <span className="text-xs text-muted-foreground ml-auto mr-1">
                                        {step.duration_ms}ms
                                    </span>
                                )}
                                {expanded ? <ChevronDown className="h-3 w-3 text-muted-foreground" /> : <ChevronRight className="h-3 w-3 text-muted-foreground" />}
                            </button>
                            {expanded && (
                                <div className="border-t border-border/30 px-3 py-2 text-xs space-y-2">
                                    {step.reasoning && (
                                        <div>
                                            <span className="font-medium text-muted-foreground">{t('agent.stepReason')}:</span>
                                            <p className="mt-0.5 text-foreground whitespace-pre-wrap">{step.reasoning}</p>
                                        </div>
                                    )}
                                    {step.tool_input && (
                                        <div>
                                            <span className="font-medium text-muted-foreground">Input:</span>
                                            <pre className="mt-0.5 overflow-x-auto rounded bg-muted/50 p-2 text-foreground">{formatJSON(step.tool_input)}</pre>
                                        </div>
                                    )}
                                    {step.tool_output && (
                                        <div>
                                            <span className="font-medium text-muted-foreground">Output:</span>
                                            <pre className="mt-0.5 max-h-[200px] overflow-auto rounded bg-muted/50 p-2 text-foreground">{truncateOutput(step.tool_output, 2000)}</pre>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>
        </div>
    )
}

function formatJSON(s: string): string {
    try {
        return JSON.stringify(JSON.parse(s), null, 2)
    } catch {
        return s
    }
}

function truncateOutput(s: string, max: number): string {
    if (s.length <= max) return formatJSON(s)
    return formatJSON(s.slice(0, max)) + '\n... (truncated)'
}
