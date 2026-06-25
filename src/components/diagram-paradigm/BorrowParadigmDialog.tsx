'use client'

/**
 * BorrowParadigmDialog — Market 图范式「借用（Reference）」对话框
 *
 * 借用 = 指针借用 + 跟随上游（ADR 0013 双轨之一，对比 Fork 拷贝）。
 * 从 Market 选一个 public 图范式，绑定到我自己的同引擎图上：
 *   1. 列我的同引擎图（scope=mine，前端二次挡跨引擎）。
 *   2. 取范式 default_version_id（GET /diagram-paradigms/:id）。
 *   3. PUT /diagrams/:id/paradigm 绑定（后端放开借用他人 public 范式 + 写 body 快照）。
 * 绑定后跟随上游：上游升级有「可升级」提示，上游撤回走快照兜底。
 *
 * task: 202606021800-market-reference-diagram-paradigm（S2）
 */

import { useMemo, useState } from 'react'
import { Check, Link2, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { useDiagramSets } from '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'

export function BorrowParadigmDialog({
    open,
    onOpenChange,
    paradigm,
}: {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** 被借用的图范式（来自 Market 卡片）；engine 用于过滤可绑的我的图 */
    paradigm: { id: string; title: string; engine: string } | null
}) {
    const { t } = useI18n()
    const [search, setSearch] = useState('')
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [borrowing, setBorrowing] = useState(false)

    const engine = paradigm?.engine ?? ''

    // 只列同引擎的「我的图」（借用须引擎一致，防漂移）
    const { items, loading } = useDiagramSets({
        engine,
        scope: 'mine',
        pageSize: 200,
    })

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return items
        return items.filter(
            (d) =>
                d.name.toLowerCase().includes(q) ||
                (d.description ?? '').toLowerCase().includes(q),
        )
    }, [items, search])

    const handleClose = (next: boolean) => {
        if (borrowing) return
        if (!next) {
            setSearch('')
            setSelectedId(null)
        }
        onOpenChange(next)
    }

    const confirm = async () => {
        if (!paradigm || !selectedId || borrowing) return
        setBorrowing(true)
        try {
            // 取范式默认版本（借用钉到 default 版本）
            const detail = await api.diagramParadigms.get(paradigm.id)
            const versionId = detail.template.default_version_id
            if (!versionId) {
                toast.error(t('reference.borrowNoVersion'))
                return
            }
            await api.diagramParadigmBinding.set(selectedId, versionId)
            toast.success(t('reference.borrowSuccess'))
            setSearch('')
            setSelectedId(null)
            onOpenChange(false)
        } catch (err: unknown) {
            // 引擎不一致后端 400；其它错误统一提示
            const status =
                err && typeof err === 'object' && 'status' in err
                    ? (err as { status: number }).status
                    : 0
            toast.error(status === 400 ? t('reference.borrowEngineMismatch') : t('reference.borrowError'))
        } finally {
            setBorrowing(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="flex h-[70vh] max-h-[640px] w-[88vw] max-w-[680px] flex-col gap-0 overflow-hidden p-0">
                <DialogHeader className="border-b border-border px-5 py-4 text-left">
                    <div className="flex items-center gap-3 pr-8">
                        <DialogTitle className="shrink-0 text-base">
                            {t('reference.borrowTitle')}
                            <span className="ml-1.5 text-sm font-normal text-muted-foreground">
                                {engine ? `（${engine}）` : ''}
                            </span>
                        </DialogTitle>
                        <DialogDescription className="sr-only">
                            {t('reference.borrowDesc')}
                        </DialogDescription>
                        <div className="relative min-w-[160px] flex-1">
                            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={t('reference.borrowSearchPlaceholder')}
                                className="h-9 pl-9"
                                autoFocus
                            />
                        </div>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                        {paradigm
                            ? t('reference.borrowHint', { paradigm: paradigm.title, engine })
                            : ''}
                    </p>
                </DialogHeader>

                <ScrollArea className="min-h-0 flex-1">
                    <div className="space-y-1 p-3">
                        {loading ? (
                            <>
                                <Skeleton className="h-16 rounded-md" />
                                <Skeleton className="h-16 rounded-md" />
                                <Skeleton className="h-16 rounded-md" />
                            </>
                        ) : filtered.length === 0 ? (
                            <div className="p-8 text-center">
                                <Link2 className="mx-auto h-8 w-8 text-muted-foreground/30" />
                                <p className="mt-3 text-sm text-muted-foreground">
                                    {search.trim()
                                        ? t('reference.borrowNoMatch', { engine })
                                        : t('reference.borrowNoDiagram', { engine })}
                                </p>
                            </div>
                        ) : (
                            filtered.map((d) => {
                                const selected = selectedId === d.id
                                return (
                                    <div
                                        key={d.id}
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => setSelectedId(selected ? null : d.id)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault()
                                                setSelectedId(selected ? null : d.id)
                                            }
                                        }}
                                        className={cn(
                                            'flex w-full cursor-pointer items-start gap-3 rounded-md border p-3 text-left transition',
                                            selected
                                                ? 'border-foreground/80 bg-background shadow-sm'
                                                : 'border-transparent hover:bg-muted/40',
                                        )}
                                    >
                                        <span
                                            className={cn(
                                                'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                                                selected
                                                    ? 'border-foreground bg-foreground text-background'
                                                    : 'border-border',
                                            )}
                                        >
                                            {selected && <Check className="h-2.5 w-2.5" />}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="line-clamp-1 text-sm font-medium text-foreground">
                                                {d.name}
                                            </p>
                                            {d.description && (
                                                <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                                                    {d.description}
                                                </p>
                                            )}
                                            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                                <Badge variant="outline" className="px-1.5 py-0.5 text-[10px]">
                                                    {d.engine}
                                                </Badge>
                                            </div>
                                        </div>
                                    </div>
                                )
                            })
                        )}
                    </div>
                </ScrollArea>

                <DialogFooter className="border-t border-border px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:space-x-0">
                    <div className="text-xs text-muted-foreground">
                        {selectedId ? t('reference.borrowSelected') : t('reference.borrowSelectPrompt')}
                    </div>
                    <div className="flex items-center gap-2">
                        <Button type="button" variant="outline" onClick={() => handleClose(false)} disabled={borrowing}>
                            {t('common.cancel')}
                        </Button>
                        <Button type="button" onClick={confirm} disabled={!selectedId || borrowing} isLoading={borrowing}>
                            {t('reference.borrowConfirm')}
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
