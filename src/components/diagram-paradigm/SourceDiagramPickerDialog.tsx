'use client'

/**
 * SourceDiagramPickerDialog — 蒸馏源图选择器
 *
 * 仅列该引擎（engine prop）的「我的图」（scope=mine）DiagramSet，
 * 前端强校验跨引擎选源（与后端 400 行为一致，UI 友好提示）。
 * 镜像 SourceDocumentPickerDialog，但换成 DiagramSet + 引擎约束。
 *
 * task: 202606012100-phase-c-aggregation（Slice 2b 前端）
 * TODO(diagram-paradigm S3): 绑定（DiagramSet↔图范式）+ Draw agent 消费
 */

import { useMemo, useState } from 'react'
import { Check, GitFork, Layers, Search, X } from 'lucide-react'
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
import {
    useDiagramSets,
    type DiagramSetRow,
} from '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'

export function SourceDiagramPickerDialog({
    engine,
    selectedIds,
    onChange,
}: {
    /** 目标引擎；选择器只列该引擎的 scope=mine DiagramSet */
    engine: string
    selectedIds: string[]
    onChange: (ids: string[], engineError: string | null) => void
}) {
    const [open, setOpen] = useState(false)
    const [search, setSearch] = useState('')
    const [draftIds, setDraftIds] = useState<Set<string>>(new Set())

    // 使用 useDiagramSets 拉取同引擎 + scope=mine 的图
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

    const openDialog = () => {
        setDraftIds(new Set(selectedIds))
        setSearch('')
        setOpen(true)
    }

    const toggleDraft = (id: string) => {
        setDraftIds((prev) => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    const confirm = () => {
        const ids = Array.from(draftIds)
        // 前端也校验：所有选中图的 engine 必须匹配（理论上因为 useDiagramSets 已按引擎过滤，这里是保险）
        const mismatch = items.filter((d) => draftIds.has(d.id) && d.engine !== engine)
        if (mismatch.length > 0) {
            onChange(ids, `选中图中含非 ${engine} 引擎：${mismatch.map((d) => d.name).join(', ')}`)
        } else {
            onChange(ids, null)
        }
        setOpen(false)
    }

    // 当前已选图名称（用于按钮标签显示）
    const selectedItems = useMemo(
        () => items.filter((d) => selectedIds.includes(d.id)),
        [items, selectedIds],
    )

    return (
        <div>
            {/* 已选图 pills */}
            {selectedItems.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                    {selectedItems.map((d) => (
                        <Badge key={d.id} variant="secondary" className="max-w-[180px] gap-1 pr-1">
                            <GitFork className="h-3 w-3 shrink-0" />
                            <span className="truncate text-[11px]" title={d.name}>{d.name}</span>
                            <button
                                type="button"
                                onClick={() =>
                                    onChange(
                                        selectedIds.filter((id) => id !== d.id),
                                        null,
                                    )
                                }
                                className="shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-background/80 hover:text-foreground"
                                aria-label={`移除 ${d.name}`}
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </Badge>
                    ))}
                </div>
            )}

            <Button type="button" variant="outline" size="sm" onClick={openDialog} className="gap-1.5">
                <Layers className="h-3.5 w-3.5" />
                浏览 {engine} 图
            </Button>

            <Dialog open={open} onOpenChange={(v) => (v ? openDialog() : setOpen(false))}>
                <DialogContent className="flex h-[70vh] max-h-[640px] w-[88vw] max-w-[760px] flex-col gap-0 overflow-hidden p-0">
                    <DialogHeader className="border-b border-border px-5 py-4 text-left">
                        <div className="flex items-center gap-3 pr-8">
                            <DialogTitle className="shrink-0 text-base">
                                选择蒸馏源图
                                <span className="ml-1.5 text-sm font-normal text-muted-foreground">
                                    （仅列 {engine} 引擎 / 我的图）
                                </span>
                            </DialogTitle>
                            <DialogDescription className="sr-only">
                                搜索并选择同引擎的我的图，作为图范式蒸馏源。
                            </DialogDescription>
                            <div className="relative min-w-[160px] flex-1">
                                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="搜索图名称或描述"
                                    className="h-9 pl-9"
                                    autoFocus
                                />
                            </div>
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            只有与目标引擎（{engine}）相同的图才可作为蒸馏源，跨引擎选源会被拒绝。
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
                                    <GitFork className="mx-auto h-8 w-8 text-muted-foreground/30" />
                                    <p className="mt-3 text-sm text-muted-foreground">
                                        {search.trim()
                                            ? `没有匹配的 ${engine} 图`
                                            : `你还没有 ${engine} 引擎的图（在 /workbench/draw 中创建后即可选择）`}
                                    </p>
                                </div>
                            ) : (
                                filtered.map((d) => {
                                    const selected = draftIds.has(d.id)
                                    return (
                                        <div
                                            key={d.id}
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => toggleDraft(d.id)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault()
                                                    toggleDraft(d.id)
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
                                                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                                                    selected ? 'border-foreground bg-foreground text-background' : 'border-border',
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
                                                    <span>{d.source_kind}</span>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })
                            )}
                        </div>
                    </ScrollArea>

                    <DialogFooter className="border-t border-border px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:space-x-0">
                        <div className="text-xs text-muted-foreground">已选 {draftIds.size} 张图</div>
                        <div className="flex items-center gap-2">
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                取消
                            </Button>
                            <Button type="button" onClick={confirm}>
                                确认选择
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
