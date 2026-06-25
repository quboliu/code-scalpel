'use client'

import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, Power, Search, Webhook } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Hook } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Tag } from '@/components/hf/Tag'
import { useI18n } from '@/lib/i18n'

export default function HooksPage() {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const { data, isLoading } = useQuery({
        queryKey: ['tack-hooks'],
        queryFn: () => api.hooks.list(),
    })

    const hooks = useMemo(() => data?.hooks ?? [], [data?.hooks])
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return hooks
        return hooks.filter((hook) =>
            [hook.event_type, hook.target, hook.target_id, hook.filter].some((value) => (value ?? '').toLowerCase().includes(q)),
        )
    }, [hooks, search])

    const toggleMutation = useMutation({
        mutationFn: (hook: Hook) => api.hooks.update(hook.id, { enabled: !hook.enabled }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['tack-hooks'] })
            toast.success(zh ? 'Hook 状态已更新' : 'Hook status updated')
        },
        onError: () => toast.error(zh ? 'Hook 状态更新失败' : 'Hook status update failed'),
    })

    const enabledCount = hooks.filter((hook) => hook.enabled).length
    const countLabel = `${filtered.length}${filtered.length !== hooks.length ? ` / ${hooks.length}` : ''} ${
        zh ? '个 Hook' : filtered.length === 1 ? 'hook' : 'hooks'
    }`

    return (
        <div className="space-y-5">
            <PageHeader
                title="Hooks"
                count={countLabel}
                description={zh ? '配置事件驱动的 Agent 自动化入口，并快速切换启停状态。' : 'Configure event-driven agent automation hooks and toggle their status.'}
            />

            <div className="grid gap-3 md:grid-cols-3">
                <Summary label={zh ? '总数' : 'Total'} value={hooks.length} />
                <Summary label={zh ? '启用' : 'Enabled'} value={enabledCount} />
                <Summary label={zh ? '停用' : 'Paused'} value={hooks.length - enabledCount} />
            </div>

            <div className="space-y-4">
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        aria-label={zh ? '搜索 Hook' : 'Search hooks'}
                        placeholder={zh ? '搜索 event、target 或 filter' : 'Search event, target, or filter'}
                        className="h-9 w-full rounded-full border border-black/[0.08] bg-neutral-50/70 pl-9 pr-4 text-[13px] text-foreground outline-none transition-colors placeholder:text-neutral-400 focus:border-black/20 focus:bg-white focus:ring-2 focus:ring-black/[0.05]"
                    />
                </div>

                {isLoading ? (
                    <div className="space-y-2">
                        {Array.from({ length: 4 }).map((_, index) => (
                            <CardSkeleton key={index} className="h-[118px]" />
                        ))}
                    </div>
                ) : filtered.length === 0 ? (
                    <EmptyState
                        icon={<Webhook className="h-10 w-10" />}
                        title={zh ? '暂无匹配 Hook' : 'No matching hooks'}
                        description={zh ? '尝试调整搜索关键词。' : 'Try another search term.'}
                    />
                ) : (
                    <div className="flex flex-col divide-y divide-black/[0.06] overflow-hidden rounded-xl border border-black/[0.08] bg-white">
                        {filtered.map((hook) => (
                            <HookRow
                                key={hook.id}
                                hook={hook}
                                pending={toggleMutation.isPending}
                                onToggle={() => toggleMutation.mutate(hook)}
                                zh={zh}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

function Summary({ label, value }: { label: string; value: number }) {
    return (
        <div className="rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
            <p className="text-[12px] text-neutral-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-neutral-950">{value}</p>
        </div>
    )
}

function HookRow({ hook, pending, onToggle, zh }: { hook: Hook; pending: boolean; onToggle: () => void; zh: boolean }) {
    return (
        <div className="group flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-neutral-50/80 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <Tag
                        label={hook.enabled ? (zh ? '启用' : 'enabled') : (zh ? '停用' : 'paused')}
                        variant="neutral"
                        className={hook.enabled ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : undefined}
                    />
                    <Tag label={hook.target} variant="neutral" />
                    <h3 className="min-w-0 flex-1 truncate text-[14px] font-semibold leading-snug text-neutral-950">
                        {hook.event_type}
                    </h3>
                </div>
                <div className="mt-2 grid gap-1 text-[12px] text-neutral-500 md:grid-cols-2">
                    <span className="font-mono">target: {hook.target_id.slice(0, 8)}</span>
                    <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {zh ? '上次' : 'last'}: {hook.last_triggered_at ? hook.last_triggered_at.slice(0, 19) : zh ? '从未' : 'never'}
                    </span>
                </div>
                <pre className="mt-2 max-h-24 overflow-auto whitespace-pre-wrap rounded-lg border border-black/[0.06] bg-neutral-50 px-2.5 py-2 text-[11px] leading-5 text-neutral-500">
                    {hook.filter || '{}'}
                </pre>
            </div>
            <Button
                variant={hook.enabled ? 'outline' : 'primary'}
                size="sm"
                className="h-8 rounded-full px-3 text-[12px] md:mt-0"
                onClick={onToggle}
                disabled={pending}
            >
                <Power className="mr-1 h-3.5 w-3.5" />
                {hook.enabled ? (zh ? '停用' : 'Pause') : zh ? '启用' : 'Enable'}
            </Button>
        </div>
    )
}
