'use client'

// 单条例程详情 —— schedule + 下次触发 + 连续成败 + 历次 Run 历史（task 202606100327）。

import { use } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { api, type RoutineRun } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { statusTone, normalizeStatus } from '@/lib/tasks/types'

function fmt(s?: string): string {
    if (!s) return '—'
    const d = new Date(s)
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString()
}

export default function RoutineDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params)

    const { data: routine } = useQuery({
        queryKey: ['routine', id],
        queryFn: () => api.routines.get(id),
        refetchInterval: 15000,
    })
    const { data: runsData } = useQuery({
        queryKey: ['routine-runs', id],
        queryFn: () => api.routines.runs(id, 50),
        refetchInterval: 10000,
    })
    const runs: RoutineRun[] = runsData?.runs ?? []

    return (
        <div className="space-y-5">
            <Link href="/tasks/routines" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                <ArrowLeft className="h-4 w-4" /> 返回例程列表
            </Link>

            {routine && (
                <div>
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">{routine.name}</h1>
                    {routine.description && <p className="mt-1 text-sm text-muted-foreground">{routine.description}</p>}
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <Info label="状态" value={routine.state} />
                        <Info label="内核" value={routine.kind === 'agentic' ? 'AI' : `规则 (${routine.handler_key})`} />
                        <Info label="调度" value={`${routine.schedule_kind}:${routine.schedule_expr}`} />
                        <Info label="时区" value={routine.timezone} />
                        <Info label="下次触发" value={fmt(routine.next_run_at)} />
                        <Info label="上次运行" value={fmt(routine.last_run_at)} />
                        <Info label="连续失败" value={String(routine.consecutive_failures)} />
                        <Info label="来源" value={routine.origin} />
                    </div>
                    {routine.kind === 'agentic' && routine.prompt && (
                        <Card className="mt-3">
                            <CardContent className="py-3">
                                <div className="text-xs font-medium text-muted-foreground">指令</div>
                                <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{routine.prompt}</p>
                            </CardContent>
                        </Card>
                    )}
                </div>
            )}

            <div>
                <h2 className="mb-2 text-sm font-semibold text-foreground">运行历史</h2>
                {runs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">还没有运行记录。</p>
                ) : (
                    <div className="space-y-2">
                        {runs.map((run) => {
                            const ns = normalizeStatus(run.status)
                            return (
                                <Card key={run.id}>
                                    <CardContent className="py-3">
                                        <div className="flex items-center gap-2">
                                            <Badge className={statusTone(ns)}>{run.status}</Badge>
                                            <span className="text-xs text-muted-foreground">{run.trigger === 'manual' ? '手动' : '定时'}</span>
                                            <span className="text-xs text-muted-foreground">{fmt(run.created_at)}</span>
                                            {run.duration_ms > 0 && (
                                                <span className="text-xs text-muted-foreground">{(run.duration_ms / 1000).toFixed(1)}s</span>
                                            )}
                                            {run.session_id && (
                                                <Link href={`/tasks/agent`} className="text-xs text-primary hover:underline">查看轨迹</Link>
                                            )}
                                        </div>
                                        {run.error_message && <p className="mt-1 text-xs text-red-600">{run.error_message}</p>}
                                        {run.output_summary && (
                                            <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-muted-foreground">{run.output_summary}</p>
                                        )}
                                    </CardContent>
                                </Card>
                            )
                        })}
                    </div>
                )}
            </div>
        </div>
    )
}

function Info({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-md border bg-card px-3 py-2">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="mt-0.5 truncate text-sm font-medium text-foreground" title={value}>{value}</div>
        </div>
    )
}
