'use client'

// V2 收藏书签浮层：右上抽屉，列出当前项目的全部 bookmarks，点击 jump。
// 跟 _legacy/components/BookmarkPanel.tsx 互不相干，是 V2 自己的实现。
import { X, Star, Trash2, Loader2, ExternalLink } from 'lucide-react'
import type { GraphBookmark } from '@/lib/api'

interface BookmarkPanelProps {
    bookmarks: GraphBookmark[]
    loading: boolean
    error: string | null
    onJump: (qname: string) => void
    onDelete: (bookmarkId: string) => void
    onClose: () => void
    locale: string
}

export function BookmarkPanel({ bookmarks, loading, error, onJump, onDelete, onClose, locale }: BookmarkPanelProps) {
    const isZh = locale === 'zh'
    return (
        <aside className="flex h-full min-h-0 w-[340px] shrink-0 flex-col border-l border-border/40 bg-card">
            <header className="flex shrink-0 items-center justify-between border-b border-border/40 px-4 py-2">
                <div className="flex items-center gap-2">
                    <Star className="h-3.5 w-3.5 text-amber-500" />
                    <span className="text-sm font-medium text-foreground">
                        {isZh ? '收藏书签' : 'Bookmarks'}
                    </span>
                    {bookmarks.length > 0 && (
                        <span className="rounded-full bg-muted px-1.5 text-[10px] font-mono text-muted-foreground">
                            {bookmarks.length}
                        </span>
                    )}
                </div>
                <button
                    type="button"
                    aria-label={isZh ? '关闭' : 'Close'}
                    onClick={onClose}
                    className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {loading && (
                    <div className="flex h-32 items-center justify-center gap-2 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span className="text-xs">{isZh ? '加载中…' : 'Loading…'}</span>
                    </div>
                )}
                {error && (
                    <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                        {error}
                    </div>
                )}
                {!loading && !error && bookmarks.length === 0 && (
                    <div className="px-3 py-8 text-center">
                        <Star className="mx-auto mb-2 h-8 w-8 text-muted-foreground/30" />
                        <p className="text-xs text-muted-foreground">
                            {isZh
                                ? '还没有收藏。点击节点详情里的 ⭐ 按钮添加。'
                                : 'No bookmarks yet. Click the ⭐ in node details to add.'}
                        </p>
                    </div>
                )}
                {!loading && bookmarks.map((bm) => (
                    <div
                        key={bm.id}
                        className="group mb-1 flex items-start gap-2 rounded-md border border-border/30 bg-background/30 p-2 transition-colors hover:border-primary/40 hover:bg-primary/5"
                    >
                        <Star className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" aria-hidden />
                        <button
                            type="button"
                            onClick={() => onJump(bm.node_qname)}
                            className="flex-1 min-w-0 text-left"
                            title={isZh ? '跳转到节点' : 'Jump to node'}
                        >
                            <div className="truncate text-xs font-medium text-foreground">
                                {bm.label || bm.node_qname}
                            </div>
                            <div className="truncate font-mono text-[10px] text-muted-foreground">
                                {bm.node_qname}
                            </div>
                            {bm.tags && bm.tags.length > 0 && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                    {bm.tags.map((tag) => (
                                        <span
                                            key={tag}
                                            className="rounded bg-muted px-1 py-px text-[9px] uppercase tracking-wider text-muted-foreground"
                                        >
                                            {tag}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                            <button
                                type="button"
                                onClick={() => onJump(bm.node_qname)}
                                aria-label={isZh ? '跳转' : 'Jump'}
                                title={isZh ? '跳转到节点' : 'Jump to node'}
                                className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            >
                                <ExternalLink className="h-3 w-3" />
                            </button>
                            <button
                                type="button"
                                onClick={() => onDelete(bm.id)}
                                aria-label={isZh ? '删除' : 'Delete'}
                                title={isZh ? '删除收藏' : 'Delete bookmark'}
                                className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
                            >
                                <Trash2 className="h-3 w-3" />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </aside>
    )
}
