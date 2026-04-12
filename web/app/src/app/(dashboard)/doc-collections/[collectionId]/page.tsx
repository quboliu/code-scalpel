'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, FileText, FolderTree, LayoutList, Plus, Tag, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocumentItem } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

type ViewMode = 'flat' | 'tree'

export default function CollectionDetailPage() {
    const { locale } = useI18n()
    const params = useParams()
    const router = useRouter()
    const collectionId = params.collectionId as string
    const queryClient = useQueryClient()
    const [newTitle, setNewTitle] = useState('')
    const [creating, setCreating] = useState(false)
    const [activeTag, setActiveTag] = useState<string | null>(null)
    const [viewMode, setViewMode] = useState<ViewMode>('flat')

    const collectionQuery = useQuery({
        queryKey: ['doc-collection', collectionId],
        queryFn: () => api.docCollections.get(collectionId),
    })

    const documentsQuery = useQuery({
        queryKey: ['doc-collection-documents', collectionId, activeTag],
        queryFn: () => api.docCollections.listDocuments(collectionId, activeTag ? { tag: activeTag } : undefined),
    })

    const tagsQuery = useQuery({
        queryKey: ['doc-collection-tags', collectionId],
        queryFn: () => api.docCollections.listTags(collectionId),
    })

    const createMutation = useMutation({
        mutationFn: (title: string) => api.docCollections.createDocument(collectionId, { title }),
        onSuccess: (doc) => {
            queryClient.invalidateQueries({ queryKey: ['doc-collection-documents', collectionId] })
            queryClient.invalidateQueries({ queryKey: ['doc-collection-tags', collectionId] })
            setNewTitle('')
            setCreating(false)
            router.push(`/doc-collections/${collectionId}/documents/${doc.id}`)
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed'),
    })

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.documents.delete(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['doc-collection-documents', collectionId] })
            queryClient.invalidateQueries({ queryKey: ['doc-collection-tags', collectionId] })
            toast.success(locale === 'zh' ? '已删除' : 'Deleted')
        },
    })

    const documents: DocumentItem[] = documentsQuery.data?.documents || []
    const tags = tagsQuery.data?.tags || []
    const collection = collectionQuery.data

    // For tree view: group by parent_id
    const tree = useMemo(() => {
        if (viewMode !== 'tree') return null
        const roots: DocumentItem[] = []
        const childrenMap = new Map<string, DocumentItem[]>()
        for (const doc of documents) {
            if (doc.parent_id) {
                const arr = childrenMap.get(doc.parent_id) || []
                arr.push(doc)
                childrenMap.set(doc.parent_id, arr)
            } else {
                roots.push(doc)
            }
        }
        return { roots, childrenMap }
    }, [viewMode, documents])

    const renderDoc = (doc: DocumentItem, depth = 0) => (
        <div key={doc.id}>
            <div
                className="group flex items-center justify-between border-b border-border/40 px-4 py-3 last:border-b-0 hover:bg-muted/30"
                style={{ paddingLeft: `${16 + depth * 20}px` }}
            >
                <Link
                    href={`/doc-collections/${collectionId}/documents/${doc.id}`}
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
                            {doc.tags?.slice(0, 4).map((t) => (
                                <span key={t} className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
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
            {tree && tree.childrenMap.get(doc.id)?.map((child) => renderDoc(child, depth + 1))}
        </div>
    )

    return (
        <div className="space-y-6 p-6">
            <div className="flex items-center gap-3">
                <Link
                    href="/doc-collections"
                    className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                </Link>
                {collectionQuery.isLoading ? (
                    <Skeleton className="h-7 w-48" />
                ) : collection ? (
                    <>
                        <span className="text-lg">{collection.icon || '📘'}</span>
                        <h1 className="text-xl font-bold tracking-tight text-foreground">{collection.name}</h1>
                    </>
                ) : (
                    <span className="text-destructive">Not found</span>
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
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-background text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        {locale === 'zh' ? '全部' : 'All'}
                    </button>
                    {tags.map((t) => (
                        <button
                            key={t.name}
                            onClick={() => setActiveTag(t.name === activeTag ? null : t.name)}
                            className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                                activeTag === t.name
                                    ? 'bg-primary text-primary-foreground'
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

            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <p className="text-sm text-muted-foreground">
                        {locale === 'zh' ? `${documents.length} 份文档` : `${documents.length} document${documents.length !== 1 ? 's' : ''}`}
                        {activeTag && <span className="ml-1 text-primary">· #{activeTag}</span>}
                    </p>
                    <div className="flex overflow-hidden rounded-md border border-border">
                        <button
                            onClick={() => setViewMode('flat')}
                            className={`flex items-center gap-1 px-2.5 py-1 text-xs ${viewMode === 'flat' ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                            title={locale === 'zh' ? '平铺视图（默认）' : 'Flat view (default)'}
                        >
                            <LayoutList className="h-3 w-3" />
                            {locale === 'zh' ? '平铺' : 'Flat'}
                        </button>
                        <button
                            onClick={() => setViewMode('tree')}
                            className={`flex items-center gap-1 px-2.5 py-1 text-xs ${viewMode === 'tree' ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                            title={locale === 'zh' ? '层级视图（按父子关系）' : 'Tree view (hierarchical)'}
                        >
                            <FolderTree className="h-3 w-3" />
                            {locale === 'zh' ? '层级' : 'Tree'}
                        </button>
                    </div>
                </div>
                {!creating ? (
                    <Button size="sm" onClick={() => setCreating(true)}>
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

            {documentsQuery.isLoading ? (
                <div className="space-y-2">
                    {[...Array(3)].map((_, i) => (
                        <Skeleton key={i} className="h-14 rounded-lg" />
                    ))}
                </div>
            ) : documents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-10 text-center">
                    <FileText className="mx-auto h-10 w-10 text-muted-foreground/40" />
                    <p className="mt-3 text-sm text-muted-foreground">
                        {activeTag
                            ? locale === 'zh' ? `没有带「${activeTag}」标签的文档` : `No documents tagged "${activeTag}"`
                            : locale === 'zh' ? '这个文档集还没有文档' : 'No documents yet'}
                    </p>
                </div>
            ) : (
                <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                    {viewMode === 'tree' && tree
                        ? tree.roots.map((doc) => renderDoc(doc, 0))
                        : documents.map((doc) => renderDoc(doc, 0))}
                </div>
            )}
        </div>
    )
}
