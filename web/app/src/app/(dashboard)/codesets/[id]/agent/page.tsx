'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
    Activity,
    BarChart3,
    Bot,
    ChevronDown,
    ChevronRight,
    CircleCheck,
    CircleDot,
    CircleX,
    Clock,
    GitBranch,
    GitPullRequest,
    History,
    Layers,
    Loader2,
    Lock,
    MessageSquare,
    Pin,
    Search,
    Send,
    Shield,
    Sparkles,
    Trash2,
    Users,
    Wrench,
} from 'lucide-react'
import Link from 'next/link'
import { api, AgentSession, AgentStep, CardDeck } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'

interface PinnedCard {
    id: string
    question: string
    answerPreview: string
    chain?: {
        steps: { name: string; channel: string; hitCount?: number }[]
        duration?: number
    }
    sourcesCount: number
    timestamp: string
}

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
    {
        id: 'security_scan',
        icon: Lock,
        titleKey: 'agent.securityScan' as const,
        descKey: 'agent.securityScanDesc' as const,
        gradient: 'from-red-500/10 to-pink-500/10',
        iconColor: 'text-red-600',
    },
    {
        id: 'performance_audit',
        icon: Activity,
        titleKey: 'agent.performanceAudit' as const,
        descKey: 'agent.performanceAuditDesc' as const,
        gradient: 'from-purple-500/10 to-violet-500/10',
        iconColor: 'text-purple-600',
    },
]

const CODE_ANALYSIS_CARDS = [
    {
        id: 'overview',
        icon: Layers,
        titleKey: 'agent.card.overview' as const,
        descKey: 'agent.card.overviewDesc' as const,
        gradient: 'from-slate-500/10 to-gray-500/10',
        iconColor: 'text-slate-600',
        panel: 'overview' as const,
    },
    {
        id: 'deps',
        icon: GitBranch,
        titleKey: 'agent.card.deps' as const,
        descKey: 'agent.card.depsDesc' as const,
        gradient: 'from-teal-500/10 to-emerald-500/10',
        iconColor: 'text-teal-600',
        panel: 'deps' as const,
    },
    {
        id: 'callers',
        icon: GitPullRequest,
        titleKey: 'agent.card.callers' as const,
        descKey: 'agent.card.callersDesc' as const,
        gradient: 'from-indigo-500/10 to-blue-500/10',
        iconColor: 'text-indigo-600',
        panel: 'callers' as const,
    },
    {
        id: 'quality',
        icon: Shield,
        titleKey: 'agent.card.quality' as const,
        descKey: 'agent.card.qualityDesc' as const,
        gradient: 'from-yellow-500/10 to-amber-500/10',
        iconColor: 'text-yellow-600',
        panel: 'quality' as const,
    },
    {
        id: 'concurrency',
        icon: Activity,
        titleKey: 'agent.card.concurrency' as const,
        descKey: 'agent.card.concurrencyDesc' as const,
        gradient: 'from-cyan-500/10 to-sky-500/10',
        iconColor: 'text-cyan-600',
        panel: 'concurrency' as const,
    },
    {
        id: 'snapshots',
        icon: BarChart3,
        titleKey: 'agent.card.snapshots' as const,
        descKey: 'agent.card.snapshotsDesc' as const,
        gradient: 'from-rose-500/10 to-pink-500/10',
        iconColor: 'text-rose-600',
        panel: 'snapshots' as const,
    },
]

interface LiveStep {
    step_number: number
    step_type: string
    tool_name?: string
    reasoning?: string
    status: string
    duration_ms?: number
}

export default function AgentPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const router = useRouter()
    const projectId = params.id as string
    const queryClient = useQueryClient()

    const [sessionId, setSessionId] = useState<string | null>(null)
    const [query, setQuery] = useState('')
    const [genGoal, setGenGoal] = useState('')
    const [genLanguage, setGenLanguage] = useState<'zh' | 'en'>('zh')
    const [activeGenDeck, setActiveGenDeck] = useState<string | null>(null)
    const [showSaveAsDeck, setShowSaveAsDeck] = useState(false)
    const [saveAsDeckName, setSaveAsDeckName] = useState('')
    const [liveSteps, setLiveSteps] = useState<LiveStep[]>([])
    const [liveResult, setLiveResult] = useState<string | null>(null)
    const [liveStatus, setLiveStatus] = useState<string | null>(null)
    const [liveError, setLiveError] = useState<string | null>(null)
    const [isStreaming, setIsStreaming] = useState(false)
    const resultRef = useRef<HTMLDivElement>(null)
    const abortRef = useRef<AbortController | null>(null)

    // Pinned cards from Q&A
    const [pinnedCards, setPinnedCards] = useState<PinnedCard[]>([])
    useEffect(() => {
        const storageKey = `pinned-agent-cards-${projectId}`
        const stored = localStorage.getItem(storageKey)
        if (stored) {
            try { setPinnedCards(JSON.parse(stored)) } catch { /* ignore */ }
        }
    }, [projectId])

    const removePinnedCard = (cardId: string) => {
        const storageKey = `pinned-agent-cards-${projectId}`
        const updated = pinnedCards.filter(c => c.id !== cardId)
        setPinnedCards(updated)
        localStorage.setItem(storageKey, JSON.stringify(updated))
        toast.success(locale === 'zh' ? '已移除' : 'Removed')
    }

    const reaskPinned = (card: PinnedCard) => {
        if (card.question && !isLoading && !isActive) {
            router.push(`/codesets/${projectId}/qa`)
        }
    }

    // Card decks
    const { data: cardDecksData } = useQuery({
        queryKey: ['card-decks'],
        queryFn: () => api.agent.listCardDecks(),
    })
    const cardDecks = cardDecksData?.card_decks || []
    const generationDecks = cardDecks.filter(d => d.category === 'generation')
    const customDecks = cardDecks.filter(d => d.category === 'custom')

    // Latest successful job for this project (for generation cards)
    const { data: jobsData } = useQuery({
        queryKey: ['jobs', projectId],
        queryFn: () => api.jobs.list(projectId),
    })
    const latestSuccessJob = (jobsData?.jobs || []).find((j: { status: string }) => j.status === 'success')

    // Session history
    const { data: historyData } = useQuery({
        queryKey: ['agent-sessions', projectId],
        queryFn: () => api.agent.listSessions(projectId),
    })
    const sessions = historyData?.sessions || []

    // Fallback: fetch session for loaded history items
    const { data: session } = useQuery({
        queryKey: ['agent-session', sessionId],
        queryFn: () => api.agent.getSession(sessionId!),
        enabled: !!sessionId && !isStreaming,
    })

    // Fallback: fetch steps for loaded history items
    const { data: stepsData } = useQuery({
        queryKey: ['agent-steps', sessionId],
        queryFn: () => api.agent.getSteps(sessionId!),
        enabled: !!sessionId && !isStreaming,
    })

    const displaySteps = isStreaming ? liveSteps : (stepsData?.steps || [])
    const displayStatus = isStreaming ? (liveStatus || 'running') : (session?.status || 'pending')
    const displayResult = isStreaming ? liveResult : session?.result
    const displayError = isStreaming ? liveError : session?.error_message

    // SSE streaming handler
    const startStream = useCallback(async (sid: string) => {
        setSessionId(sid)
        setLiveSteps([])
        setLiveResult(null)
        setLiveError(null)
        setLiveStatus('running')
        setIsStreaming(true)

        try {
            for await (const { event, data } of api.agent.stream(sid)) {
                const d = data as Record<string, unknown>
                switch (event) {
                    case 'step_start':
                        setLiveSteps(prev => [...prev, {
                            step_number: d.step_number as number,
                            step_type: d.step_type as string,
                            tool_name: d.tool_name as string | undefined,
                            reasoning: d.reasoning as string | undefined,
                            status: 'running',
                        }])
                        break
                    case 'step_complete':
                        setLiveSteps(prev => prev.map(s =>
                            s.step_number === (d.step_number as number)
                                ? { ...s, status: d.status as string, duration_ms: d.duration_ms as number }
                                : s
                        ))
                        break
                    case 'session_done':
                        setLiveStatus(d.status as string)
                        if (d.result) setLiveResult(d.result as string)
                        if (d.error_message) setLiveError(d.error_message as string)
                        break
                    case 'error':
                        setLiveStatus('failed')
                        if (d.error_message) setLiveError(d.error_message as string)
                        break
                }
            }
        } catch {
            // Stream ended or errored — fall back to polling
        } finally {
            setIsStreaming(false)
            queryClient.invalidateQueries({ queryKey: ['agent-session', sid] })
            queryClient.invalidateQueries({ queryKey: ['agent-steps', sid] })
            queryClient.invalidateQueries({ queryKey: ['agent-sessions', projectId] })
        }
    }, [projectId, queryClient])

    // Start analysis mutation
    const analyzeMutation = useMutation({
        mutationFn: (strategy: string) =>
            api.agent.analyze(projectId, { strategy }),
        onSuccess: (data) => startStream(data.session_id),
    })

    // Ask mutation
    const askMutation = useMutation({
        mutationFn: (q: string) =>
            api.agent.ask(projectId, { query: q }),
        onSuccess: (data) => {
            setQuery('')
            startStream(data.session_id)
        },
    })

    // Run card deck mutation (unified)
    const runCardMutation = useMutation({
        mutationFn: (data: { card_deck: string; goal?: string; source_job_id?: string; output_language?: string }) =>
            api.agent.runCard(projectId, data),
        onSuccess: (data) => {
            setGenGoal('')
            setActiveGenDeck(null)
            startStream(data.session_id)
        },
    })

    // Save session as deck mutation
    const saveAsDeckMutation = useMutation({
        mutationFn: (data: { name: string }) =>
            api.agent.saveSessionAsDeck(sessionId!, data),
        onSuccess: () => {
            setShowSaveAsDeck(false)
            setSaveAsDeckName('')
            queryClient.invalidateQueries({ queryKey: ['card-decks'] })
            toast.success(t('agent.deckSaved'))
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    // Cancel mutation
    const cancelMutation = useMutation({
        mutationFn: () => api.agent.cancel(sessionId!),
    })

    const isActive = !!sessionId && (displayStatus === 'pending' || displayStatus === 'running')
    const isLoading = analyzeMutation.isPending || askMutation.isPending

    // Auto-scroll to result when complete
    useEffect(() => {
        if (displayStatus === 'success' && displayResult && resultRef.current) {
            resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
    }, [displayStatus, displayResult])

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

    const loadSession = (sid: string) => {
        if (isStreaming) return
        setSessionId(sid)
        setLiveSteps([])
        setLiveResult(null)
        setLiveError(null)
        setLiveStatus(null)
    }

    const handleCodeAnalysisCard = (panel: string) => {
        router.push(`/codesets/${projectId}/analysis?panel=${panel}`)
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                        <Bot className="h-5 w-5" />
                        {t('agent.title')}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">{t('agent.subtitle')}</p>
                </div>
                <Link href={`/codesets/${projectId}/agent/decks`}>
                    <Button variant="outline" size="sm" className="gap-2">
                        <Layers className="h-4 w-4" />
                        {t('agent.manageDecks')}
                    </Button>
                </Link>
            </div>

            {/* Strategy cards */}
            <div>
                <h3 className="mb-3 text-sm font-medium text-foreground">{t('agent.strategies')}</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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

            {/* Code Analysis cards */}
            <div>
                <h3 className="mb-3 text-sm font-medium text-foreground">{t('agent.codeAnalysis')}</h3>
                <p className="mb-3 text-xs text-muted-foreground">{t('agent.codeAnalysisDesc')}</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {CODE_ANALYSIS_CARDS.map((card) => {
                        const Icon = card.icon
                        return (
                            <button
                                key={card.id}
                                onClick={() => handleCodeAnalysisCard(card.panel)}
                                className={cn(
                                    'group relative rounded-xl border border-border/60 bg-gradient-to-br p-4 text-left transition-all hover:shadow-hf hover:border-border',
                                    card.gradient
                                )}
                            >
                                <div className={cn('mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-white shadow-sm', card.iconColor)}>
                                    <Icon className="h-4 w-4" />
                                </div>
                                <p className="text-sm font-medium text-foreground">{t(card.titleKey)}</p>
                                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{t(card.descKey)}</p>
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Custom Card Decks */}
            {customDecks.length > 0 && (
                <div>
                    <h3 className="mb-3 text-sm font-medium text-foreground">{t('agent.myDecks')}</h3>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {customDecks.map((deck) => (
                            <button
                                key={deck.slug}
                                onClick={() => runCardMutation.mutate({ card_deck: deck.slug, goal: deck.synthesis_prompt || deck.description })}
                                disabled={isLoading || isActive}
                                className={cn(
                                    'group relative rounded-xl border border-border/60 bg-gradient-to-br p-4 text-left transition-all hover:shadow-hf hover:border-border',
                                    'disabled:opacity-50 disabled:cursor-not-allowed',
                                    'from-purple-500/10 to-violet-500/10'
                                )}
                            >
                                <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-white shadow-sm text-purple-600">
                                    <Sparkles className="h-4 w-4" />
                                </div>
                                <p className="text-sm font-medium text-foreground">{deck.name}</p>
                                <p className="mt-1 text-xs text-muted-foreground leading-relaxed line-clamp-2">{deck.description}</p>
                                <Badge variant="secondary" className="mt-2 text-[10px]">
                                    {deck.execution_mode === 'freeform' ? 'Freeform' : 'Strategy'}
                                </Badge>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Generation card decks */}
            {generationDecks.length > 0 && (
                <div>
                    <h3 className="mb-3 text-sm font-medium text-foreground">{t('agent.generationCards')}</h3>
                    <p className="mb-3 text-xs text-muted-foreground">{t('agent.generationCardsDesc')}</p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {generationDecks.map((deck) => (
                            <div key={deck.slug} className="space-y-0">
                                <button
                                    onClick={() => setActiveGenDeck(activeGenDeck === deck.slug ? null : deck.slug)}
                                    disabled={isLoading || isActive}
                                    className={cn(
                                        'group relative w-full rounded-xl border border-border/60 bg-gradient-to-br p-4 text-left transition-all hover:shadow-hf hover:border-border',
                                        'disabled:opacity-50 disabled:cursor-not-allowed',
                                        'from-emerald-500/10 to-green-500/10',
                                        activeGenDeck === deck.slug && 'ring-2 ring-emerald-500/40'
                                    )}
                                >
                                    <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-white shadow-sm text-emerald-600">
                                        <Sparkles className="h-4 w-4" />
                                    </div>
                                    <p className="text-sm font-medium text-foreground">{deck.name}</p>
                                    <p className="mt-1 text-xs text-muted-foreground leading-relaxed line-clamp-2">{deck.description}</p>
                                </button>

                                {activeGenDeck === deck.slug && (
                                    <div className="mt-2 rounded-lg border border-border/60 bg-white p-3 space-y-3">
                                        <div>
                                            <label className="text-xs font-medium text-muted-foreground">{t('agent.goalLabel')}</label>
                                            <Textarea
                                                value={genGoal}
                                                onChange={(e) => setGenGoal(e.target.value)}
                                                placeholder={t('agent.goalPlaceholder')}
                                                className="mt-1 min-h-[60px]"
                                                disabled={isLoading || isActive}
                                            />
                                        </div>
                                        <div className="flex gap-2">
                                            <div className="flex-1">
                                                <label className="text-xs font-medium text-muted-foreground">{t('agent.outputLanguageLabel')}</label>
                                                <select
                                                    value={genLanguage}
                                                    onChange={(e) => setGenLanguage(e.target.value as 'zh' | 'en')}
                                                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                                                >
                                                    <option value="zh">中文</option>
                                                    <option value="en">English</option>
                                                </select>
                                            </div>
                                        </div>
                                        <Button
                                            className="w-full gap-2"
                                            disabled={!genGoal.trim() || !latestSuccessJob || isLoading || isActive}
                                            isLoading={runCardMutation.isPending}
                                            onClick={() => runCardMutation.mutate({
                                                card_deck: deck.slug,
                                                goal: genGoal.trim(),
                                                source_job_id: latestSuccessJob?.id,
                                                output_language: genLanguage,
                                            })}
                                        >
                                            <Sparkles className="h-4 w-4" />
                                            {t('agent.generateAction')}
                                        </Button>
                                        {!latestSuccessJob && (
                                            <p className="text-center text-xs text-muted-foreground">
                                                {locale === 'zh' ? '需要先完成至少一次代码分析' : 'A completed analysis job is required'}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Pinned chains from Q&A */}
            {pinnedCards.length > 0 && (
                <div>
                    <h3 className="mb-3 text-sm font-medium text-foreground flex items-center gap-2">
                        <Pin className="h-4 w-4" />
                        {t('agent.pinnedChains')}
                    </h3>
                    <p className="mb-3 text-xs text-muted-foreground">{t('agent.pinnedChainsDesc')}</p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {pinnedCards.map((card) => (
                            <div
                                key={card.id}
                                className="group relative rounded-xl border border-border/60 bg-gradient-to-br from-blue-500/5 to-purple-500/5 p-4 text-left transition-all hover:shadow-hf hover:border-border"
                            >
                                <div className="mb-2 flex items-start justify-between gap-2">
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white shadow-sm text-blue-600">
                                        <MessageSquare className="h-4 w-4" />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => removePinnedCard(card.id)}
                                        className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-muted"
                                        title={locale === 'zh' ? '移除' : 'Remove'}
                                    >
                                        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                                    </button>
                                </div>
                                <p className="text-sm font-medium text-foreground line-clamp-2">{card.question || (locale === 'zh' ? '未记录问题' : 'No question recorded')}</p>
                                <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{card.answerPreview}</p>
                                {card.chain && (
                                    <div className="mt-2 flex flex-wrap gap-1">
                                        {card.chain.steps.map((step, i) => (
                                            <Badge key={i} variant="outline" className="text-[9px] px-1.5 py-0">
                                                {step.name}
                                                {step.hitCount ? ` (${step.hitCount})` : ''}
                                            </Badge>
                                        ))}
                                    </div>
                                )}
                                <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                                    <span>{new Date(card.timestamp).toLocaleDateString()}</span>
                                    {card.sourcesCount > 0 && (
                                        <span>{card.sourcesCount} {locale === 'zh' ? '个来源' : 'sources'}</span>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => reaskPinned(card)}
                                    className="mt-2 w-full rounded-md border bg-background px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                >
                                    {locale === 'zh' ? '在问答中重新提问' : 'Re-ask in Q&A'}
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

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
                            <StatusBadge status={displayStatus} t={t} />
                            {session?.strategy && session.strategy !== 'free' && (
                                <span className="text-xs text-muted-foreground">
                                    {session.strategy.replace(/_/g, ' ')}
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
                    {displaySteps.length > 0 && (
                        <StepsList steps={displaySteps} t={t} />
                    )}

                    {/* Running indicator */}
                    {isActive && (
                        <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {t('agent.asking')}
                        </div>
                    )}

                    {/* Final report with react-markdown */}
                    {displayStatus === 'success' && displayResult && (
                        <div ref={resultRef}>
                            <h3 className="mb-3 text-sm font-medium text-foreground flex items-center gap-2">
                                <Sparkles className="h-4 w-4" />
                                {t('agent.result')}
                            </h3>
                            <Card>
                                <CardContent className="p-5">
                                    <div className="prose prose-sm max-w-none text-foreground prose-headings:text-foreground prose-strong:text-foreground prose-th:text-foreground prose-td:text-foreground prose-code:text-foreground prose-code:bg-muted/50 prose-code:rounded prose-code:px-1 prose-pre:bg-muted/50 prose-pre:text-foreground">
                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                            {displayResult}
                                        </ReactMarkdown>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}

                    {/* Artifact link + Save as Deck */}
                    {displayStatus === 'success' && (
                        <div className="flex items-center gap-2 flex-wrap">
                            {session?.artifact_id && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-2"
                                    onClick={() => router.push(`/codesets/${projectId}/studio/artifacts/${session.artifact_id}`)}
                                >
                                    <Sparkles className="h-4 w-4" />
                                    {t('agent.viewArtifact')}
                                </Button>
                            )}
                            {!showSaveAsDeck ? (
                                <Button variant="outline" size="sm" className="gap-2" onClick={() => setShowSaveAsDeck(true)}>
                                    <Layers className="h-4 w-4" />
                                    {t('agent.saveAsDeck')}
                                </Button>
                            ) : (
                                <div className="flex items-center gap-2 w-full">
                                    <input
                                        value={saveAsDeckName}
                                        onChange={e => setSaveAsDeckName(e.target.value)}
                                        placeholder={t('agent.deckName')}
                                        className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                                    />
                                    <Button size="sm" disabled={!saveAsDeckName.trim()} isLoading={saveAsDeckMutation.isPending}
                                        onClick={() => saveAsDeckMutation.mutate({ name: saveAsDeckName.trim() })}>
                                        {t('common.save')}
                                    </Button>
                                    <Button variant="ghost" size="sm" onClick={() => { setShowSaveAsDeck(false); setSaveAsDeckName('') }}>
                                        {t('common.cancel')}
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Error */}
                    {displayStatus === 'failed' && displayError && (
                        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                            {displayError}
                        </div>
                    )}
                </div>
            )}

            {/* Empty state */}
            {!sessionId && sessions.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                    <Bot className="mb-3 h-10 w-10 opacity-30" />
                    <p className="text-sm">{t('agent.noResult')}</p>
                </div>
            )}

            {/* Session history */}
            {sessions.length > 0 && (
                <div>
                    <h3 className="mb-3 text-sm font-medium text-foreground flex items-center gap-2">
                        <History className="h-4 w-4" />
                        {t('agent.history')}
                    </h3>
                    <div className="space-y-1.5">
                        {sessions.slice(0, 10).map((s) => (
                            <button
                                key={s.id}
                                onClick={() => loadSession(s.id)}
                                disabled={isStreaming}
                                className={cn(
                                    'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-muted/30',
                                    sessionId === s.id ? 'border-foreground/20 bg-muted/20' : 'border-border/50',
                                    isStreaming && 'opacity-50 cursor-not-allowed'
                                )}
                            >
                                <StatusDot status={s.status} />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-medium text-foreground">
                                        {s.strategy && s.strategy !== 'free'
                                            ? s.strategy.replace(/_/g, ' ')
                                            : s.task_type === 'ask' ? 'Free question' : s.task_type}
                                    </p>
                                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                                        <Clock className="h-3 w-3" />
                                        {new Date(s.created_at).toLocaleString()}
                                    </p>
                                </div>
                                <span className="text-xs text-muted-foreground">{s.step_count} steps</span>
                            </button>
                        ))}
                    </div>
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

function StatusDot({ status }: { status: string }) {
    return (
        <span className={cn(
            'h-2 w-2 shrink-0 rounded-full',
            status === 'success' && 'bg-green-500',
            status === 'failed' && 'bg-red-500',
            status === 'running' && 'bg-blue-500 animate-pulse',
            status === 'pending' && 'bg-gray-400',
            status === 'cancelled' && 'bg-gray-400',
        )} />
    )
}

function StepsList({ steps, t }: { steps: (AgentStep | LiveStep)[]; t: (key: string) => string }) {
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

                    const fullStep = step as AgentStep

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
                                {(step.duration_ms ?? 0) > 0 && (
                                    <span className="text-xs text-muted-foreground ml-auto mr-1">
                                        {step.duration_ms}ms
                                    </span>
                                )}
                                {expanded ? <ChevronDown className="h-3 w-3 text-muted-foreground" /> : <ChevronRight className="h-3 w-3 text-muted-foreground" />}
                            </button>
                            {expanded && (
                                <div className="border-t border-border/30 px-3 py-2 text-xs space-y-2">
                                    {(step.reasoning || fullStep.reasoning) && (
                                        <div>
                                            <span className="font-medium text-muted-foreground">{t('agent.stepReason')}:</span>
                                            <p className="mt-0.5 text-foreground whitespace-pre-wrap">{step.reasoning || fullStep.reasoning}</p>
                                        </div>
                                    )}
                                    {fullStep.tool_input && (
                                        <div>
                                            <span className="font-medium text-muted-foreground">Input:</span>
                                            <pre className="mt-0.5 overflow-x-auto rounded bg-muted/50 p-2 text-foreground">{formatJSON(fullStep.tool_input)}</pre>
                                        </div>
                                    )}
                                    {fullStep.tool_output && (
                                        <div>
                                            <span className="font-medium text-muted-foreground">Output:</span>
                                            <pre className="mt-0.5 max-h-[200px] overflow-auto rounded bg-muted/50 p-2 text-foreground">{truncateOutput(fullStep.tool_output, 2000)}</pre>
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
