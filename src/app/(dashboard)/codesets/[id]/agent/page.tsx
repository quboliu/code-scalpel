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
import { EmptyState } from '@/components/hf/EmptyState'
import { Tag } from '@/components/hf/Tag'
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
        iconColor: 'text-blue-600',
    },
    {
        id: 'change_impact',
        icon: Shield,
        titleKey: 'agent.changeImpact' as const,
        descKey: 'agent.changeImpactDesc' as const,
        iconColor: 'text-neutral-700',
    },
    {
        id: 'onboarding',
        icon: Users,
        titleKey: 'agent.onboarding' as const,
        descKey: 'agent.onboardingDesc' as const,
        iconColor: 'text-green-600',
    },
    {
        id: 'security_scan',
        icon: Lock,
        titleKey: 'agent.securityScan' as const,
        descKey: 'agent.securityScanDesc' as const,
        iconColor: 'text-red-600',
    },
    {
        id: 'performance_audit',
        icon: Activity,
        titleKey: 'agent.performanceAudit' as const,
        descKey: 'agent.performanceAuditDesc' as const,
        iconColor: 'text-violet-600',
    },
]

const CODE_ANALYSIS_CARDS = [
    {
        id: 'overview',
        icon: Layers,
        titleKey: 'agent.card.overview' as const,
        descKey: 'agent.card.overviewDesc' as const,
        iconColor: 'text-slate-600',
        panel: 'overview' as const,
    },
    {
        id: 'deps',
        icon: GitBranch,
        titleKey: 'agent.card.deps' as const,
        descKey: 'agent.card.depsDesc' as const,
        iconColor: 'text-teal-600',
        panel: 'deps' as const,
    },
    {
        id: 'callers',
        icon: GitPullRequest,
        titleKey: 'agent.card.callers' as const,
        descKey: 'agent.card.callersDesc' as const,
        iconColor: 'text-indigo-600',
        panel: 'callers' as const,
    },
    {
        id: 'quality',
        icon: Shield,
        titleKey: 'agent.card.quality' as const,
        descKey: 'agent.card.qualityDesc' as const,
        iconColor: 'text-neutral-700',
        panel: 'quality' as const,
    },
    {
        id: 'concurrency',
        icon: Activity,
        titleKey: 'agent.card.concurrency' as const,
        descKey: 'agent.card.concurrencyDesc' as const,
        iconColor: 'text-cyan-600',
        panel: 'concurrency' as const,
    },
    {
        id: 'snapshots',
        icon: BarChart3,
        titleKey: 'agent.card.snapshots' as const,
        descKey: 'agent.card.snapshotsDesc' as const,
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
            router.push(`/codesets/${projectId}/files?qa=1`)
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
        <div className="space-y-5 pb-8">
            {/* Header */}
            <div className="flex flex-col gap-3 border-b border-black/[0.06] pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-neutral-950">
                        <Bot className="h-5 w-5 text-neutral-500" />
                        {t('agent.title')}
                    </h2>
                    <p className="mt-1 max-w-2xl text-sm leading-6 text-neutral-500">{t('agent.subtitle')}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        <Tag label={`${sessions.length} ${locale === 'zh' ? '历史会话' : 'sessions'}`} variant="neutral" />
                        {activeSessions.length > 0 ? <Tag label={`${activeSessions.length} ${locale === 'zh' ? '活跃' : 'active'}`} variant="neutral" /> : null}
                    </div>
                </div>
                <Link href={`/codesets/${projectId}/agent/decks`}>
                    <Button variant="outline" size="sm" className="gap-2 rounded-full border-black/[0.08] bg-white px-3.5 hover:bg-neutral-50">
                        <Layers className="h-4 w-4" />
                        {t('agent.manageDecks')}
                    </Button>
                </Link>
            </div>

            {/* Strategy cards */}
            <section className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold text-neutral-950">{t('agent.skills')}</h3>
                        <p className="mt-1 text-xs leading-5 text-neutral-500">{locale === 'zh' ? '选择一个内置策略立即运行，或进入配置页调整参数。' : 'Run a built-in strategy immediately, or open the config route for custom inputs.'}</p>
                    </div>
                    <Tag label={`${STRATEGIES.length} ${locale === 'zh' ? '策略' : 'strategies'}`} variant="neutral" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {STRATEGIES.map((s) => {
                        const Icon = s.icon
                        return (
                            <div key={s.id} className="group relative">
                                <button
                                    onClick={() => analyzeMutation.mutate(s.id)}
                                    disabled={false}
                                    className={cn(
                                        'group relative w-full rounded-xl border border-black/[0.07] bg-white p-4 text-left shadow-sm transition-colors hover:border-black/15 hover:bg-neutral-50',
                                        'disabled:opacity-50 disabled:cursor-not-allowed',
                                    )}
                                >
                                    <div className={cn('mb-2 flex h-8 w-8 items-center justify-center rounded-lg border border-black/[0.06] bg-neutral-50', s.iconColor)}>
                                        <Icon className="h-4 w-4" />
                                    </div>
                                    <p className="text-sm font-medium text-neutral-950">{t(s.titleKey)}</p>
                                    <p className="mt-1 text-xs leading-relaxed text-neutral-500">{t(s.descKey)}</p>
                                </button>
                                {/* Config shortcut */}
                                <button
                                    onClick={(e) => { e.stopPropagation(); router.push(`/codesets/${projectId}/agent/run/${s.id}`) }}
                                    className="absolute right-2 top-2 rounded-md p-1.5 text-neutral-400 opacity-0 transition-all hover:bg-white hover:text-neutral-950 group-hover:opacity-100"
                                    title={locale === 'zh' ? '自定义运行' : 'Customize & Run'}
                                >
                                    <Wrench className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        )
                    })}
                </div>
            </section>

            {/* Code Analysis cards */}
            <section className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold text-neutral-950">{t('agent.codeAnalysis')}</h3>
                        <p className="mt-1 text-xs leading-5 text-neutral-500">{t('agent.codeAnalysisDesc')}</p>
                    </div>
                    <Tag label={`${CODE_ANALYSIS_CARDS.length} ${locale === 'zh' ? '视图' : 'views'}`} variant="neutral" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {CODE_ANALYSIS_CARDS.map((card) => {
                        const Icon = card.icon
                        return (
                            <button
                                key={card.id}
                                onClick={() => handleCodeAnalysisCard(card.panel)}
                                className={cn(
                                    'group relative rounded-xl border border-black/[0.07] bg-white p-4 text-left shadow-sm transition-colors hover:border-black/15 hover:bg-neutral-50',
                                )}
                            >
                                <div className={cn('mb-2 flex h-8 w-8 items-center justify-center rounded-lg border border-black/[0.06] bg-neutral-50', card.iconColor)}>
                                    <Icon className="h-4 w-4" />
                                </div>
                                <p className="text-sm font-medium text-neutral-950">{t(card.titleKey)}</p>
                                <p className="mt-1 text-xs leading-relaxed text-neutral-500">{t(card.descKey)}</p>
                            </button>
                        )
                    })}
                </div>
            </section>

            {/* Pinned chains from Q&A */}
            {pinnedCards.length > 0 && (
                <section className="space-y-3">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <h3 className="flex items-center gap-2 text-sm font-semibold text-neutral-950">
                                <Pin className="h-4 w-4 text-neutral-500" />
                                {t('agent.pinnedChains')}
                            </h3>
                            <p className="mt-1 text-xs leading-5 text-neutral-500">{t('agent.pinnedChainsDesc')}</p>
                        </div>
                        <Tag label={String(pinnedCards.length)} variant="neutral" />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {pinnedCards.map((card) => (
                            <div
                                key={card.id}
                                className="group relative rounded-xl border border-black/[0.07] bg-white p-4 text-left shadow-sm transition-colors hover:border-black/15 hover:bg-neutral-50"
                            >
                                <div className="mb-2 flex items-start justify-between gap-2">
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-black/[0.06] bg-neutral-50 text-blue-600">
                                        <MessageSquare className="h-4 w-4" />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => removePinnedCard(card.id)}
                                        className="rounded p-1 text-neutral-400 opacity-0 transition-opacity hover:bg-white hover:text-neutral-950 group-hover:opacity-100"
                                        title={locale === 'zh' ? '移除' : 'Remove'}
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                                <p className="line-clamp-2 text-sm font-medium text-neutral-950">{card.question || (locale === 'zh' ? '未记录问题' : 'No question recorded')}</p>
                                <p className="mt-1 line-clamp-2 text-xs text-neutral-500">{card.answerPreview}</p>
                                {card.chain && (
                                    <div className="mt-2 flex flex-wrap gap-1">
                                        {card.chain.steps.map((step, i) => (
                                            <Badge key={i} variant="outline" className="border-black/[0.08] bg-white px-1.5 py-0 text-[9px]">
                                                {step.name}
                                                {step.hitCount ? ` (${step.hitCount})` : ''}
                                            </Badge>
                                        ))}
                                    </div>
                                )}
                                <div className="mt-2 flex items-center justify-between text-[10px] text-neutral-500">
                                    <span>{new Date(card.timestamp).toLocaleDateString()}</span>
                                    {card.sourcesCount > 0 && (
                                        <span>{card.sourcesCount} {locale === 'zh' ? '个来源' : 'sources'}</span>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => reaskPinned(card)}
                                    className="mt-2 w-full rounded-full border border-black/[0.08] bg-white px-2 py-1 text-[11px] font-medium text-neutral-500 transition-colors hover:bg-neutral-50 hover:text-neutral-950"
                                >
                                    {locale === 'zh' ? '在问答中重新提问' : 'Re-ask in Q&A'}
                                </button>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Free question —— ADR 0015 共享 Composer（@ 引用 / 命令）+ ADR 0016 跨轮记忆 */}
            <section className="rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-semibold text-neutral-950">{t('agent.freeQuestion')}</h3>
                        <p className="mt-1 text-xs leading-5 text-neutral-500">{locale === 'zh' ? '使用共享 Composer 提问，可附带 @ 引用和 / 命令。' : 'Ask with the shared Composer, including @ references and / commands.'}</p>
                    </div>
                    {askConversationId && (
                        <button
                            type="button"
                            onClick={startNewAskConversation}
                            className="shrink-0 rounded-full border border-black/[0.08] bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-500 transition-colors hover:bg-neutral-50 hover:text-neutral-950"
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
                        className="h-[44px] w-[44px] shrink-0 rounded-full"
                    >
                        {askMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                </div>
            </section>

            {/* Active sessions (parallel, independent) */}
            {activeSessions.length > 0 && (
                <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-neutral-950">{locale === 'zh' ? '运行中的会话' : 'Active sessions'}</h3>
                        <Tag label={String(activeSessions.length)} variant="neutral" />
                    </div>
                    {activeSessions.map((as) => {
                        const isRunning = as.status === 'pending' || as.status === 'running'
                        return (
                            <Card key={as.id} className={cn(
                                'border-black/[0.07] bg-white shadow-sm transition-all',
                                isRunning && 'border-blue-200',
                            )}>
                                {/* Session header — always visible */}
                                <div className="flex items-center gap-2 border-b border-black/[0.06] bg-neutral-50/70 px-4 py-2.5">
                                    {isRunning && <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 shrink-0" />}
                                    <StatusBadge status={as.status} t={t} />
                                    <span className="truncate text-xs font-medium text-neutral-950">{as.label}</span>
                                    <span className="ml-auto mr-2 text-[10px] text-neutral-500">{as.steps.length} steps</span>
                                    <button onClick={() => toggleCollapse(as.id)} className="rounded p-1 text-neutral-500 hover:bg-white hover:text-neutral-950">
                                        {as.collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                    </button>
                                    {isRunning && (
                                        <Button variant="ghost" size="sm" className="h-6 rounded-full px-2 text-xs" onClick={() => cancelSession(as.id)}>
                                            {t('agent.cancel')}
                                        </Button>
                                    )}
                                    {!isRunning && (
                                        <button onClick={() => dismissSession(as.id)} className="rounded p-1 text-neutral-400 hover:bg-white hover:text-neutral-950">
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>

                                {/* Session content — collapsible */}
                                {!as.collapsed && (
                                    <CardContent className="p-4 space-y-3">
                                        {/* Memory recall panel */}
                                        {as.memoryRecalls.length > 0 && (
                                            <div className="rounded-xl border border-black/[0.07] bg-neutral-50/70 p-3">
                                                <div className="mb-2 flex items-center gap-2 text-sm font-medium text-neutral-950">
                                                    <Sparkles className="h-4 w-4" />
                                                    <span>记忆回忆: {as.memoryRecalls.reduce((sum, r) => sum + r.count, 0)} 条相关记忆</span>
                                                </div>
                                                <div className="space-y-1">
                                                    {as.memoryRecalls.flatMap(r => r.memories).map(m => (
                                                        <div key={m.id} className="text-xs text-neutral-600">
                                                            <Badge variant="outline" className="mr-1 border-black/[0.08] bg-white px-1 py-0 text-[10px]">{m.type}</Badge>
                                                            <span className="font-medium">{m.title}</span>
                                                            <span className="ml-1 text-neutral-500">— {m.content.slice(0, 100)}{m.content.length > 100 ? '...' : ''}</span>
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
                                                className="rounded-xl border border-black/[0.07] bg-white p-4"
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
                                            <div className="rounded-xl border border-red-100 bg-red-50/70 px-4 py-3 text-xs text-red-700">
                                                {as.error}
                                            </div>
                                        )}
                                    </CardContent>
                                )}
                            </Card>
                        )
                    })}
                </section>
            )}

            {/* Empty state */}
            {activeSessions.length === 0 && sessions.length === 0 && (
                <EmptyState
                    icon={<Bot className="h-10 w-10" />}
                    title={t('agent.noResult')}
                    description={locale === 'zh' ? '选择一个策略、分析视图，或直接在 Composer 中提问。' : 'Choose a strategy, open an analysis view, or ask directly in the Composer.'}
                    className="py-10"
                />
            )}

            {/* Memory management */}
            <MemoryPanel projectId={projectId} />

            {/* Session history */}
            {sessions.length > 0 && (
                <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-neutral-950">
                            <History className="h-4 w-4 text-neutral-500" />
                            {t('agent.history')}
                        </h3>
                        <Tag label={String(Math.min(sessions.length, 10))} variant="neutral" />
                    </div>
                    <div className="space-y-1.5 rounded-xl border border-black/[0.07] bg-white p-2 shadow-sm">
                        {sessions.slice(0, 10).map((s) => (
                            <button
                                key={s.id}
                                onClick={() => loadSession(s.id)}
                                className={cn(
                                    'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-neutral-50',
                                    activeSessions.some(as => as.id === s.id) ? 'border-black/20 bg-neutral-50' : 'border-transparent',
                                )}
                            >
                                <StatusDot status={s.status} />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-medium text-neutral-950">
                                        {s.strategy && s.strategy !== 'free'
                                            ? s.strategy.replace(/_/g, ' ')
                                            : s.task_type === 'ask' ? 'Free question' : s.task_type}
                                    </p>
                                    <p className="flex items-center gap-1 text-xs text-neutral-500">
                                        <Clock className="h-3 w-3" />
                                        {new Date(s.created_at).toLocaleString()}
                                    </p>
                                </div>
                                <span className="text-xs text-neutral-500">{s.step_count} steps</span>
                            </button>
                        ))}
                    </div>
                </section>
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
            <Button variant="outline" size="sm" className="gap-2 rounded-full border-black/[0.08] bg-white hover:bg-neutral-50" onClick={() => setShow(true)}>
                <Layers className="h-4 w-4" /> {t('agent.saveAsDeck')}
            </Button>
        )
    }
    return (
        <div className="flex items-center gap-2">
            <input value={name} onChange={e => setName(e.target.value)} placeholder={t('agent.deckName')}
                className="h-7 w-40 rounded-full border border-black/[0.08] bg-white px-2.5 text-xs outline-none focus:border-black/20 focus:ring-2 focus:ring-black/5" />
            <Button size="sm" className="h-7 rounded-full text-xs" disabled={!name.trim()} isLoading={mutation.isPending}
                onClick={() => mutation.mutate({ name: name.trim() })}>{t('common.save')}</Button>
            <Button variant="ghost" size="sm" className="h-7 rounded-full text-xs" onClick={() => { setShow(false); setName('') }}>{t('common.cancel')}</Button>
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
                        <div key={step.step_number} className="rounded-lg border border-black/[0.07] bg-white">
                            <button
                                onClick={() => toggleStep(step.step_number)}
                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-neutral-50"
                            >
                                <StepIcon className={cn(
                                    'h-3.5 w-3.5 shrink-0',
                                    step.status === 'success' && 'text-green-600',
                                    step.status === 'failed' && 'text-destructive',
                                    step.status === 'running' && 'text-blue-600 animate-spin',
                                    step.status === 'pending' && 'text-neutral-400',
                                )} />
                                <span className="w-5 font-mono text-xs text-neutral-400">#{step.step_number}</span>
                                <span className="text-xs font-medium text-neutral-950">
                                    {isReason ? t('agent.stepReason') : step.tool_name || t('agent.stepAct')}
                                </span>
                                {(step.duration_ms ?? 0) > 0 && (
                                    <span className="ml-auto mr-1 text-xs text-neutral-500">
                                        {step.duration_ms}ms
                                    </span>
                                )}
                                {expanded ? <ChevronDown className="h-3 w-3 text-neutral-400" /> : <ChevronRight className="h-3 w-3 text-neutral-400" />}
                            </button>
                            {expanded && (
                                <div className="space-y-2 border-t border-black/[0.06] px-3 py-2 text-xs">
                                    {(step.reasoning || fullStep.reasoning) && (
                                        <div>
                                            <span className="font-medium text-neutral-500">{t('agent.stepReason')}:</span>
                                            <p className="mt-0.5 whitespace-pre-wrap text-neutral-950">{step.reasoning || fullStep.reasoning}</p>
                                        </div>
                                    )}
                                    {fullStep.tool_input && (
                                        <div>
                                            <span className="font-medium text-neutral-500">Input:</span>
                                            <pre className="mt-0.5 overflow-x-auto rounded bg-neutral-50 p-2 text-neutral-950">{formatJSON(fullStep.tool_input)}</pre>
                                        </div>
                                    )}
                                    {fullStep.tool_output && (
                                        <div>
                                            <span className="font-medium text-neutral-500">Output:</span>
                                            <pre className="mt-0.5 max-h-[200px] overflow-auto rounded bg-neutral-50 p-2 text-neutral-950">{truncateOutput(fullStep.tool_output, 2000)}</pre>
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
