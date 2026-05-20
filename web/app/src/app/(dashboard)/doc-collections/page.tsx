'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Plus, Search, Tag, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocumentItem } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n, type Locale } from '@/lib/i18n'

/**
 * HuggingFace-Papers-style document browser (task 202605201028).
 * Every document is one card; the card surfaces a full-text preview so the
 * list itself reads like a wall of papers. Organised by tags + free search.
 */
export default function DocCollectionsPage() {
    const { locale } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()
    const [newTitle, setNewTitle] = useState('')
    const [creating, setCreating] = useState(false)
    const [activeTag, setActiveTag] = useState<string | null>(null)
    const [search, setSearch] = useState('')

    const collectionsQuery = useQuery({
        queryKey: ['doc-collections-resolve-default'],
        queryFn: () => api.docCollections.list(),
    })
    const defaultCollectionId = useMemo(() => {
        const list = collectionsQuery.data?.collections || []
        return (list.find((c) => c.slug === 'default') || list[0])?.id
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
        mutationFn: (title: string) => api.docCollections.createDocument(defaultCollectionId!, { title }),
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

    const allDocuments: DocumentItem[] = documentsQuery.data?.documents || []
    const tags = tagsQuery.data?.tags || []
    const isLoading = collectionsQuery.isLoading || documentsQuery.isLoading

    const documents = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return allDocuments
        return allDocuments.filter(
            (d) =>
                d.title.toLowerCase().includes(q) ||
                (d.markdown || '').toLowerCase().includes(q),
        )
    }, [allDocuments, search])

    return (
        <div className="space-y-6 p-6">
            {/* Header */}
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        {locale === 'zh' ? '文档集' : 'Documents'}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {locale === 'zh'
                            ? '浏览全部文档，点开查看全文与功能模块'
                            : 'Browse all documents — open one for the full text and modules'}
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

            {/* Search */}
            <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={locale === 'zh' ? '搜索文档标题或正文…' : 'Search documents…'}
                    className="h-9 w-full rounded-full border border-input bg-muted/40 pl-9 pr-4 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:bg-background focus:ring-2 focus:ring-ring/30"
                />
            </div>

            {/* Tag filter */}
            {tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        <Tag className="h-3 w-3" />
                        {locale === 'zh' ? '标签' : 'Tags'}
                    </span>
                    <button
                        onClick={() => setActiveTag(null)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                            activeTag === null
                                ? 'bg-foreground text-background'
                                : 'bg-muted text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        {locale === 'zh' ? '全部' : 'All'} <span className="opacity-60">{allDocuments.length}</span>
                    </button>
                    {tags.map((t) => (
                        <button
                            key={t.name}
                            onClick={() => setActiveTag(t.name === activeTag ? null : t.name)}
                            className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                                activeTag === t.name
                                    ? 'bg-foreground text-background'
                                    : 'bg-muted text-foreground/80 hover:text-foreground'
                            }`}
                        >
                            #{t.name} <span className="opacity-60">{t.count}</span>
                        </button>
                    ))}
                </div>
            )}

            {/* Card grid */}
            {isLoading ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {[...Array(6)].map((_, i) => (
                        <Skeleton key={i} className="h-[280px] rounded-xl" />
                    ))}
                </div>
            ) : documents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-12 text-center">
                    <FileText className="mx-auto h-10 w-10 text-muted-foreground/40" />
                    <p className="mt-3 text-sm text-muted-foreground">
                        {search.trim()
                            ? locale === 'zh' ? `没有匹配「${search.trim()}」的文档` : `No documents match "${search.trim()}"`
                            : activeTag
                              ? locale === 'zh' ? `没有带「${activeTag}」标签的文档` : `No documents tagged "${activeTag}"`
                              : locale === 'zh' ? '还没有文档，点击右上角新建' : 'No documents yet — click New above'}
                    </p>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {documents.map((doc) => (
                        <DocCard
                            key={doc.id}
                            doc={doc}
                            locale={locale}
                            onDelete={() => {
                                if (confirm(locale === 'zh' ? `删除「${doc.title}」？` : `Delete "${doc.title}"?`)) {
                                    deleteMutation.mutate(doc.id)
                                }
                            }}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}

/** Strip markdown syntax to a clean plain-text excerpt for the card preview. */
function plainExcerpt(markdown: string, maxChars = 600): string {
    const text = (markdown || '')
        .replace(/```[\s\S]*?```/g, ' ')        // fenced code
        .replace(/^#{1,6}\s+/gm, '')            // headings
        .replace(/[*_`>#|-]+/g, ' ')            // inline markers / table pipes
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')  // images
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // links -> text
        .replace(/\s+/g, ' ')
        .trim()
    return text.length > maxChars ? text.slice(0, maxChars) : text
}

function countModules(doc: DocumentItem): number {
    const att = doc.attachments || {}
    return ['structure', 'format', 'reasoning'].filter(
        (k) => typeof att[k] === 'string' && (att[k] as string).trim().length > 0,
    ).length
}

function DocCard({ doc, locale, onDelete }: { doc: DocumentItem; locale: Locale; onDelete: () => void }) {
    const excerpt = plainExcerpt(doc.markdown || '')
    const hasFramework = !!(doc.framework && doc.framework.trim())
    const modules = countModules(doc)

    return (
        <div className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-1 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <Link href={`/doc-collections/${doc.id}`} className="flex flex-1 flex-col">
                {/* Full-text preview pane */}
                <div className="relative h-[150px] overflow-hidden border-b border-border/40 bg-gradient-to-b from-muted/40 to-muted/10 px-4 py-3">
                    {excerpt ? (
                        <p className="text-[11px] leading-[1.55] text-muted-foreground/80 line-clamp-6">
                            {excerpt}
                        </p>
                    ) : (
                        <div className="flex h-full items-center justify-center">
                            <FileText className="h-8 w-8 text-muted-foreground/25" />
                        </div>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-card to-transparent" />
                </div>
                {/* Body */}
                <div className="flex flex-1 flex-col p-4">
                    <h3 className="line-clamp-2 text-sm font-semibold text-foreground">
                        {doc.icon ? `${doc.icon} ` : ''}{doc.title}
                    </h3>
                    <div className="mt-2 flex flex-1 flex-wrap items-center gap-1.5">
                        {doc.tags?.slice(0, 4).map((t) => (
                            <span key={t} className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground/70">
                                #{t}
                            </span>
                        ))}
                    </div>
                    <div className="mt-3 flex items-center gap-2 border-t border-border/30 pt-2 text-[11px] text-muted-foreground">
                        <span>{formatDate(doc.updated_at, locale)}</span>
                        <span>·</span>
                        <span>{doc.word_count} {locale === 'zh' ? '字' : 'words'}</span>
                        {hasFramework && (
                            <>
                                <span>·</span>
                                <span className="text-foreground/60">{locale === 'zh' ? '框架' : 'Framework'}</span>
                            </>
                        )}
                        {modules > 0 && (
                            <>
                                <span>·</span>
                                <span className="text-foreground/60">{modules} {locale === 'zh' ? '模块' : 'modules'}</span>
                            </>
                        )}
                    </div>
                </div>
            </Link>
            <button
                onClick={onDelete}
                className="absolute right-2 top-2 rounded-md bg-card/80 p-1.5 text-muted-foreground/50 opacity-0 backdrop-blur transition-opacity hover:text-destructive group-hover:opacity-100"
                aria-label="delete"
            >
                <Trash2 className="h-3.5 w-3.5" />
            </button>
        </div>
    )
}
