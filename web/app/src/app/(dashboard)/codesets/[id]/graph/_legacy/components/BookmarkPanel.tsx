'use client'

import { useMemo, useState } from 'react'
import { Star, X, Trash2, MapPin, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import type { GraphBookmark } from '@/lib/api'

type Props = {
    bookmarks: GraphBookmark[]
    loading?: boolean
    error?: string | null
    onJump: (qname: string) => void
    onDelete: (id: string) => void
    onClose: () => void
    locale: string
}

/**
 * "收藏书签" 面板（原型 §8）：
 *   显示当前项目下用户已星标的全部节点；
 *   按 tag 过滤；点击跳转 / 删除。
 *
 * 写操作通过右键菜单 "Add to Bookmarks" 触发；本面板只读 + 删除。
 */
export function BookmarkPanel({ bookmarks, loading, error, onJump, onDelete, onClose, locale }: Props) {
    const zh = locale === 'zh'
    const [tagFilter, setTagFilter] = useState<string | null>(null)
    const allTags = useMemo(() => {
        const s = new Set<string>()
        bookmarks.forEach(b => b.tags?.forEach(t => s.add(t)))
        return Array.from(s).sort()
    }, [bookmarks])
    const filtered = useMemo(() => {
        if (!tagFilter) return bookmarks
        return bookmarks.filter(b => (b.tags || []).includes(tagFilter))
    }, [bookmarks, tagFilter])

    return (
        <div className="absolute right-3 top-3 z-20 w-72 rounded-lg border bg-card shadow-lg">
            <div className="flex items-center justify-between border-b px-3 py-2">
                <div className="flex items-center gap-2">
                    <Star className="h-4 w-4 text-amber-500" />
                    <span className="text-sm font-semibold">
                        {zh ? '收藏书签' : 'Bookmarks'}
                    </span>
                    <Badge variant="secondary" className="text-[10px]">{filtered.length}</Badge>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    title={zh ? '关闭' : 'Close'}
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>

            {/* Tag filter chips */}
            {allTags.length > 0 && (
                <div className="flex flex-wrap gap-1 border-b px-3 py-1.5">
                    <button
                        type="button"
                        onClick={() => setTagFilter(null)}
                        className={`rounded-full border px-2 py-0.5 text-[10px] transition-colors ${tagFilter === null ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-muted'}`}
                    >
                        {zh ? '全部' : 'All'}
                    </button>
                    {allTags.map(tag => (
                        <button
                            key={tag}
                            type="button"
                            onClick={() => setTagFilter(tag === tagFilter ? null : tag)}
                            className={`rounded-full border px-2 py-0.5 text-[10px] transition-colors ${tag === tagFilter ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-muted'}`}
                        >
                            {tag}
                        </button>
                    ))}
                </div>
            )}

            <div className="max-h-72 overflow-y-auto">
                {loading && (
                    <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
                        <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                        {zh ? '加载…' : 'Loading…'}
                    </div>
                )}
                {error && !loading && (
                    <div className="px-3 py-3 text-xs text-destructive">{error}</div>
                )}
                {!loading && !error && filtered.length === 0 && (
                    <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                        {zh
                            ? '暂无收藏。右键节点 → "添加到书签" 创建第一条。'
                            : 'No bookmarks yet. Right-click a node → "Add to Bookmarks".'}
                    </div>
                )}
                {!loading && !error && filtered.map(bm => (
                    <div key={bm.id} className="group flex items-start gap-2 border-t px-3 py-2 hover:bg-muted/40">
                        <button
                            type="button"
                            onClick={() => onJump(bm.node_qname)}
                            className="min-w-0 flex-1 text-left"
                            title={bm.node_qname}
                        >
                            <div className="flex items-center gap-1 text-xs font-medium text-foreground">
                                <MapPin className="h-3 w-3 shrink-0 text-emerald-500" />
                                <span className="truncate">{bm.label || bm.node_qname.split('.').pop()}</span>
                            </div>
                            <div className="truncate text-[10px] text-muted-foreground">{bm.node_qname}</div>
                            {(bm.tags?.length ?? 0) > 0 && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                    {bm.tags.map(t => (
                                        <span key={t} className="rounded-full border border-border bg-background px-1.5 py-0.5 text-[9px] text-muted-foreground">{t}</span>
                                    ))}
                                </div>
                            )}
                            {bm.notes && (
                                <div className="mt-1 truncate text-[10px] italic text-muted-foreground">{bm.notes}</div>
                            )}
                        </button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onDelete(bm.id)}
                            className="h-6 w-6 shrink-0 p-0 text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100"
                            title={zh ? '删除' : 'Delete'}
                        >
                            <Trash2 className="h-3 w-3" />
                        </Button>
                    </div>
                ))}
            </div>
        </div>
    )
}
