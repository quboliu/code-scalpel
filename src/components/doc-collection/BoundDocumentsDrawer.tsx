'use client'

import { X } from 'lucide-react'
import { type BoundParadigmDocument } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'

export function BoundDocumentsDrawer({
    open,
    documents,
    isLoading,
    onClose,
    onOpenDocument,
}: {
    open: boolean
    documents: BoundParadigmDocument[]
    isLoading: boolean
    onClose: () => void
    onOpenDocument: (id: string) => void
}) {
    if (!open) return null
    return (
        <div className="fixed inset-0 z-40">
            <button type="button" className="absolute inset-0 bg-black/20" aria-label="关闭绑定文档抽屉" onClick={onClose} />
            <aside className="absolute right-0 top-0 flex h-full w-[380px] max-w-[92vw] flex-col border-l border-black/10 bg-white shadow-xl">
                <div className="flex h-12 items-center justify-between border-b border-black/[0.08] px-4">
                    <div>
                        <h3 className="text-sm font-semibold text-neutral-800">绑定文档</h3>
                        <p className="text-xs text-neutral-400">{documents.length} 篇反向绑定</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <ScrollArea className="min-h-0 flex-1">
                    <div className="space-y-2 p-4">
                        {isLoading ? (
                            <>
                                <Skeleton className="h-16 rounded-lg" />
                                <Skeleton className="h-16 rounded-lg" />
                            </>
                        ) : documents.length === 0 ? (
                            <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                                暂无 Document 绑定这份范式。
                            </p>
                        ) : (
                            documents.map((document) => (
                                <button
                                    key={document.id}
                                    type="button"
                                    onClick={() => onOpenDocument(document.id)}
                                    className="w-full rounded-lg border border-border/70 p-3 text-left transition hover:bg-[#fff7dc]/60"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="truncate text-sm font-medium">{document.title}</span>
                                        <Badge variant={document.is_outdated ? 'warning' : 'outline'}>
                                            {document.is_outdated ? '已落后' : `v${document.version_no}`}
                                        </Badge>
                                    </div>
                                    <p className="mt-1 break-all text-[11px] text-muted-foreground">
                                        bound_template_version_id: {document.bound_template_version_id}
                                    </p>
                                </button>
                            ))
                        )}
                    </div>
                </ScrollArea>
            </aside>
        </div>
    )
}
