'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Plus, Tag, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocumentItem } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

/**
 * Flat document view: every document is shown in one list, organized only by
 * tags. The underlying "default collection" is created lazily by the backend
 * (`ListCollections` ensures one exists per user) and is invisible to the
 * user — there is no folder or collection chooser.
 */
export default function DocCollectionsPage() {
    const { locale } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()
    const [newTitle, setNewTitle] = useState('')
    const [creating, setCreating] = useState(false)
    const [activeTag, setActiveTag] = useState<string | null>(null)

    // Resolve the user's (lazily-created) default collection ID.
    const collectionsQuery = useQuery({
        queryKey: ['doc-collections-resolve-default'],
        queryFn: () => api.docCollections.list(),
    })
    const defaultCollectionId = useMemo(() => {
        const list = collectionsQuery.data?.collections || []
        const found = list.find((c) => c.slug === 'default') || list[0]
        return found?.id
    }, [collectionsQuery.data])

    const documentsQuery = useQuery({
        enabled: !!defaultCollectionId,
        queryKey: ['doc-flat', defaultCollectionId, activeTag],
        queryFn: () =>
            api.docCollections.listDocuments(defaultCollectionId!, activeTag ? { tag: activeTag } : undefined),
    })

    const tagsQuery = useQuery({
        enabled: !!defaultCollectionId,
        queryKey: ['doc-flat-tags', defaultCollectionId],
        queryFn: () => api.docCollections.listTags(defaultCollectionId!),
    })

    const createMutation = useMutation({
        mutationFn: (title: string) =>
            api.docCollections.createDocument(defaultCollectionId!, { title }),
        onSuccess: (doc) => {
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            setNewTitle('')
            setCreating(false)
            router.push(`/doc-collections/${doc.id}`)
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed'),
    })

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.documents.delete(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            queryClient.invalidateQueries({ queryKey: ['doc-flat-tags'] })
            toast.success(locale === 'zh' ? '已删除' : 'Deleted')
        },
    })

    const documents: DocumentItem[] = documentsQuery.data?.documents || []
    const tags = tagsQuery.data?.tags || []
    const isLoading = collectionsQuery.isLoading || documentsQuery.isLoading

    return (
        <div className="space-y-6 p-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        {locale === 'zh' ? '文档集' : 'Documents'}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {locale === 'zh'
                            ? '所有文档平铺管理，使用标签组织'
                            : 'All documents in one flat list, organized by tags'}
                    </p>
                </div>
                {!creating ? (
                    <Button size="sm" onClick={() => setCreating(true)} disabled={!defaultCollectionId}>
                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                        {locale === 'zh' ? '新建文档' : 'New Document'}
                    </Button>
                ) : (
                    <div className="flex items-center gap-2">
                        <input
                            autoFocus
                            value={newTitle}
                            onChange={(e) => setNewTitle(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && newTitle.trim()) createMutation.mutate(newTitle.trim())
                                if (e.key === 'Escape') { setCreating(false); setNewTitle('') }
                            }}
                            placeholder={locale === 'zh' ? '标题' : 'Title'}
                            className="h-9 w-64 rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-ring/40"
                        />
                        <Button
                            size="sm"
                            onClick={() => newTitle.trim() && createMutation.mutate(newTitle.trim())}
                            isLoading={createMutation.isPending}
                        >
                            {locale === 'zh' ? '创建' : 'Create'}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => { setCreating(false); setNewTitle('') }}>
                            {locale === 'zh' ? '取消' : 'Cancel'}
                        </Button>
                    </div>
                )}
            </div>

            {/* Tag filter bar */}
            {tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-muted/20 p-3">
                    <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        <Tag className="h-3 w-3" />
                        {locale === 'zh' ? '标签' : 'Tags'}
                    </span>
                    <button
                        onClick={() => setActiveTag(null)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                            activeTag === null
                                ? 'bg-foreground text-background'
                                : 'bg-background text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        {locale === 'zh' ? '全部' : 'All'} <span className="opacity-60">{documents.length}</span>
                    </button>
                    {tags.map((t) => (
                        <button
                            key={t.name}
                            onClick={() => setActiveTag(t.name === activeTag ? null : t.name)}
                            className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                                activeTag === t.name
                                    ? 'bg-foreground text-background'
                                    : 'bg-background text-foreground/80 hover:text-foreground'
                            }`}
                        >
                            #{t.name} <span className="opacity-60">{t.count}</span>
                        </button>
                    ))}
                    {activeTag && (
                        <button
                            onClick={() => setActiveTag(null)}
                            className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                        >
                            <X className="h-3 w-3" /> {locale === 'zh' ? '清除' : 'Clear'}
                        </button>
                    )}
                </div>
            )}

            {isLoading ? (
                <div className="space-y-2">
                    {[...Array(5)].map((_, i) => (
                        <Skeleton key={i} className="h-14 rounded-lg" />
                    ))}
                </div>
            ) : documents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-10 text-center">
                    <FileText className="mx-auto h-10 w-10 text-muted-foreground/40" />
                    <p className="mt-3 text-sm text-muted-foreground">
                        {activeTag
                            ? locale === 'zh' ? `没有带「${activeTag}」标签的文档` : `No documents tagged "${activeTag}"`
                            : locale === 'zh' ? '还没有文档，点击右上角新建' : 'No documents yet — click New above'}
                    </p>
                </div>
            ) : (
                <div className="divide-y divide-border/40 rounded-xl border border-border/70 bg-card">
                    {documents.map((doc) => (
                        <div key={doc.id} className="group flex items-center justify-between px-4 py-3 hover:bg-muted/30">
                            <Link
                                href={`/doc-collections/${doc.id}`}
                                className="flex flex-1 items-center gap-3 min-w-0"
                            >
                                <FileText className="h-4 w-4 shrink-0 text-muted-foreground/60" />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-foreground">
                                        {doc.icon ? `${doc.icon} ` : ''}{doc.title}
                                    </p>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                        <span className="text-[11px] text-muted-foreground/60">
                                            {formatDate(doc.updated_at, locale)} · {doc.word_count} {locale === 'zh' ? '字' : 'words'}
                                        </span>
                                        {doc.tags?.slice(0, 6).map((t) => (
                                            <span key={t} className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground/70">
                                                #{t}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            </Link>
                            <button
                                onClick={() => {
                                    if (confirm(locale === 'zh' ? `删除「${doc.title}」？` : `Delete "${doc.title}"?`)) {
                                        deleteMutation.mutate(doc.id)
                                    }
                                }}
                                className="rounded p-1.5 text-muted-foreground/40 opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                                aria-label="delete"
                            >
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
