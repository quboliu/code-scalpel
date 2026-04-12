'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, FileText, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocumentItem } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

export default function CollectionDetailPage() {
    const { locale } = useI18n()
    const params = useParams()
    const router = useRouter()
    const collectionId = params.collectionId as string
    const queryClient = useQueryClient()
    const [newTitle, setNewTitle] = useState('')
    const [creating, setCreating] = useState(false)

    const collectionQuery = useQuery({
        queryKey: ['doc-collection', collectionId],
        queryFn: () => api.docCollections.get(collectionId),
    })

    const documentsQuery = useQuery({
        queryKey: ['doc-collection-documents', collectionId],
        queryFn: () => api.docCollections.listDocuments(collectionId),
    })

    const createMutation = useMutation({
        mutationFn: (title: string) => api.docCollections.createDocument(collectionId, { title }),
        onSuccess: (doc) => {
            queryClient.invalidateQueries({ queryKey: ['doc-collection-documents', collectionId] })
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
            toast.success(locale === 'zh' ? '已删除' : 'Deleted')
        },
    })

    const documents: DocumentItem[] = documentsQuery.data?.documents || []
    const collection = collectionQuery.data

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

            <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                    {locale === 'zh' ? `${documents.length} 份文档` : `${documents.length} document${documents.length !== 1 ? 's' : ''}`}
                </p>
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
                        {locale === 'zh' ? '这个文档集还没有文档' : 'No documents yet'}
                    </p>
                </div>
            ) : (
                <div className="divide-y divide-border/40 rounded-xl border border-border/70 bg-card">
                    {documents.map((doc) => (
                        <div key={doc.id} className="group flex items-center justify-between px-4 py-3 hover:bg-muted/30">
                            <Link
                                href={`/doc-collections/${collectionId}/documents/${doc.id}`}
                                className="flex flex-1 items-center gap-3 min-w-0"
                            >
                                <FileText className="h-4 w-4 shrink-0 text-muted-foreground/60" />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-foreground">
                                        {doc.icon ? `${doc.icon} ` : ''}{doc.title}
                                    </p>
                                    <p className="text-[11px] text-muted-foreground/60">
                                        {formatDate(doc.updated_at, locale)} · {doc.word_count} {locale === 'zh' ? '字' : 'words'}
                                    </p>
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
