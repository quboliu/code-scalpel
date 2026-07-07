'use client'

import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Layers3, Loader2, Lock, Plus, Search, UploadCloud } from 'lucide-react'
import { toast } from 'sonner'
import { api, type ParadigmListItem } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuthStore } from '@/stores/useAuthStore'
import { paradigmMarkdownSummary } from './paradigmMarkdown'

export function ParadigmGallery({
    onCreate,
    onOpen,
}: {
    onCreate: () => void
    onOpen: (templateId: string) => void
}) {
    const queryClient = useQueryClient()
    const currentUserId = useAuthStore((s) => s.user?.id)
    const [search, setSearch] = useState('')
    const [publishingId, setPublishingId] = useState<string | null>(null)
    const paradigmsQuery = useQuery({
        queryKey: ['doc-creation-paradigms'],
        queryFn: () => api.docCreation.paradigms.list(),
    })

    const paradigms = useMemo(() => paradigmsQuery.data?.paradigms ?? [], [paradigmsQuery.data?.paradigms])
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return paradigms
        return paradigms.filter((paradigm) => {
            const summary = paradigmMarkdownSummary(paradigm.default_version?.body_markdown)
            return (
                paradigm.name.toLowerCase().includes(q) ||
                paradigm.slug.toLowerCase().includes(q) ||
                (paradigm.description ?? '').toLowerCase().includes(q) ||
                summary.toLowerCase().includes(q)
            )
        })
    }, [paradigms, search])

    const togglePublish = async (paradigm: ParadigmListItem) => {
        if (publishingId) return
        const isPublished = isParadigmPublished(paradigm)
        setPublishingId(paradigm.id)
        try {
            if (isPublished) {
                await api.docCreation.paradigms.unpublish(paradigm.id)
                toast.success(`已撤回「${paradigm.name}」`)
            } else {
                await api.docCreation.paradigms.publish(paradigm.id)
                toast.success(`已发布「${paradigm.name}」`)
            }
            queryClient.invalidateQueries({ queryKey: ['doc-creation-paradigms'] })
            queryClient.invalidateQueries({ queryKey: ['doc-creation-paradigm', paradigm.id] })
        } catch (err) {
            toast.error(err instanceof Error ? err.message : '发布状态更新失败')
        } finally {
            setPublishingId(null)
        }
    }

    return (
        <div className="space-y-5">
            {/* 紧凑工具条：搜索 + 计数 + 新建（去掉与「Document 知识库」重复的二级标题，压薄头部） */}
            <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[180px] max-w-md flex-1">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="搜索范式名称、slug 或正文摘要"
                        className="h-9 rounded-full bg-muted/40 pl-9"
                    />
                </div>
                <Badge variant="outline" className="shrink-0">{paradigms.length} 份范式</Badge>
                <Button type="button" size="sm" onClick={onCreate} className="shrink-0 gap-1.5">
                    <Plus className="h-3.5 w-3.5" />
                    新建范式
                </Button>
            </div>

            {paradigmsQuery.isLoading ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {[0, 1, 2, 3, 4, 5].map((item) => (
                        <Skeleton key={item} className="h-[240px] rounded-xl" />
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-12 text-center">
                    <Layers3 className="mx-auto h-10 w-10 text-muted-foreground/40" />
                    <p className="mt-3 text-sm text-muted-foreground">
                        {search.trim() ? `没有匹配「${search.trim()}」的范式` : '还没有写作范式'}
                    </p>
                    <Button type="button" size="sm" onClick={onCreate} className="mt-4 gap-1.5">
                        <Plus className="h-3.5 w-3.5" />
                        新建范式
                    </Button>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((paradigm) => (
                        <ParadigmGalleryCard
                            key={paradigm.id}
                            paradigm={paradigm}
                            onOpen={() => onOpen(paradigm.id)}
                            canPublish={Boolean(currentUserId && paradigm.owner_id === currentUserId)}
                            isPublishing={publishingId === paradigm.id}
                            onTogglePublish={() => togglePublish(paradigm)}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}

function ParadigmGalleryCard({
    paradigm,
    onOpen,
    canPublish,
    isPublishing,
    onTogglePublish,
}: {
    paradigm: ParadigmListItem
    onOpen: () => void
    canPublish: boolean
    isPublishing: boolean
    onTogglePublish: () => void
}) {
    const summary =
        paradigmMarkdownSummary(paradigm.default_version?.body_markdown) ||
        paradigm.default_version?.paradigm?.guidance ||
        paradigm.description ||
        paradigm.slug
    const published = isParadigmPublished(paradigm)
    const hasUnpublishedChanges = hasParadigmUnpublishedChanges(paradigm)

    return (
        <article
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onOpen()
                }
            }}
            className="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-1 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)] focus-visible:ring-2 focus-visible:ring-ring/40"
        >
            <div
                onClick={onOpen}
                className="flex h-full min-h-[180px] flex-col text-left outline-none"
            >
                {/* 去封面色条，图标内联（左上中性图标块 + 标题同排） */}
                <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/50 bg-muted/40 text-muted-foreground">
                            <Layers3 className="h-5 w-5" />
                        </div>
                        <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                            <h3 className="line-clamp-2 pt-0.5 text-[15px] font-semibold leading-snug text-foreground">
                                {paradigm.name}
                            </h3>
                            <Badge variant={published ? 'secondary' : 'outline'}>
                                {published ? '已发布' : '草稿'}
                            </Badge>
                        </div>
                    </div>
                    <p className="mt-3 line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">
                        {summary || '未提供范式摘要'}
                    </p>
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border/30 pt-3 text-[11px] text-muted-foreground">
                        <Badge variant="outline">v{paradigm.default_version?.version_no ?? '-'}</Badge>
                        <span>{paradigm.versions_count} 个版本</span>
                        <span>{paradigm.bound_documents_count} 篇绑定</span>
                        {hasUnpublishedChanges ? (
                            <span className="text-amber-600">有未发布修改</span>
                        ) : null}
                    </div>
                </div>
            </div>
            {canPublish ? (
                <button
                    type="button"
                    disabled={isPublishing}
                    onClick={(event) => {
                        event.stopPropagation()
                        onTogglePublish()
                    }}
                    className={
                        published
                            ? 'absolute right-2 top-2 inline-flex items-center gap-1 rounded-md border border-border/60 bg-background/90 px-2 py-1 text-[11px] font-medium text-muted-foreground opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50'
                            : 'absolute right-2 top-2 inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-50/95 px-2 py-1 text-[11px] font-medium text-emerald-700 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50'
                    }
                >
                    {isPublishing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                    ) : published ? (
                        <Lock className="h-3 w-3" />
                    ) : (
                        <UploadCloud className="h-3 w-3" />
                    )}
                    {published ? '撤回' : '发布'}
                </button>
            ) : null}
        </article>
    )
}

function isParadigmPublished(paradigm: Pick<ParadigmListItem, 'visibility' | 'published_version_id'>) {
    return paradigm.visibility === 'public' && Boolean(paradigm.published_version_id)
}

function hasParadigmUnpublishedChanges(
    paradigm: Pick<ParadigmListItem, 'default_version_id' | 'published_version_id'>,
) {
    return Boolean(
        paradigm.published_version_id &&
            paradigm.default_version_id &&
            paradigm.published_version_id !== paradigm.default_version_id,
    )
}
