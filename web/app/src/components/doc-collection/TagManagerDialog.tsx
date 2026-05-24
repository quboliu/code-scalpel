'use client'

import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Merge, Palette, Pencil, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocumentTagCount } from '@/lib/api'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { tagColor } from '@/lib/tag-color'
import { useI18n } from '@/lib/i18n'

/**
 * TagManagerDialog —— 标签集中管理弹窗。
 *
 * Task 202605240500-doc-collections-pr2 PR2b：列出 collection 下所有 tag
 * （含 count / namespace / color），提供 4 个操作：
 *   - Rename：改名（事务化级联更新所有 docs.tags 数组）
 *   - Recolor：手动覆盖 hash 配色（写 tag_metadata.color）
 *   - Delete：从所有 docs 移除 + 删 metadata
 *   - Merge：把 A 合并到 B（A→B 字面替换 + 去重 + 删 A metadata）
 *
 * 用 shadcn Dialog（无 Drawer），避免引入新依赖。
 */
type Props = {
    open: boolean
    onOpenChange: (open: boolean) => void
    collectionId: string
    tags: DocumentTagCount[]
}

// 10 档 HSL 预设供 recolor picker。值与 tagColor() 生成的 H 间距 36° 对齐。
const COLOR_PRESETS: Array<{ label: string; color: string }> = [
    { label: 'auto', color: '' }, // 空 = fallback hash
    { label: 'red', color: 'hsl(0 55% 92%)' },
    { label: 'orange', color: 'hsl(36 55% 92%)' },
    { label: 'yellow', color: 'hsl(72 55% 92%)' },
    { label: 'lime', color: 'hsl(108 55% 92%)' },
    { label: 'teal', color: 'hsl(144 55% 92%)' },
    { label: 'sky', color: 'hsl(180 55% 92%)' },
    { label: 'blue', color: 'hsl(216 55% 92%)' },
    { label: 'indigo', color: 'hsl(252 55% 92%)' },
    { label: 'violet', color: 'hsl(288 55% 92%)' },
    { label: 'pink', color: 'hsl(324 55% 92%)' },
]

export function TagManagerDialog({ open, onOpenChange, collectionId, tags }: Props) {
    const { locale } = useI18n()
    const queryClient = useQueryClient()
    const [editing, setEditing] = useState<string | null>(null)
    const [draftName, setDraftName] = useState('')
    const [colorPickerOpen, setColorPickerOpen] = useState<string | null>(null)
    const [mergeFrom, setMergeFrom] = useState<string | null>(null)

    const sorted = useMemo(() => [...tags].sort((a, b) => b.count - a.count), [tags])

    const invalidateAll = () => {
        queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
        queryClient.invalidateQueries({ queryKey: ['doc-flat-tags'] })
    }

    const renameMutation = useMutation({
        mutationFn: ({ name, newName }: { name: string; newName: string }) =>
            api.docCollections.updateTag(collectionId, name, { new_name: newName }),
        onSuccess: () => {
            invalidateAll()
            setEditing(null)
            setDraftName('')
            toast.success(locale === 'zh' ? '已重命名' : 'Renamed')
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    const recolorMutation = useMutation({
        mutationFn: ({ name, color }: { name: string; color: string }) =>
            api.docCollections.updateTag(collectionId, name, { color }),
        onSuccess: () => {
            invalidateAll()
            setColorPickerOpen(null)
            toast.success(locale === 'zh' ? '已改色' : 'Color updated')
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    const deleteMutation = useMutation({
        mutationFn: (name: string) => api.docCollections.deleteTag(collectionId, name),
        onSuccess: () => {
            invalidateAll()
            toast.success(locale === 'zh' ? '已删除' : 'Deleted')
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    const mergeMutation = useMutation({
        mutationFn: ({ from, to }: { from: string; to: string }) =>
            api.docCollections.mergeTags(collectionId, { from, to }),
        onSuccess: () => {
            invalidateAll()
            setMergeFrom(null)
            toast.success(locale === 'zh' ? '已合并' : 'Merged')
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <DialogTitle>{locale === 'zh' ? '标签管理' : 'Tag Manager'}</DialogTitle>
                    <DialogDescription>
                        {locale === 'zh'
                            ? '重命名 · 改色 · 删除 · 合并；所有操作即时影响该集合下全部文档'
                            : 'Rename, recolor, delete, merge — applies across all documents in this collection'}
                    </DialogDescription>
                </DialogHeader>

                {sorted.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                        {locale === 'zh' ? '尚无标签' : 'No tags yet'}
                    </p>
                ) : (
                    <ul className="max-h-[60vh] divide-y divide-border/40 overflow-y-auto rounded-md border border-border/40">
                        {sorted.map((t) => {
                            const c = t.color
                                ? { bg: t.color, fg: 'inherit', border: 'transparent' }
                                : tagColor(t.name)
                            const isEditing = editing === t.name
                            const isColorPickerOpen = colorPickerOpen === t.name
                            const isMergeFromActive = mergeFrom === t.name
                            const isMergeTarget = mergeFrom !== null && mergeFrom !== t.name

                            return (
                                <li key={t.name} className="space-y-2 px-3 py-2">
                                    <div className="flex items-center gap-2">
                                        {isEditing ? (
                                            <input
                                                autoFocus
                                                value={draftName}
                                                onChange={(e) => setDraftName(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' && draftName.trim() && draftName.trim() !== t.name) {
                                                        renameMutation.mutate({ name: t.name, newName: draftName.trim() })
                                                    } else if (e.key === 'Escape') {
                                                        setEditing(null)
                                                        setDraftName('')
                                                    }
                                                }}
                                                onBlur={() => {
                                                    if (draftName.trim() && draftName.trim() !== t.name) {
                                                        renameMutation.mutate({ name: t.name, newName: draftName.trim() })
                                                    } else {
                                                        setEditing(null)
                                                        setDraftName('')
                                                    }
                                                }}
                                                className="h-7 flex-1 rounded-md border border-input bg-background px-2 text-sm outline-none focus:ring-1 focus:ring-ring/40"
                                            />
                                        ) : (
                                            <span
                                                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium"
                                                style={{
                                                    backgroundColor: c.bg,
                                                    color: c.fg,
                                                    borderColor: c.border,
                                                }}
                                            >
                                                #{t.name}
                                            </span>
                                        )}
                                        {t.namespace === 'auto' && (
                                            <span className="text-[10px] text-amber-600 dark:text-amber-400">AI</span>
                                        )}
                                        <span className="text-[11px] text-muted-foreground">
                                            {t.count} {locale === 'zh' ? '篇' : 'docs'}
                                        </span>

                                        <div className="ml-auto flex items-center gap-1">
                                            {isMergeTarget ? (
                                                <button
                                                    onClick={() => mergeMutation.mutate({ from: mergeFrom!, to: t.name })}
                                                    disabled={mergeMutation.isPending}
                                                    className="rounded-md bg-amber-500 px-2 py-1 text-[11px] font-medium text-white hover:bg-amber-600 disabled:opacity-60"
                                                >
                                                    {locale === 'zh' ? `合并到此` : 'Merge here'}
                                                </button>
                                            ) : (
                                                <>
                                                    {!isEditing && (
                                                        <IconBtn
                                                            label={locale === 'zh' ? '重命名' : 'Rename'}
                                                            onClick={() => {
                                                                setEditing(t.name)
                                                                setDraftName(t.name)
                                                            }}
                                                        >
                                                            <Pencil className="h-3.5 w-3.5" />
                                                        </IconBtn>
                                                    )}
                                                    <IconBtn
                                                        label={locale === 'zh' ? '改色' : 'Recolor'}
                                                        onClick={() => setColorPickerOpen(isColorPickerOpen ? null : t.name)}
                                                    >
                                                        <Palette className="h-3.5 w-3.5" />
                                                    </IconBtn>
                                                    <IconBtn
                                                        label={
                                                            isMergeFromActive
                                                                ? locale === 'zh'
                                                                    ? '取消合并'
                                                                    : 'Cancel merge'
                                                                : locale === 'zh'
                                                                  ? '合并'
                                                                  : 'Merge'
                                                        }
                                                        active={isMergeFromActive}
                                                        onClick={() => setMergeFrom(isMergeFromActive ? null : t.name)}
                                                    >
                                                        {isMergeFromActive ? (
                                                            <X className="h-3.5 w-3.5" />
                                                        ) : (
                                                            <Merge className="h-3.5 w-3.5" />
                                                        )}
                                                    </IconBtn>
                                                    <IconBtn
                                                        label={locale === 'zh' ? '删除' : 'Delete'}
                                                        destructive
                                                        onClick={() => {
                                                            if (
                                                                confirm(
                                                                    locale === 'zh'
                                                                        ? `从所有文档中删除标签「${t.name}」？`
                                                                        : `Delete tag "${t.name}" from all documents?`,
                                                                )
                                                            ) {
                                                                deleteMutation.mutate(t.name)
                                                            }
                                                        }}
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </IconBtn>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    {/* 改色 picker */}
                                    {isColorPickerOpen && (
                                        <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-border/40 bg-muted/30 p-2">
                                            {COLOR_PRESETS.map((p) => (
                                                <button
                                                    key={p.label}
                                                    onClick={() => recolorMutation.mutate({ name: t.name, color: p.color })}
                                                    disabled={recolorMutation.isPending}
                                                    className="flex h-6 w-6 items-center justify-center rounded-full border border-border/40 transition-transform hover:scale-110 disabled:opacity-60"
                                                    style={{
                                                        background: p.color || 'repeating-linear-gradient(45deg,#e5e5e5 0 4px,#fff 4px 8px)',
                                                    }}
                                                    title={p.label}
                                                >
                                                    {p.color === (t.color ?? '') && <Check className="h-3 w-3 text-foreground" />}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </li>
                            )
                        })}
                    </ul>
                )}

                <div className="flex justify-end pt-2">
                    <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
                        {locale === 'zh' ? '关闭' : 'Close'}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}

function IconBtn({
    children,
    label,
    onClick,
    active = false,
    destructive = false,
}: {
    children: React.ReactNode
    label: string
    onClick: () => void
    active?: boolean
    destructive?: boolean
}) {
    const tone = destructive
        ? 'text-muted-foreground/60 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30'
        : active
          ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
          : 'text-muted-foreground/60 hover:bg-muted hover:text-foreground'
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            onClick={onClick}
            className={`rounded-md p-1 transition-colors ${tone}`}
        >
            {children}
        </button>
    )
}
