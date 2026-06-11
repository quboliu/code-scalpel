'use client'

// 定时例程（Routine）管理页 —— task 202606100327, ADR 0017。
// 「监控任务那里」的管理入口：列出我的例程、手动新建、启停/触发/删除/查看详情。
// 也是「用户手动建」那条 origin 的入口（不一定走 Cody）。

import { useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Play, Pause, Trash2, Zap, AlertTriangle, GitFork } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Routine, type RoutineCreateBody, type RoutineHandlerSpec } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuthStore } from '@/stores/useAuthStore'

const ORIGIN_LABEL: Record<string, string> = { system: '预制', user: '我建', cody: 'Cody' }
const ORIGIN_TONE: Record<string, string> = {
    system: 'bg-amber-100 text-amber-700',
    user: 'bg-sky-100 text-sky-700',
    cody: 'bg-fuchsia-100 text-fuchsia-700',
}
const STATE_TONE: Record<string, string> = {
    enabled: 'bg-emerald-100 text-emerald-700',
    paused: 'bg-slate-200 text-slate-700',
    completed: 'bg-slate-100 text-slate-500',
}

function fmtNext(s?: string): string {
    if (!s) return '—'
    const d = new Date(s)
    if (Number.isNaN(d.getTime())) return '—'
    return d.toLocaleString()
}

export default function RoutinesPage() {
    const qc = useQueryClient()
    const currentUserId = useAuthStore((s) => s.user?.id)
    const [showCreate, setShowCreate] = useState(false)

    const { data, isLoading } = useQuery({
        queryKey: ['routines'],
        queryFn: () => api.routines.list(),
        refetchInterval: 15000,
    })
    const routines = data?.routines ?? []
    const active = routines.filter((r) => r.state === 'enabled').length
    const failing = routines.filter((r) => r.consecutive_failures > 0).length

    const invalidate = () => qc.invalidateQueries({ queryKey: ['routines'] })

    const setState = useMutation({
        mutationFn: ({ id, state }: { id: string; state: 'enabled' | 'paused' }) =>
            api.routines.update(id, { state }),
        onSuccess: invalidate,
    })
    const trigger = useMutation({
        mutationFn: (id: string) => api.routines.trigger(id),
    })
    const remove = useMutation({
        mutationFn: (id: string) => api.routines.remove(id),
        onSuccess: invalidate,
    })
    const fork = useMutation({
        mutationFn: (routine: Routine) => api.routines.fork(routine.id),
        onSuccess: (forked) => {
            invalidate()
            toast.success(`已 fork「${forked.name}」`)
        },
        onError: (err) => {
            toast.error(err instanceof Error && err.message ? err.message : 'fork 失败，请稍后再试')
        },
    })

    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">定时例程</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        自动跑的定时任务——可在此手动新建，或和 Cody 对话让它替你创建。
                    </p>
                </div>
                <Button onClick={() => setShowCreate((v) => !v)} className="gap-1.5">
                    <Plus className="h-4 w-4" /> 新建例程
                </Button>
            </div>

            <div className="grid grid-cols-3 gap-3">
                <KpiCard label="活跃" value={active} />
                <KpiCard label="总数" value={routines.length} />
                <KpiCard label="失败中" value={failing} tone={failing > 0 ? 'text-orange-600' : undefined} />
            </div>

            {showCreate && <CreateForm onDone={() => { setShowCreate(false); invalidate() }} />}

            {isLoading ? (
                <p className="text-sm text-muted-foreground">加载中…</p>
            ) : routines.length === 0 ? (
                <Card>
                    <CardContent className="py-10 text-center text-sm text-muted-foreground">
                        还没有任何例程。点「新建例程」，或对 Cody 说「每天早上九点帮我……」。
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-2">
                    {routines.map((r) => (
                        <Card key={r.id}>
                            <CardContent className="flex items-center gap-3 py-3">
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <Link
                                            href={`/tasks/routines/${r.id}`}
                                            className="truncate font-medium text-foreground hover:underline"
                                        >
                                            {r.name}
                                        </Link>
                                        <Badge className={ORIGIN_TONE[r.origin]}>{ORIGIN_LABEL[r.origin] ?? r.origin}</Badge>
                                        <Badge className="bg-slate-100 text-slate-600">
                                            {r.kind === 'agentic' ? 'AI' : '规则'}
                                        </Badge>
                                        <Badge className={STATE_TONE[r.state]}>{r.state}</Badge>
                                        {r.consecutive_failures > 0 && (
                                            <span className="inline-flex items-center gap-1 text-xs text-orange-600">
                                                <AlertTriangle className="h-3 w-3" /> 连失败 {r.consecutive_failures}
                                            </span>
                                        )}
                                    </div>
                                    <div className="mt-1 text-xs text-muted-foreground">
                                        {r.schedule_kind}:{r.schedule_expr} · {r.timezone} · 下次 {fmtNext(r.next_run_at)}
                                    </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                    {r.visibility === 'public' && currentUserId && r.owner_id !== currentUserId ? (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            title="Fork"
                                            onClick={() => fork.mutate(r)}
                                            disabled={fork.isPending}
                                        >
                                            <GitFork className="h-4 w-4" />
                                        </Button>
                                    ) : null}
                                    <Button variant="ghost" size="sm" title="立即触发" onClick={() => trigger.mutate(r.id)}>
                                        <Zap className="h-4 w-4" />
                                    </Button>
                                    {r.state === 'enabled' ? (
                                        <Button variant="ghost" size="sm" title="暂停"
                                            onClick={() => setState.mutate({ id: r.id, state: 'paused' })}>
                                            <Pause className="h-4 w-4" />
                                        </Button>
                                    ) : (
                                        <Button variant="ghost" size="sm" title="启用"
                                            onClick={() => setState.mutate({ id: r.id, state: 'enabled' })}>
                                            <Play className="h-4 w-4" />
                                        </Button>
                                    )}
                                    <Button variant="ghost" size="sm" title="删除"
                                        onClick={() => { if (confirm(`删除例程《${r.name}》？不可恢复。`)) remove.mutate(r.id) }}>
                                        <Trash2 className="h-4 w-4 text-red-500" />
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    )
}

function KpiCard({ label, value, tone }: { label: string; value: number; tone?: string }) {
    return (
        <Card>
            <CardContent className="py-4">
                <div className="text-xs text-muted-foreground">{label}</div>
                <div className={`mt-1 text-2xl font-semibold ${tone ?? 'text-foreground'}`}>{value}</div>
            </CardContent>
        </Card>
    )
}

function CreateForm({ onDone }: { onDone: () => void }) {
    const [kind, setKind] = useState<'agentic' | 'handler'>('agentic')
    const [name, setName] = useState('')
    const [prompt, setPrompt] = useState('')
    const [handlerKey, setHandlerKey] = useState('')
    const [scheduleKind, setScheduleKind] = useState<'cron' | 'interval' | 'once'>('cron')
    const [scheduleExpr, setScheduleExpr] = useState('0 9 * * *')
    const [timezone, setTimezone] = useState('Asia/Singapore')
    const [error, setError] = useState('')

    const { data: handlersData } = useQuery({
        queryKey: ['routine-handlers'],
        queryFn: () => api.routines.handlers(),
    })
    const handlers: RoutineHandlerSpec[] = handlersData?.handlers ?? []

    const create = useMutation({
        mutationFn: (body: RoutineCreateBody) => api.routines.create(body),
        onSuccess: onDone,
        onError: (e: unknown) => setError(e instanceof Error ? e.message : '创建失败'),
    })

    const submit = () => {
        setError('')
        if (!name.trim()) return setError('请填名称')
        const body: RoutineCreateBody = {
            name: name.trim(), kind, schedule_kind: scheduleKind, schedule_expr: scheduleExpr.trim(), timezone,
        }
        if (kind === 'agentic') {
            if (!prompt.trim()) return setError('agentic 例程需填指令')
            body.prompt = prompt.trim()
        } else {
            if (!handlerKey) return setError('请选一个 handler')
            body.handler_key = handlerKey
        }
        create.mutate(body)
    }

    return (
        <Card>
            <CardContent className="space-y-3 py-4">
                <div className="grid grid-cols-2 gap-3">
                    <Field label="名称">
                        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="每天文档打标签" />
                    </Field>
                    <Field label="内核">
                        <select className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                            value={kind} onChange={(e) => setKind(e.target.value as 'agentic' | 'handler')}>
                            <option value="agentic">AI（自由指令）</option>
                            <option value="handler">规则（预制 handler）</option>
                        </select>
                    </Field>
                </div>

                {kind === 'agentic' ? (
                    <Field label="指令（到点让 AI 做什么）">
                        <textarea className="min-h-[72px] w-full rounded-md border bg-background p-2 text-sm"
                            value={prompt} onChange={(e) => setPrompt(e.target.value)}
                            placeholder="把我所有文档按主题打标签并排序，给出一份摘要" />
                    </Field>
                ) : (
                    <Field label="预制 handler">
                        <select className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                            value={handlerKey} onChange={(e) => setHandlerKey(e.target.value)}>
                            <option value="">— 选择 —</option>
                            {handlers.map((h) => (
                                <option key={h.key} value={h.key}>{h.title}（{h.key}）</option>
                            ))}
                        </select>
                    </Field>
                )}

                <div className="grid grid-cols-3 gap-3">
                    <Field label="调度类型">
                        <select className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                            value={scheduleKind} onChange={(e) => setScheduleKind(e.target.value as 'cron' | 'interval' | 'once')}>
                            <option value="cron">cron</option>
                            <option value="interval">间隔</option>
                            <option value="once">一次性</option>
                        </select>
                    </Field>
                    <Field label={scheduleKind === 'cron' ? 'cron（分 时 日 月 周）' : scheduleKind === 'interval' ? '间隔（如 2h）' : '时刻（RFC3339）'}>
                        <Input value={scheduleExpr} onChange={(e) => setScheduleExpr(e.target.value)} />
                    </Field>
                    <Field label="时区">
                        <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} />
                    </Field>
                </div>

                {error && <p className="text-sm text-red-600">{error}</p>}
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={onDone}>取消</Button>
                    <Button onClick={submit} disabled={create.isPending}>
                        {create.isPending ? '创建中…' : '创建并启用'}
                    </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                    约束：AI 例程最小间隔 1 小时、规则例程 5 分钟；每人最多 20 条活跃；连续失败 3 次自动暂停。
                </p>
            </CardContent>
        </Card>
    )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <label className="block space-y-1">
            <span className="text-xs font-medium text-muted-foreground">{label}</span>
            {children}
        </label>
    )
}
