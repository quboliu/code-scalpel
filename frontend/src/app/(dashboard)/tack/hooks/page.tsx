'use client'

import { Fragment, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Webhook } from 'lucide-react'
import { Virtuoso } from 'react-virtuoso'
import { toast } from 'sonner'
import { api, type Hook } from '@/lib/api'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { ErrorState } from '@/components/hf/ErrorState'
import { PageHeader } from '@/components/hf/PageHeader'
import { SearchInput } from '@/components/hf/SearchInput'
import { Pill } from '@/components/tack/Pill'
import { Button } from '@/components/ui/button'
import { useI18n, type Locale } from '@/lib/i18n'
import { cn, formatDate } from '@/lib/utils'

// P29 #7：filtered 行数超过该阈值时改用 react-virtuoso 虚拟化渲染，行内容两分支保持完全一致。
const VIRTUALIZATION_THRESHOLD = 100

type StatusFilter = 'all' | 'enabled' | 'disabled'

export default function HooksPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
    // 行级启停失败按 hook.id 记录，重试同一 hook 或成功后清除；不影响其余行与整页状态。
    const [toggleErrors, setToggleErrors] = useState<Record<string, unknown>>({})
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['tack-hooks'],
        queryFn: () => api.hooks.list(),
    })

    const hooks = useMemo(() => data?.hooks ?? [], [data?.hooks])
    const searched = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return hooks
        return hooks.filter((hook) =>
            [hook.event_type, hook.target, hook.target_id, hook.filter].some((value) => (value ?? '').toLowerCase().includes(q)),
        )
    }, [hooks, search])
    const statusCounts = useMemo(
        () => ({
            all: searched.length,
            enabled: searched.filter((hook) => hook.enabled).length,
            disabled: searched.filter((hook) => !hook.enabled).length,
        }),
        [searched],
    )
    const filtered = useMemo(() => {
        if (statusFilter === 'all') return searched
        return searched.filter((hook) => (statusFilter === 'enabled' ? hook.enabled : !hook.enabled))
    }, [searched, statusFilter])

    const toggleMutation = useMutation({
        mutationFn: (hook: Hook) => api.hooks.update(hook.id, { enabled: !hook.enabled }),
        onSuccess: (_data, hook) => {
            setToggleErrors((prev) => {
                if (!(hook.id in prev)) return prev
                const next = { ...prev }
                delete next[hook.id]
                return next
            })
            queryClient.invalidateQueries({ queryKey: ['tack-hooks'] })
            toast.success(zh ? 'Hook 状态已更新' : 'Hook status updated')
        },
        onError: (mutationError, hook) => {
            setToggleErrors((prev) => ({ ...prev, [hook.id]: mutationError }))
            toast.error(zh ? 'Hook 状态更新失败' : 'Hook status update failed')
        },
    })

    const enabledCount = hooks.filter((hook) => hook.enabled).length
    const countLabel = `${filtered.length}${filtered.length !== hooks.length ? ` / ${hooks.length}` : ''} ${
        zh ? '个 Hook' : filtered.length === 1 ? 'hook' : 'hooks'
    }`

    const statusOptions: Array<{ value: StatusFilter; label: string; dot?: string }> = [
        { value: 'all', label: zh ? '全部' : 'All' },
        { value: 'enabled', label: zh ? '已启用' : 'Enabled', dot: '#10b981' },
        { value: 'disabled', label: zh ? '已停用' : 'Disabled', dot: '#d1d5db' },
    ]

    const renderHookRow = (hook: Hook) => (
        <HookRow
            hook={hook}
            pending={toggleMutation.isPending && toggleMutation.variables?.id === hook.id}
            toggleError={toggleErrors[hook.id]}
            onToggle={() => toggleMutation.mutate(hook)}
            locale={locale}
            zh={zh}
        />
    )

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
                <div className="mb-4 space-y-3 border-b border-gray-100 pb-4 dark:border-gray-800">
                    <div className="max-w-xs">
                        <SearchInput
                            value={search}
                            onChange={setSearch}
                            aria-label={zh ? '搜索 Hook' : 'Search hooks'}
                            placeholder={zh ? '搜索 Hook...' : 'Search hooks...'}
                            clearLabel={zh ? '清除搜索' : 'Clear search'}
                        />
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={zh ? '按状态筛选' : 'Filter by status'}>
                        {statusOptions.map((option) => (
                            <Pill
                                key={option.value}
                                active={statusFilter === option.value}
                                count={statusCounts[option.value]}
                                dot={option.dot}
                                onClick={() => setStatusFilter(option.value)}
                            >
                                {option.label}
                            </Pill>
                        ))}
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
                    search.trim() || statusFilter !== 'all' ? (
                        <EmptyState
                            icon={<Webhook className="h-10 w-10" />}
                            title={zh ? '暂无匹配 Hook' : 'No matching hooks'}
                            description={zh ? '尝试调整搜索关键词或状态筛选。' : 'Try another search term or status filter.'}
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
                ) : filtered.length <= VIRTUALIZATION_THRESHOLD ? (
                    <div className="rounded-xl border border-gray-100 px-4 dark:border-gray-800">
                        {/* Fragment 仅承载 key，不产生 DOM：HookRow 根必须互为直接兄弟，last:border-0 才只作用于末行 */}
                        {filtered.map((hook) => (
                            <Fragment key={hook.id}>{renderHookRow(hook)}</Fragment>
                        ))}
                    </div>
                ) : (
                    <div className="rounded-xl border border-gray-100 px-4 dark:border-gray-800">
                        <Virtuoso useWindowScroll data={filtered} itemContent={(_index, hook) => renderHookRow(hook)} />
                    </div>
                )}
            </div>
        </div>
    )
}

function HookRow({
    hook,
    pending,
    toggleError,
    onToggle,
    locale,
    zh,
}: {
    hook: Hook
    pending: boolean
    toggleError: unknown
    onToggle: () => void
    locale: Locale
    zh: boolean
}) {
    return (
        <div className="border-b border-gray-100 py-2.5 last:border-0 dark:border-gray-800">
            <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <p className="truncate font-mono text-[13px] text-gray-900 dark:text-gray-100">{hook.event_type}</p>
                        <span
                            className={cn(
                                'inline-flex flex-none items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium',
                                hook.enabled
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                    : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300',
                            )}
                        >
                            {/* 彩色点仅作装饰，状态语义由文字承担 */}
                            <span
                                aria-hidden="true"
                                className={hook.enabled ? 'h-1.5 w-1.5 rounded-full bg-emerald-500' : 'h-1.5 w-1.5 rounded-full bg-gray-300'}
                            />
                            {hook.enabled ? (zh ? '已启用' : 'Enabled') : zh ? '已停用' : 'Disabled'}
                        </span>
                    </div>
                    <p className="truncate text-xs text-gray-600 dark:text-gray-300">
                        → {hook.target} {hook.target_id?.slice(0, 8)}
                    </p>
                    <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                        {zh ? '上次' : 'last'}: {hook.last_triggered_at ? formatDate(hook.last_triggered_at, locale) : zh ? '从未' : 'never'}
                        {hook.filter && <span> · filter {hook.filter}</span>}
                    </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={onToggle} isLoading={pending}>
                    {hook.enabled ? (zh ? '停用' : 'Disable') : zh ? '启用' : 'Enable'}
                </Button>
            </div>
            {toggleError != null ? (
                <ErrorState
                    variant="inline"
                    title={zh ? '状态更新失败' : 'Status update failed'}
                    error={toggleError}
                    onRetry={onToggle}
                    retryLabel={zh ? '重试' : 'Retry'}
                />
            ) : null}
        </div>
    )
}
