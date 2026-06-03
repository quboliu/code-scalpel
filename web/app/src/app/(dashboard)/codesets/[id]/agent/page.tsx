'use client'

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTaskStore } from '@/stores/useTaskStore'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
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
    X,
} from 'lucide-react'
import Link from 'next/link'
import { api, AgentSession, AgentStep, Skill } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { ExecutionTimeline, MemoryPanel } from '@/components/agent'
import { Composer, type ComposerCommand, type ComposerReference } from '@/components/composer'
import { buildCodeRegistry } from './codeRegistry'
import type { AgentStreamState, LiveStep as AgentLiveStep, ToolUseEventData, ToolResultEventData, ContextCompactEventData, MemoryRecallEventData, AgentNode as AgentNodeType } from '@/lib/types/agent'
import { initialStreamState } from '@/lib/types/agent'

// ADR 0016 §五：自由提问会话身份必须是真 UUID（仿 Draw 的 makeConversationId）。
// 统一循环以 conversation_id 为记忆键，后端 uuid.Parse 失败则记忆永不开启。优先用
// crypto.randomUUID()，老环境回落手写 v4。
function makeConversationId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID()
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        const v = c === 'x' ? r : (r & 0x3) | 0x8
        return v.toString(16)
    })
}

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

    // Multi-session support: each running/completed session is independent
    interface ActiveSessionState {
        id: string
        label: string
        steps: LiveStep[]
        result: string | null
        status: string
        error: string | null
        artifactId: string | null
        collapsed: boolean
        // Native tool_use mode fields
        textDelta: string
        thinkingDelta: string
        toolUses: Map<string, ToolUseEventData>
        toolResults: Map<string, ToolResultEventData>
        agents: AgentNodeType[]
        compactEvents: ContextCompactEventData[]
        toolUseSummaries: string[]
        maxTokensRecoveryCount: number
        memoryRecalls: MemoryRecallEventData[]
    }
    const [activeSessions, setActiveSessions] = useState<ActiveSessionState[]>([])
    const [query, setQuery] = useState('')

    // ── ADR 0015 切片 4：code-agent 共享 Composer 状态（结构化 @ 引用 + arm 的 / 命令） ──
    const [references, setReferences] = useState<ComposerReference[]>([])
    const [command, setCommand] = useState<ComposerCommand | null>(null)

    // ── ADR 0016 §五：自由提问跨轮记忆 ──
    // 客户端 mint 的真 UUID 作为「自由提问」会话身份（仿 Draw 的 makeConversationId）。
    // 首次提问时懒 mint，同一会话多轮复用 → 后端据此加载/持久化跨轮记忆；用户点「新会话」
    // 清空它，下次提问换新 UUID。缺省（从未 mint）则不携带 → 后端单轮（零回归）。
    const [askConversationId, setAskConversationId] = useState<string | null>(null)

    // 当前 codeset 名称（用于自动包含的 @codeset 默认引用 label）。
    const { data: currentProject } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
        enabled: !!projectId,
    })

    // 本页天然 scoped 到某个 codeset（[id]）——把它作为隐式默认的 @codeset 引用
    // 自动塞进托盘（ADR 0015 §三 第 3 点）。用户可在托盘里删除，亦可再 @ 别的 codeset。
    useEffect(() => {
        if (!projectId) return
        setReferences((prev) => {
            if (prev.some((r) => r.kind === 'codeset' && r.id === projectId)) return prev
            const label = currentProject?.name || projectId.slice(0, 8)
            return [{ kind: 'codeset', id: projectId, label }, ...prev]
        })
    }, [projectId, currentProject?.name])

    // Global task store for cross-page persistence
    const registerAgentTask = useTaskStore(s => s.registerAgentTask)
    const updateAgentTask = useTaskStore(s => s.updateAgentTask)
    const connectAgentStream = useTaskStore(s => s.connectAgentStream)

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
        if (card.question) {
            router.push(`/codesets/${projectId}/qa`)
        }
    }

    // Card decks
    const { data: cardDecksData } = useQuery({
        queryKey: ['skills'],
        queryFn: () => api.agent.listSkills(),
    })
    const cardDecks = cardDecksData?.skills || []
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

    // Multi-session SSE streaming: each session manages its own stream independently
    const startStream = useCallback(async (sid: string, label: string) => {
        // Register in global task store for cross-page persistence and monitoring
        const taskId = `agent-${sid}`
        registerAgentTask(taskId, {
            type: 'ask',
            projectId,
            sessionId: sid,
            label,
        })
        connectAgentStream(taskId)

        // Add new active session (local state for this page's detailed view)
        setActiveSessions(prev => [{
            id: sid, label, steps: [], result: null, status: 'running', error: null, artifactId: null, collapsed: false,
            textDelta: '', thinkingDelta: '', toolUses: new Map(), toolResults: new Map(), agents: [], compactEvents: [],
            toolUseSummaries: [], maxTokensRecoveryCount: 0, memoryRecalls: [],
        }, ...prev])

        const updateSession = (id: string, updates: Partial<ActiveSessionState>) => {
            setActiveSessions(prev => prev.map(s => s.id === id ? { ...s, ...updates } : s))
        }

        try {
            for await (const { event, data } of api.agent.stream(sid)) {
                const d = data as Record<string, unknown>
                switch (event) {
                    case 'step_start':
                        setActiveSessions(prev => prev.map(s => s.id === sid ? {
                            ...s, steps: [...s.steps, {
                                step_number: d.step_number as number,
                                step_type: d.step_type as string,
                                tool_name: d.tool_name as string | undefined,
                                reasoning: d.reasoning as string | undefined,
                                status: 'running',
                            }],
                        } : s))
                        break
                    case 'step_complete':
                        setActiveSessions(prev => prev.map(s => s.id === sid ? {
                            ...s, steps: s.steps.map(st =>
                                st.step_number === (d.step_number as number)
                                    ? { ...st, status: d.status as string, duration_ms: d.duration_ms as number }
                                    : st
                            ),
                        } : s))
                        break
                    case 'session_done':
                        updateSession(sid, {
                            status: d.status as string,
                            result: (d.result as string) || null,
                            error: (d.error_message as string) || null,
                        })
                        break
                    case 'error':
                        updateSession(sid, { status: 'failed', error: (d.error_message as string) || null })
                        break
                    // --- Native tool_use mode events ---
                    case 'tool_use':
                        setActiveSessions(prev => prev.map(s => {
                            if (s.id !== sid) return s
                            const newToolUses = new Map(s.toolUses)
                            newToolUses.set(d.tool_use_id as string, d as unknown as ToolUseEventData)
                            const newStep: LiveStep = {
                                step_number: s.steps.length + 1,
                                step_type: 'act',
                                tool_name: d.tool_name as string,
                                status: 'running',
                            }
                            return { ...s, toolUses: newToolUses, steps: [...s.steps, newStep] }
                        }))
                        break
                    case 'tool_result':
                        setActiveSessions(prev => prev.map(s => {
                            if (s.id !== sid) return s
                            const newResults = new Map(s.toolResults)
                            newResults.set(d.tool_use_id as string, d as unknown as ToolResultEventData)
                            const toolUse = s.toolUses.get(d.tool_use_id as string)
                            const toolName = toolUse?.tool_name
                            return {
                                ...s,
                                toolResults: newResults,
                                steps: s.steps.map(st =>
                                    st.tool_name === toolName && st.status === 'running'
                                        ? { ...st, status: (d.is_error as boolean) ? 'failed' : 'success', duration_ms: d.duration_ms as number }
                                        : st
                                ),
                            }
                        }))
                        break
                    case 'text_delta':
                        setActiveSessions(prev => prev.map(s =>
                            s.id === sid ? { ...s, textDelta: s.textDelta + ((d.text as string) || '') } : s
                        ))
                        break
                    case 'agent_spawn':
                        setActiveSessions(prev => prev.map(s => {
                            if (s.id !== sid) return s
                            const newAgent: AgentNodeType = {
                                id: d.child_id as string, parentId: d.parent_id as string,
                                sessionId: '', status: 'running', prompt: d.prompt as string,
                                children: [], steps: [],
                            }
                            return { ...s, agents: [...s.agents, newAgent] }
                        }))
                        break
                    case 'agent_done':
                        setActiveSessions(prev => prev.map(s => {
                            if (s.id !== sid) return s
                            return {
                                ...s,
                                agents: s.agents.map(a =>
                                    a.id === (d.agent_id as string)
                                        ? { ...a, status: (d.status as string) === 'done' ? 'done' as const : 'failed' as const, result: d.result as string }
                                        : a
                                ),
                            }
                        }))
                        break
                    case 'context_compact':
                        setActiveSessions(prev => prev.map(s =>
                            s.id === sid ? { ...s, compactEvents: [...s.compactEvents, d as unknown as ContextCompactEventData] } : s
                        ))
                        break
                    case 'memory_recall':
                        setActiveSessions(prev => prev.map(s =>
                            s.id === sid ? { ...s, memoryRecalls: [...s.memoryRecalls, d as unknown as MemoryRecallEventData] } : s
                        ))
                        break
                }
            }
        } catch { /* stream ended */ } finally {
            // Fetch final session state (for artifact_id)
            try {
                const sess = await api.agent.getSession(sid)
                updateSession(sid, { artifactId: sess.artifact_id || null })
            } catch { /* ignore */ }
            queryClient.invalidateQueries({ queryKey: ['agent-sessions', projectId] })
        }
    }, [projectId, queryClient])

    // Start analysis mutation (no longer blocks other sessions)
    const analyzeMutation = useMutation({
        mutationFn: (strategy: string) =>
            api.agent.analyze(projectId, { strategy }),
        onSuccess: (data, strategy) => startStream(data.session_id, strategy.replace(/_/g, ' ')),
    })

    // Ask mutation — ADR 0015 切片 4：携带结构化 @ 引用 + arm 的 / 命令。
    // ADR 0016 §五：携带客户端 mint 的 conversationId（同一会话复用）开启跨轮记忆。
    const askMutation = useMutation({
        mutationFn: (vars: { q: string; references?: ComposerReference[]; command?: ComposerCommand; conversationId: string }) =>
            api.agent.ask(projectId, {
                query: vars.q,
                references: vars.references,
                command: vars.command,
                conversationId: vars.conversationId,
            }),
        onSuccess: (data, vars) => {
            const label = vars.q.trim().slice(0, 30) || 'Free question'
            startStream(data.session_id, label)
        },
    })

    // Run card deck mutation (unified)
    const runSkillMutation = useMutation({
        mutationFn: (data: { skill: string; goal?: string; source_job_id?: string; output_language?: string }) =>
            api.agent.runSkill(projectId, data),
        onSuccess: (data) => {
            startStream(data.session_id, data.skill || 'Card Deck')
        },
    })

    // Cancel a specific session
    const cancelTaskGlobal = useTaskStore(s => s.cancelTask)
    const cancelSession = (sid: string) => {
        api.agent.cancel(sid).then(() => {
            setActiveSessions(prev => prev.map(s => s.id === sid ? { ...s, status: 'cancelled' } : s))
            cancelTaskGlobal(`agent-${sid}`)
        })
    }

    // Toggle collapse for a session
    const toggleCollapse = (sid: string) => {
        setActiveSessions(prev => prev.map(s => s.id === sid ? { ...s, collapsed: !s.collapsed } : s))
    }

    // Dismiss a completed session
    const dismissSession = (sid: string) => {
        setActiveSessions(prev => prev.filter(s => s.id !== sid))
    }

    // No single-session auto-scroll needed — each session card is independent

    // 新会话：清空当前会话身份，下次提问换新 UUID（开启全新记忆线程）。
    const startNewAskConversation = useCallback(() => {
        setAskConversationId(null)
    }, [])

    const handleAsk = useCallback(() => {
        const trimmed = query.trim()
        if (!trimmed || askMutation.isPending) return
        // 懒 mint：首次提问生成真 UUID 并持有；同一会话后续多轮复用。
        const convId = askConversationId ?? makeConversationId()
        if (!askConversationId) setAskConversationId(convId)
        askMutation.mutate({
            q: trimmed,
            references: references.length ? references : undefined,
            command: command ?? undefined,
            conversationId: convId,
        })
        setQuery('')
        // 引用 / 命令是「本轮一次性」语义：发完即清。随后 effect 会重新补回默认 @codeset。
        setReferences([])
        setCommand(null)
    }, [query, references, command, askMutation, askConversationId])

    // ADR 0015：code-agent 表面注册表（codeset / diagram_set + 内置 /clear + code skill）。
    const codeRegistry = useMemo(
        () =>
            buildCodeRegistry({
                projectId,
                labels: {
                    codeset: t('composer.kind.codeset'),
                    diagramSet: t('composer.kind.diagram_set'),
                    symbol: t('composer.kind.symbol'),
                    file: t('composer.kind.file'),
                    cmdClear: t('agent.cmd.clear'),
                },
                // /clear 内置转控：选中即执行（清空当前活动会话），返回 true 表示已消费、不落 chip。
                onClear: () => {
                    setActiveSessions([])
                    return true
                },
            }),
        [t, projectId],
    )

    const loadSession = (sid: string) => {
        // Load a historical session into active sessions if not already there
        if (activeSessions.some(s => s.id === sid)) return
        api.agent.getSession(sid).then(sess => {
            api.agent.getSteps(sid).then(stepsData => {
                setActiveSessions(prev => [{
                    id: sid,
                    label: sess.strategy?.replace(/_/g, ' ') || sess.task_type,
                    steps: (stepsData.steps || []).map(st => ({
                        step_number: st.step_number,
                        step_type: st.step_type,
                        tool_name: st.tool_name,
                        reasoning: st.reasoning,
                        status: st.status,
                        duration_ms: st.duration_ms,
                    })),
                    result: sess.result || null,
                    status: sess.status,
                    error: sess.error_message || null,
                    artifactId: sess.artifact_id || null,
                    collapsed: false,
                    textDelta: '',
                    thinkingDelta: '',
                    toolUses: new Map(),
                    toolResults: new Map(),
                    agents: [],
                    compactEvents: [],
                    toolUseSummaries: [],
                    maxTokensRecoveryCount: 0,
                    memoryRecalls: [],
                }, ...prev])
            })
        })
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
                <h3 className="mb-3 text-sm font-medium text-foreground">{t('agent.skills')}</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {STRATEGIES.map((s) => {
                        const Icon = s.icon
                        return (
                            <div key={s.id} className="group relative">
                                <button
                                    onClick={() => analyzeMutation.mutate(s.id)}
                                    disabled={false}
                                    className={cn(
                                        'group relative w-full rounded-xl border border-border/60 bg-gradient-to-br p-4 text-left transition-all hover:shadow-hf hover:border-border',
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
                                {/* Config shortcut */}
                                <button
                                    onClick={(e) => { e.stopPropagation(); router.push(`/codesets/${projectId}/agent/run/${s.id}`) }}
                                    className="absolute top-2 right-2 p-1.5 rounded-md opacity-0 group-hover:opacity-100 hover:bg-white/80 transition-all text-muted-foreground hover:text-foreground"
                                    title={locale === 'zh' ? '自定义运行' : 'Customize & Run'}
                                >
                                    <Wrench className="h-3.5 w-3.5" />
                                </button>
                            </div>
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

            {/* Free question —— ADR 0015 共享 Composer（@ 引用 / 命令）+ ADR 0016 跨轮记忆 */}
            <div>
                <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-medium text-foreground">{t('agent.freeQuestion')}</h3>
                    {askConversationId && (
                        <button
                            type="button"
                            onClick={startNewAskConversation}
                            className="text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                            title={locale === 'zh' ? '开启全新会话（清空跨轮记忆上下文）' : 'Start a fresh conversation (clears cross-turn memory)'}
                        >
                            {locale === 'zh' ? '＋ 新会话' : '＋ New conversation'}
                        </button>
                    )}
                </div>
                <div className="flex items-end gap-2">
                    <div className="flex-1">
                        <Composer
                            registry={codeRegistry}
                            value={query}
                            references={references}
                            command={command}
                            onChange={setQuery}
                            onReferencesChange={setReferences}
                            onCommandChange={setCommand}
                            onSubmit={handleAsk}
                            placeholder={t('agent.freeQuestionPlaceholder')}
                        />
                    </div>
                    <Button
                        onClick={handleAsk}
                        disabled={!query.trim()}
                        size="icon"
                        className="h-[44px] w-[44px] shrink-0"
                    >
                        {askMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                </div>
            </div>

            {/* Active sessions (parallel, independent) */}
            {activeSessions.length > 0 && (
                <div className="space-y-3">
                    {activeSessions.map((as) => {
                        const isRunning = as.status === 'pending' || as.status === 'running'
                        return (
                            <Card key={as.id} className={cn(
                                'transition-all',
                                isRunning && 'border-blue-300/50 shadow-sm',
                            )}>
                                {/* Session header — always visible */}
                                <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border/30">
                                    {isRunning && <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 shrink-0" />}
                                    <StatusBadge status={as.status} t={t} />
                                    <span className="text-xs font-medium text-foreground truncate">{as.label}</span>
                                    <span className="text-[10px] text-muted-foreground ml-auto mr-2">{as.steps.length} steps</span>
                                    <button onClick={() => toggleCollapse(as.id)} className="p-1 hover:bg-muted rounded">
                                        {as.collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                    </button>
                                    {isRunning && (
                                        <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => cancelSession(as.id)}>
                                            {t('agent.cancel')}
                                        </Button>
                                    )}
                                    {!isRunning && (
                                        <button onClick={() => dismissSession(as.id)} className="p-1 hover:bg-muted rounded text-muted-foreground">
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>

                                {/* Session content — collapsible */}
                                {!as.collapsed && (
                                    <CardContent className="p-4 space-y-3">
                                        {/* Memory recall panel */}
                                        {as.memoryRecalls.length > 0 && (
                                            <div className="rounded-lg border border-purple-200 bg-purple-50/50 p-3">
                                                <div className="flex items-center gap-2 text-sm font-medium text-purple-700 mb-2">
                                                    <Sparkles className="h-4 w-4" />
                                                    <span>记忆回忆: {as.memoryRecalls.reduce((sum, r) => sum + r.count, 0)} 条相关记忆</span>
                                                </div>
                                                <div className="space-y-1">
                                                    {as.memoryRecalls.flatMap(r => r.memories).map(m => (
                                                        <div key={m.id} className="text-xs text-purple-600">
                                                            <Badge variant="outline" className="mr-1 text-[10px] px-1 py-0">{m.type}</Badge>
                                                            <span className="font-medium">{m.title}</span>
                                                            <span className="text-muted-foreground ml-1">— {m.content.slice(0, 100)}{m.content.length > 100 ? '...' : ''}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* Unified execution timeline (supports both Planner and native tool_use modes) */}
                                        {(as.steps.length > 0 || as.textDelta || as.agents.length > 0) && (
                                            <ExecutionTimeline state={{
                                                status: isRunning ? 'running' : as.status === 'success' ? 'done' : 'failed',
                                                steps: as.steps,
                                                messages: [],
                                                toolUses: as.toolUses,
                                                toolResults: as.toolResults,
                                                textDelta: as.textDelta,
                                                thinkingDelta: as.thinkingDelta ?? '',
                                                agents: as.agents,
                                                compactEvents: as.compactEvents,
                                                toolUseSummaries: as.toolUseSummaries ?? [],
                                                maxTokensRecoveryCount: as.maxTokensRecoveryCount ?? 0,
                                                memoryRecalls: as.memoryRecalls ?? [],
                                                result: as.result,
                                                error: as.error,
                                                artifactId: as.artifactId,
                                            }} />
                                        )}

                                        {/* Result */}
                                        {as.status === 'success' && as.result && !as.textDelta && (
                                            <MarkdownView
                                                markdown={as.result}
                                                compact
                                                className="rounded-lg border bg-white p-4"
                                            />
                                        )}

                                        {/* Artifact link + Save as Deck */}
                                        {as.status === 'success' && (
                                            <div className="flex items-center gap-2 flex-wrap">
                                                {as.artifactId && (
                                                    <Button variant="outline" size="sm" className="gap-2"
                                                        onClick={() => router.push(`/codesets/${projectId}/artifacts/${as.artifactId}`)}>
                                                        <Sparkles className="h-4 w-4" /> {t('agent.viewArtifact')}
                                                    </Button>
                                                )}
                                                <SaveAsDeckButton sessionId={as.id} t={t} queryClient={queryClient} />
                                            </div>
                                        )}

                                        {/* Error */}
                                        {as.status === 'failed' && as.error && (
                                            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs text-destructive">
                                                {as.error}
                                            </div>
                                        )}
                                    </CardContent>
                                )}
                            </Card>
                        )
                    })}
                </div>
            )}

            {/* Empty state */}
            {activeSessions.length === 0 && sessions.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                    <Bot className="mb-3 h-10 w-10 opacity-30" />
                    <p className="text-sm">{t('agent.noResult')}</p>
                </div>
            )}

            {/* Memory management */}
            <MemoryPanel projectId={projectId} />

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
                                className={cn(
                                    'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-muted/30',
                                    activeSessions.some(as => as.id === s.id) ? 'border-foreground/20 bg-muted/20' : 'border-border/50',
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

function SaveAsDeckButton({ sessionId, t, queryClient }: { sessionId: string; t: (key: string) => string; queryClient: ReturnType<typeof useQueryClient> }) {
    const [show, setShow] = useState(false)
    const [name, setName] = useState('')
    const mutation = useMutation({
        mutationFn: (data: { name: string }) => api.agent.saveSessionAsSkill(sessionId, data),
        onSuccess: () => { setShow(false); setName(''); queryClient.invalidateQueries({ queryKey: ['skills'] }); toast.success(t('agent.deckSaved')) },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    if (!show) {
        return (
            <Button variant="outline" size="sm" className="gap-2" onClick={() => setShow(true)}>
                <Layers className="h-4 w-4" /> {t('agent.saveAsDeck')}
            </Button>
        )
    }
    return (
        <div className="flex items-center gap-2">
            <input value={name} onChange={e => setName(e.target.value)} placeholder={t('agent.deckName')}
                className="rounded-md border border-input bg-background px-2 py-1 text-xs w-40" />
            <Button size="sm" className="h-7 text-xs" disabled={!name.trim()} isLoading={mutation.isPending}
                onClick={() => mutation.mutate({ name: name.trim() })}>{t('common.save')}</Button>
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => { setShow(false); setName('') }}>{t('common.cancel')}</Button>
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
