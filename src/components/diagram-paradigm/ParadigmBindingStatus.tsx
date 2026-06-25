'use client'

/**
 * ParadigmBindingStatus — 图详情页的图范式绑定状态面板
 *
 * 展示当前图绑定（含借用 Reference）的图范式，并暴露跟随上游的操作：
 *   - 可升级（can_upgrade）：上游发布了新默认版本 → 「升级」按钮（钉版本语义，手动升级）。
 *   - 上游已撤回（upstream_withdrawn）：借用的 public 范式被 unpublish/删除 → 停留快照提示。
 *   - 解绑。
 * 仅 owner 可见可操作（GetBinding 对非 owner/builtin 返回 not-owned）。
 *
 * task: 202606021800-market-reference-diagram-paradigm（S3）
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowUpCircle, Link2, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

export function ParadigmBindingStatus({ diagramSetId }: { diagramSetId: string }) {
    const { t } = useI18n()
    const queryClient = useQueryClient()
    const queryKey = ['diagram-paradigm-binding', diagramSetId]

    const { data, isLoading } = useQuery({
        queryKey,
        queryFn: () => api.diagramParadigmBinding.get(diagramSetId),
        retry: false,
    })

    const upgradeMutation = useMutation({
        mutationFn: () => api.diagramParadigmBinding.upgrade(diagramSetId),
        onSuccess: () => {
            toast.success(t('reference.binding.upgradeSuccess'))
            queryClient.invalidateQueries({ queryKey })
        },
        onError: () => toast.error(t('reference.binding.upgradeError')),
    })

    const unbindMutation = useMutation({
        mutationFn: () => api.diagramParadigmBinding.set(diagramSetId, null),
        onSuccess: () => {
            toast.success(t('reference.binding.unbindSuccess'))
            queryClient.invalidateQueries({ queryKey })
        },
        onError: () => toast.error(t('reference.binding.unbindError')),
    })

    const Shell = ({ children }: { children: React.ReactNode }) => (
        <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
            <div className="border-b border-border/40 bg-muted/30 px-4 py-2.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Link2 className="h-3.5 w-3.5" />
                    {t('reference.binding.title')}
                </span>
            </div>
            <div className="p-4">{children}</div>
        </div>
    )

    if (isLoading) {
        return (
            <Shell>
                <div className="h-5 w-40 animate-pulse rounded bg-muted" />
            </Shell>
        )
    }

    // 未绑定（含 not-owned/builtin 取不到绑定 → data 为 undefined / bound=false）
    if (!data || !data.bound) {
        return (
            <Shell>
                <p className="text-sm text-muted-foreground/70">{t('reference.binding.unbound')}</p>
            </Shell>
        )
    }

    // 上游已撤回 → 停留快照
    if (data.upstream_withdrawn) {
        return (
            <Shell>
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>
                            {t('reference.binding.withdrawn', {
                                version: String(data.snapshot_version_no ?? '—'),
                            })}
                        </span>
                    </div>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="shrink-0 gap-1 text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => unbindMutation.mutate()}
                        isLoading={unbindMutation.isPending}
                    >
                        <Unlink className="h-3 w-3" />
                        {t('reference.binding.unbind')}
                    </Button>
                </div>
            </Shell>
        )
    }

    // 正常绑定
    const versionNo = data.version?.version_no
    return (
        <Shell>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                    <span className="text-xs text-muted-foreground">{t('reference.binding.boundTo')}</span>
                    <span className="truncate text-sm font-medium text-foreground">
                        {data.template?.name ?? '—'}
                    </span>
                    {versionNo != null && (
                        <Badge variant="outline" className="shrink-0 text-[10px]">
                            {t('reference.binding.version', { version: String(versionNo) })}
                        </Badge>
                    )}
                    {data.can_upgrade ? (
                        <Badge className="shrink-0 bg-sky-500/15 text-[10px] text-sky-700 dark:text-sky-300">
                            {t('reference.binding.canUpgrade')}
                        </Badge>
                    ) : (
                        <span className="shrink-0 text-[11px] text-muted-foreground/60">
                            {t('reference.binding.upToDate')}
                        </span>
                    )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {data.can_upgrade && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="gap-1 text-xs"
                            onClick={() => upgradeMutation.mutate()}
                            isLoading={upgradeMutation.isPending}
                        >
                            <ArrowUpCircle className="h-3 w-3" />
                            {t('reference.binding.upgrade')}
                        </Button>
                    )}
                    <Button
                        variant="ghost"
                        size="sm"
                        className="gap-1 text-xs text-muted-foreground hover:text-foreground"
                        onClick={() => unbindMutation.mutate()}
                        isLoading={unbindMutation.isPending}
                    >
                        <Unlink className="h-3 w-3" />
                        {t('reference.binding.unbind')}
                    </Button>
                </div>
            </div>
        </Shell>
    )
}
