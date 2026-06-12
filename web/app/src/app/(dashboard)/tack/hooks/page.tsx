'use client'

import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Power, Search, Webhook } from 'lucide-react'
import { api, type Hook } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'

export default function HooksPage() {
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
            [hook.event_type, hook.target, hook.target_id, hook.filter].some((value) => value.toLowerCase().includes(q)),
        )
    }, [hooks, search])

    const toggleMutation = useMutation({
        mutationFn: (hook: Hook) => api.hooks.update(hook.id, { enabled: !hook.enabled }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['tack-hooks'] })
            toast.success('Hook 状态已更新')
        },
        onError: () => toast.error('Hook 状态更新失败'),
    })

    const enabledCount = hooks.filter((hook) => hook.enabled).length

    return (
        <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
                <Summary label="总数" value={hooks.length} />
                <Summary label="启用" value={enabledCount} />
                <Summary label="停用" value={hooks.length - enabledCount} />
            </div>

            <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="搜索 event、target 或 filter"
                    className="pl-9"
                />
            </div>

            {isLoading ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" /> 加载中...
                </div>
            ) : filtered.length === 0 ? (
                <div className="py-14 text-center text-sm text-muted-foreground">
                    <Webhook className="mx-auto mb-3 h-10 w-10 opacity-30" />
                    暂无匹配 Hook
                </div>
            ) : (
                <div className="space-y-2">
                    {filtered.map((hook) => (
                        <HookRow
                            key={hook.id}
                            hook={hook}
                            pending={toggleMutation.isPending}
                            onToggle={() => toggleMutation.mutate(hook)}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}

function Summary({ label, value }: { label: string; value: number }) {
    return (
        <div className="rounded-md border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{value}</p>
        </div>
    )
}

function HookRow({ hook, pending, onToggle }: { hook: Hook; pending: boolean; onToggle: () => void }) {
    return (
        <Card>
            <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                            <Badge variant={hook.enabled ? 'default' : 'secondary'} className="text-[10px]">
                                {hook.enabled ? 'enabled' : 'paused'}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                                {hook.target}
                            </Badge>
                            <span className="text-sm font-medium text-foreground">{hook.event_type}</span>
                        </div>
                        <div className="mt-2 grid gap-1 text-xs text-muted-foreground md:grid-cols-2">
                            <span className="font-mono">target: {hook.target_id.slice(0, 8)}</span>
                            <span>last: {hook.last_triggered_at ? hook.last_triggered_at.slice(0, 19) : 'never'}</span>
                        </div>
                        <pre className="mt-2 overflow-x-auto rounded-md bg-muted px-2 py-1 text-[11px] text-muted-foreground">
                            {hook.filter || '{}'}
                        </pre>
                    </div>
                    <Button variant={hook.enabled ? 'outline' : 'primary'} size="sm" onClick={onToggle} disabled={pending}>
                        <Power className="mr-1 h-3.5 w-3.5" />
                        {hook.enabled ? '停用' : '启用'}
                    </Button>
                </div>
            </CardContent>
        </Card>
    )
}
