'use client'

import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, Webhook } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Hook } from '@/lib/api'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { ErrorState } from '@/components/hf/ErrorState'
import { PageHeader } from '@/components/hf/PageHeader'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'

export default function HooksPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const { data, isLoading, isError, error, refetch } = useQuery({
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
                description={
                    zh ? (
                        <>事件驱动的 Agent 自动化入口。{hooks.length > 0 && <span>{enabledCount} 启用 / {hooks.length} 总数。</span>}</>
                    ) : (
                        <>Event-driven agent automation hooks. {hooks.length > 0 && <span>{enabledCount} enabled of {hooks.length}.</span>}</>
                    )
                }
            />

            <div className="space-y-4">
                <div className="mb-4 space-y-2 border-b border-gray-100 pb-4 dark:border-gray-800">
                    <div className="relative max-w-xs">
                        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            aria-label={zh ? '搜索 Hook' : 'Search hooks'}
                            placeholder={zh ? '搜索 Hook...' : 'Search hooks...'}
                            className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                        />
                    </div>
                </div>

                {isLoading ? (
                    <div className="space-y-2">
                        {Array.from({ length: 4 }).map((_, index) => (
                            <CardSkeleton key={index} className="h-16" />
                        ))}
                    </div>
                ) : isError ? (
                    <ErrorState
                        title={t('tack.hooks.loadErrorTitle')}
                        description={t('tack.hooks.loadErrorDescription')}
                        error={error}
                        onRetry={() => void refetch()}
                        retryLabel={t('common.retry')}
                    />
                ) : filtered.length === 0 ? (
                    search.trim() ? (
                        <EmptyState
                            icon={<Webhook className="h-10 w-10" />}
                            title={zh ? '暂无匹配 Hook' : 'No matching hooks'}
                            description={zh ? '尝试调整搜索关键词。' : 'Try another search term.'}
                        />
                    ) : (
                        <EmptyState
                            icon={<Webhook className="h-10 w-10" />}
                            title={zh ? '还没有 Hook' : 'No hooks yet'}
                            description={
                                zh
                                    ? 'Hook 由事件驱动触发 agent 自动化；后端注册后会出现在这里。'
                                    : 'Hooks trigger agent automation on events. Once registered on the backend, they will show up here.'
                            }
                        />
                    )
                ) : (
                    <div className="rounded-xl border border-gray-100 px-4 dark:border-gray-800">
                        {filtered.map((hook) => (
                            <HookRow
                                key={hook.id}
                                hook={hook}
                                pending={toggleMutation.isPending && toggleMutation.variables?.id === hook.id}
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

function HookRow({ hook, pending, onToggle, zh }: { hook: Hook; pending: boolean; onToggle: () => void; zh: boolean }) {
    return (
        <div className="flex items-center gap-3 border-b border-gray-100 py-2.5 last:border-0 dark:border-gray-800">
            <span className={hook.enabled ? 'h-1.5 w-1.5 flex-none rounded-full bg-emerald-500' : 'h-1.5 w-1.5 flex-none rounded-full bg-gray-300'} />
            <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-[13px] text-gray-900 dark:text-gray-100">{hook.event_type}</p>
                <p className="truncate text-xs text-gray-600 dark:text-gray-300">
                    → {hook.target} {hook.target_id?.slice(0, 8)}
                </p>
                <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                    {zh ? '上次' : 'last'}: {hook.last_triggered_at ? hook.last_triggered_at.slice(0, 19) : zh ? '从未' : 'never'}
                    {hook.filter && <span> · filter {hook.filter}</span>}
                </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={onToggle} isLoading={pending}>
                {hook.enabled ? (zh ? '停用' : 'Disable') : zh ? '启用' : 'Enable'}
            </Button>
        </div>
    )
}
