'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, FolderPlus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocumentCollection } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

export default function DocCollectionsPage() {
    const { locale } = useI18n()
    const queryClient = useQueryClient()
    const [newName, setNewName] = useState('')
    const [creating, setCreating] = useState(false)

    const collectionsQuery = useQuery({
        queryKey: ['doc-collections'],
        queryFn: () => api.docCollections.list(),
    })

    const createMutation = useMutation({
        mutationFn: (name: string) => api.docCollections.create({ name }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['doc-collections'] })
            setNewName('')
            setCreating(false)
            toast.success(locale === 'zh' ? '已创建文档集' : 'Collection created')
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed'),
    })

    const deleteMutation = useMutation({
        mutationFn: (id: string) => api.docCollections.delete(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['doc-collections'] })
            toast.success(locale === 'zh' ? '已删除' : 'Deleted')
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed'),
    })

    const collections: DocumentCollection[] = collectionsQuery.data?.collections || []

    return (
        <div className="space-y-6 p-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        {locale === 'zh' ? '文档集' : 'Document Collections'}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {locale === 'zh'
                            ? '基于 Plate 的块编辑器，用于组织长文与知识笔记'
                            : 'Block editor powered by Plate for long-form notes'}
                    </p>
                </div>
                {!creating ? (
                    <Button size="sm" onClick={() => setCreating(true)}>
                        <FolderPlus className="mr-1.5 h-3.5 w-3.5" />
                        {locale === 'zh' ? '新建文档集' : 'New Collection'}
                    </Button>
                ) : (
                    <div className="flex items-center gap-2">
                        <input
                            autoFocus
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && newName.trim()) createMutation.mutate(newName.trim())
                                if (e.key === 'Escape') {
                                    setCreating(false)
                                    setNewName('')
                                }
                            }}
                            placeholder={locale === 'zh' ? '名称' : 'Name'}
                            className="h-9 w-48 rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-ring/40"
                        />
                        <Button
                            size="sm"
                            onClick={() => newName.trim() && createMutation.mutate(newName.trim())}
                            isLoading={createMutation.isPending}
                        >
                            {locale === 'zh' ? '创建' : 'Create'}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => { setCreating(false); setNewName('') }}>
                            {locale === 'zh' ? '取消' : 'Cancel'}
                        </Button>
                    </div>
                )}
            </div>

            {collectionsQuery.isLoading ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {[...Array(3)].map((_, i) => (
                        <Skeleton key={i} className="h-32 rounded-xl" />
                    ))}
                </div>
            ) : collections.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-10 text-center">
                    <BookOpen className="mx-auto h-10 w-10 text-muted-foreground/40" />
                    <p className="mt-3 text-sm text-muted-foreground">
                        {locale === 'zh' ? '还没有文档集，点击右上角新建' : 'No collections yet — click New above'}
                    </p>
                </div>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {collections.map((c) => (
                        <div
                            key={c.id}
                            className={`group relative rounded-xl border bg-card p-4 transition-colors ${
                                c.slug === 'default'
                                    ? 'border-foreground/30 ring-1 ring-foreground/10'
                                    : 'border-border/70 hover:border-foreground/30'
                            }`}
                        >
                            <Link href={`/doc-collections/${c.id}`} className="block">
                                <div className="mb-2 flex items-center gap-2">
                                    <span className="text-lg">{c.icon || '📘'}</span>
                                    <h3 className="truncate text-base font-semibold text-foreground">{c.name}</h3>
                                </div>
                                {c.slug === 'default' && (
                                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                        {locale === 'zh' ? '内置' : 'Built-in'}
                                    </p>
                                )}
                                {c.description && (
                                    <p className="mb-3 line-clamp-2 text-xs text-muted-foreground">{c.description}</p>
                                )}
                                <p className="text-[11px] text-muted-foreground/60">
                                    {formatDate(c.updated_at, locale)}
                                </p>
                            </Link>
                            {c.slug !== 'default' && (
                                <button
                                    onClick={(e) => {
                                        e.preventDefault()
                                        if (confirm(locale === 'zh' ? `删除「${c.name}」及其所有文档？` : `Delete "${c.name}" and all documents?`)) {
                                            deleteMutation.mutate(c.id)
                                        }
                                    }}
                                    className="absolute right-3 top-3 rounded p-1 text-muted-foreground/40 opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                                    aria-label="delete"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
