'use client'

import { useEffect, useRef, useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Bot, Clock, Loader2, MessageSquare, Pause, Sparkles, Square, Wrench, Zap, GitBranch } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { api, type AgentSession } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { useTaskStore, type TaskEntry } from '@/stores/useTaskStore'

const TASK_TYPE_META: Record<string, { label: string; icon: typeof Bot; color: string }> = {
    advisor: { label: '助手对话', icon: Sparkles, color: 'text-violet-600 bg-violet-50' },
    skill: { label: '技能执行', icon: Zap, color: 'text-amber-600 bg-amber-50' },
    ask: { label: '自由提问', icon: Bot, color: 'text-blue-600 bg-blue-50' },
    analyze: { label: '分析策略', icon: GitBranch, color: 'text-emerald-600 bg-emerald-50' },
    card: { label: '工作流', icon: GitBranch, color: 'text-indigo-600 bg-indigo-50' },
    qa: { label: '智能问答', icon: MessageSquare, color: 'text-cyan-600 bg-cyan-50' },
}

export default function ActiveTasksPage() {
    const { t, locale } = useI18n()
    const queryClient = useQueryClient()

    // Backend agent sessions
    const { data, isLoading } = useQuery({
        queryKey: ['active-sessions'],
        queryFn: () => api.agent.listActiveSessions(),
        refetchInterval: 3000,
    })
    const backendSessions = data?.sessions ?? []

    // Frontend-tracked tasks from global store
    const storeTasks = useTaskStore(s => s.tasks)
    const cancelStoreTask = useTaskStore(s => s.cancelTask)
    const activeFrontendTasks = useMemo(() => {
        return Object.values(storeTasks).filter(t => t.status === 'running')
    }, [storeTasks])

    // Merge: backend sessions + frontend-only tasks (e.g., QA tasks not tracked by backend)
    const backendSessionIds = new Set(backendSessions.map(s => s.id))
    const frontendOnlyTasks = activeFrontendTasks.filter(t => {
        // QA tasks are never in backend sessions
        if (t.type === 'qa') return true
        // Agent tasks might already be in backend list
        return t.sessionId ? !backendSessionIds.has(t.sessionId) : true
    })

    const cancelMutation = useMutation({
        mutationFn: (sessionId: string) => api.agent.cancel(sessionId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['active-sessions'] })
        },
    })

    const totalCount = backendSessions.length + frontendOnlyTasks.length

    return (
        <div className="space-y-6">
            <p className="text-xs text-muted-foreground">
                当前正在运行的所有任务。导航到其他页面不会中断任务执行，可在此监控进度或手动停止。
            </p>

            {isLoading ? (
                <div className="space-y-3">
                    {Array.from({ length: 2 }).map((_, i) => (
                        <div key={i} className="h-24 rounded-xl bg-muted/50 animate-pulse" />
                    ))}
                </div>
            ) : totalCount === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-500 mb-4">
                        <Pause className="h-7 w-7" />
                    </div>
                    <h2 className="text-lg font-semibold text-foreground">没有进行中的任务</h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                        所有任务已完成。新的任务启动后将在此显示。
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    {/* Frontend-only tasks (QA, etc.) */}
                    {frontendOnlyTasks.map((task) => (
                        <FrontendTaskCard
                            key={task.id}
                            task={task}
                            onCancel={() => cancelStoreTask(task.id)}
                        />
                    ))}

                    {/* Backend agent sessions */}
                    {backendSessions.map((session) => (
                        <ActiveSessionCard
                            key={session.id}
                            session={session}
                            locale={locale}
                            onCancel={() => {
                                cancelMutation.mutate(session.id)
                                // Also cancel in store if tracked there
                                cancelStoreTask(`agent-${session.id}`)
                            }}
                            isCancelling={cancelMutation.isPending}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}

function FrontendTaskCard({ task, onCancel }: {
    task: TaskEntry
    onCancel: () => void
}) {
    const meta = TASK_TYPE_META[task.type] || TASK_TYPE_META.ask
    const Icon = meta.icon
    const elapsed = Math.round((Date.now() - task.createdAt) / 1000)

    // Re-render every second for elapsed time
    const [, setTick] = useState(0)
    useEffect(() => {
        if (task.status !== 'running') return
        const timer = setInterval(() => setTick(t => t + 1), 1000)
        return () => clearInterval(timer)
    }, [task.status])

    return (
        <Card>
            <CardContent className="p-4">
                <div className="flex items-start gap-4">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.color}`}>
                        <Icon className="h-5 w-5" />
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-foreground">{meta.label}</span>
                            <Badge className="text-[10px] bg-cyan-100 text-cyan-700">运行中</Badge>
                        </div>

                        <div className="text-xs text-muted-foreground truncate max-w-[500px]">
                            {task.label}
                        </div>

                        <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
                            <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {elapsed < 60 ? `${elapsed}s` : `${Math.floor(elapsed / 60)}m ${elapsed % 60}s`}
                            </span>
                            {(task.stepCount ?? 0) > 0 && (
                                <span className="flex items-center gap-1">
                                    <Wrench className="h-3 w-3" />
                                    {task.stepCount} 步
                                </span>
                            )}
                            {task.projectId && (
                                <span className="truncate max-w-[200px]">
                                    项目: {task.projectId.substring(0, 8)}...
                                </span>
                            )}
                        </div>

                        {/* Live streaming indicator */}
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Loader2 className="h-3 w-3 animate-spin text-cyan-500" />
                            {task.currentTool ? (
                                <span className="flex items-center gap-1">
                                    <Wrench className="h-3 w-3" />
                                    调用 <code className="font-mono text-[10px] bg-muted px-1 rounded">{task.currentTool}</code>
                                </span>
                            ) : task.lastStreamText ? (
                                <span className="truncate max-w-[400px] italic">
                                    {task.lastStreamText.replace(/\n/g, ' ')}
                                </span>
                            ) : (
                                <span>正在处理...</span>
                            )}
                        </div>
                    </div>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onCancel}
                        className="shrink-0 gap-1.5 text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/30"
                    >
                        <Square className="h-3.5 w-3.5" />
                        停止
                    </Button>
                </div>
            </CardContent>
        </Card>
    )
}

function ActiveSessionCard({ session, locale, onCancel, isCancelling }: {
    session: AgentSession
    locale: 'en' | 'zh'
    onCancel: () => void
    isCancelling: boolean
}) {
    const meta = TASK_TYPE_META[session.task_type] || TASK_TYPE_META.ask
    const Icon = meta.icon
    const isRunning = session.status === 'running'
    const elapsed = Math.round((Date.now() - new Date(session.created_at).getTime()) / 1000)

    return (
        <Card>
            <CardContent className="p-4">
                <div className="flex items-start gap-4">
                    {/* Icon */}
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.color}`}>
                        <Icon className="h-5 w-5" />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-foreground">{meta.label}</span>
                            {session.strategy && session.strategy !== 'free' && (
                                <Badge variant="outline" className="text-[10px]">{session.strategy}</Badge>
                            )}
                            <Badge
                                className={`text-[10px] ${
                                    isRunning ? 'bg-cyan-100 text-cyan-700' : 'bg-amber-100 text-amber-700'
                                }`}
                            >
                                {isRunning ? '运行中' : '等待中'}
                            </Badge>
                        </div>

                        {/* Progress info */}
                        <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
                            <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {elapsed < 60 ? `${elapsed}s` : `${Math.floor(elapsed / 60)}m ${elapsed % 60}s`}
                            </span>
                            {session.step_count > 0 && (
                                <span className="flex items-center gap-1">
                                    <Wrench className="h-3 w-3" />
                                    {session.step_count} 步
                                </span>
                            )}
                            {session.project_id && (
                                <span className="truncate max-w-[200px]">
                                    项目: {session.project_id.substring(0, 8)}...
                                </span>
                            )}
                            <span>ID: {session.id.substring(0, 8)}...</span>
                        </div>

                        {/* Live streaming indicator */}
                        {isRunning && (
                            <LiveStreamIndicator sessionId={session.id} />
                        )}
                    </div>

                    {/* Cancel button */}
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onCancel}
                        disabled={isCancelling}
                        className="shrink-0 gap-1.5 text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/30"
                    >
                        <Square className="h-3.5 w-3.5" />
                        停止
                    </Button>
                </div>
            </CardContent>
        </Card>
    )
}

function LiveStreamIndicator({ sessionId }: { sessionId: string }) {
    const [lastText, setLastText] = useState('')
    const [toolName, setToolName] = useState<string | null>(null)
    const abortRef = useRef<AbortController | null>(null)

    useEffect(() => {
        const ctrl = new AbortController()
        abortRef.current = ctrl

        ;(async () => {
            try {
                for await (const { event, data } of api.agent.stream(sessionId)) {
                    if (ctrl.signal.aborted) break
                    const d = data as Record<string, any> | null
                    if (event === 'text_delta' && d) {
                        const text = typeof d === 'object' ? (d.text ?? '') : String(d)
                        setLastText((prev) => {
                            const combined = prev + text
                            return combined.length > 100 ? combined.slice(-100) : combined
                        })
                        setToolName(null)
                    } else if (event === 'tool_use' && d) {
                        setToolName(d.name || d.tool_name || 'tool')
                    } else if (event === 'tool_result') {
                        setToolName(null)
                    }
                }
            } catch {
                // Stream ended or errored
            }
        })()

        return () => {
            ctrl.abort()
            abortRef.current = null
        }
    }, [sessionId])

    return (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin text-cyan-500" />
            {toolName ? (
                <span className="flex items-center gap-1">
                    <Wrench className="h-3 w-3" />
                    调用 <code className="font-mono text-[10px] bg-muted px-1 rounded">{toolName}</code>
                </span>
            ) : lastText ? (
                <span className="truncate max-w-[400px] italic">
                    {lastText.replace(/\n/g, ' ')}
                </span>
            ) : (
                <span>正在处理...</span>
            )}
        </div>
    )
}
