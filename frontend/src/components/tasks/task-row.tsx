'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Clock, Loader2, Square, Wrench } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { type UnifiedTask } from '@/lib/tasks/types'
import { TaskKindBadge, TaskStatusBadge } from './task-badges'

function formatElapsed(ms: number): string {
    const s = Math.max(0, Math.round(ms / 1000))
    if (s < 60) return `${s}s`
    if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
    return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

// 运行中 agent session 的实时流提示（SSE）
function LiveStream({ sessionId, fallback }: { sessionId: string; fallback?: { tool?: string | null; text?: string } }) {
    const { t } = useI18n()
    const [text, setText] = useState(fallback?.text ?? '')
    const [tool, setTool] = useState<string | null>(fallback?.tool ?? null)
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
                        const chunk = typeof d === 'object' ? (d.text ?? '') : String(d)
                        setText((prev) => {
                            const combined = prev + chunk
                            return combined.length > 100 ? combined.slice(-100) : combined
                        })
                        setTool(null)
                    } else if (event === 'tool_use' && d) {
                        setTool(d.name || d.tool_name || 'tool')
                    } else if (event === 'tool_result') {
                        setTool(null)
                    }
                }
            } catch {
                /* 流结束或出错 */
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
            {tool ? (
                <span className="flex items-center gap-1">
                    <Wrench className="h-3 w-3" />
                    {t('tasks.live.calling')}{' '}
                    <code className="rounded bg-muted px-1 font-mono text-[10px]">{tool}</code>
                </span>
            ) : text ? (
                <span className="max-w-[420px] truncate italic">{text.replace(/\n/g, ' ')}</span>
            ) : (
                <span>{t('tasks.live.processing')}</span>
            )}
        </div>
    )
}

export function TaskRow({
    task,
    onStop,
    stopping,
    stopError,
    showLive = false,
}: {
    task: UnifiedTask
    /** 可观测 async mutation：resolve true = 已接受；false = 失败/不可停止（错误经 stopError 回传） */
    onStop?: (task: UnifiedTask) => void | boolean | Promise<void | boolean>
    stopping?: boolean
    /** 最近一次停止失败（按 `${kind}:${id}` 由调用方回传）；渲染行内错误 + 重试 */
    stopError?: unknown
    showLive?: boolean
}) {
    const { t } = useI18n()
    const [, force] = useState(0)
    // 行内两段确认：第一次点击只进入确认态，第二次才真正派发（防误触中断）。
    const [confirmingStop, setConfirmingStop] = useState(false)
    const isRunning = task.status === 'running' || task.status === 'pending'

    // 运行中任务每秒刷新耗时
    useEffect(() => {
        if (!isRunning || !task.createdAtMs) return
        const id = setInterval(() => force((n) => n + 1), 1000)
        return () => clearInterval(id)
    }, [isRunning, task.createdAtMs])

    const elapsed = task.createdAtMs ? formatElapsed(Date.now() - task.createdAtMs) : null
    const liveAgent = showLive && task.kind === 'agent' && task.status === 'running'
    const taskName = task.projectName || task.projectId || task.id.slice(0, 8)
    const dispatchStop = () => {
        setConfirmingStop(false)
        void onStop?.(task)
    }

    return (
        <div className="rounded-xl border border-border bg-card p-4 transition hover:border-primary/30 hover:shadow-sm">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <TaskKindBadge kind={task.kind} />
                        <TaskStatusBadge status={task.status} rawStatus={task.rawStatus} />
                        {task.detailHref ? (
                            <Link
                                href={task.detailHref}
                                className="truncate text-sm font-semibold text-foreground hover:text-primary"
                            >
                                {task.projectName || task.projectId || task.id.slice(0, 8)}
                            </Link>
                        ) : (
                            <span className="truncate text-sm font-semibold text-foreground">
                                {task.projectName || task.projectId || task.id.slice(0, 8)}
                            </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                        {elapsed && (
                            <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {elapsed}
                            </span>
                        )}
                        {typeof task.progress === 'number' && task.progress > 0 && (
                            <span>{t('tasks.meta.progress')}: {task.progress}%</span>
                        )}
                        {task.meta.map((m) => (
                            <span key={m.label}>
                                <span className="text-muted-foreground/70">{m.label}:</span> {m.value}
                            </span>
                        ))}
                        <span className="font-mono">{task.id.slice(0, 8)}</span>
                    </div>

                    {liveAgent ? (
                        <LiveStream sessionId={task.id} />
                    ) : null}

                    {stopError != null && (
                        <div role="alert" className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-xs text-destructive">{t('tasks.action.stopFailed')}</span>
                            <button
                                type="button"
                                onClick={dispatchStop}
                                disabled={stopping}
                                className="text-xs text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-400"
                            >
                                {t('tasks.action.stopRetry')}
                            </button>
                        </div>
                    )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    {task.detailHref && (
                        <Button asChild variant="outline" size="sm" className="gap-1.5">
                            <Link href={task.detailHref}>
                                {t('tasks.action.open')}
                                <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                        </Button>
                    )}
                    {task.canStop && onStop && (
                        confirmingStop ? (
                            <>
                                <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={dispatchStop}
                                    disabled={stopping}
                                    aria-busy={stopping || undefined}
                                    className="gap-1.5"
                                >
                                    {stopping ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Square className="h-3.5 w-3.5" />
                                    )}
                                    {stopping ? t('tasks.action.stopping') : t('tasks.action.stopConfirm')}
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setConfirmingStop(false)}
                                    disabled={stopping}
                                >
                                    {t('tasks.action.stopCancel')}
                                </Button>
                            </>
                        ) : (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setConfirmingStop(true)}
                                disabled={stopping}
                                aria-label={t('tasks.action.stopTask', { name: taskName })}
                                aria-busy={stopping || undefined}
                                className="gap-1.5 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            >
                                {stopping ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Square className="h-3.5 w-3.5" />
                                )}
                                {stopping ? t('tasks.action.stopping') : t('tasks.action.stop')}
                            </Button>
                        )
                    )}
                </div>
            </div>
        </div>
    )
}
