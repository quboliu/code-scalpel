'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    Archive,
    BookOpen,
    ChevronLeft,
    ChevronRight,
    FileText,
    Image as ImageIcon,
    Layers,
    Loader2,
    Lock,
    MoreVertical,
    Pin,
    PinOff,
    Plus,
    Search,
    Settings2,
    Sparkles,
    Tag as TagIcon,
    Trash2,
    UploadCloud,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocumentItem, type DocumentParadigmBinding, type DocumentPreviewImage, type DocumentTagCount, type ParadigmListItem } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ParadigmWorkspace } from '@/components/doc-collection/ParadigmWorkspace'
import { TagManagerDialog } from '@/components/doc-collection/TagManagerDialog'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { formatDate } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { useI18n, type Locale } from '@/lib/i18n'
import { extractFirstParagraph, tagColor } from '@/lib/tag-color'

type FeedEntry = { kind: 'doc'; key: string; doc: DocumentItem; updatedAt: string; pinned: boolean }
type DocSortKey = 'updated' | 'created' | 'name_asc' | 'words'
type DocVisibility = 'public' | 'private'

const TAG_NOISE = new Set(
    ['mindcache', 'mindcache-import', 'clippings', '"clippings', 'wucai', 'obweb', 'weread', '公众号导出', '星标', '有图长文', 'readwise', 'pocket'].map((tag) => tag.toLowerCase()),
)

export default function DocCollectionsPage() {
    const { locale } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()
    const [newTitle, setNewTitle] = useState('')
    const [creating, setCreating] = useState(false)
    const [activeTags, setActiveTags] = useState<Set<string>>(new Set())
    const [search, setSearch] = useState('')
    const [tagManagerOpen, setTagManagerOpen] = useState(false)
    const [paradigmWorkbenchActive, setParadigmWorkbenchActive] = useState(false)
    const [activeView, setActiveView] = useState<'articles' | 'templates'>('articles')
    const [activeVis, setActiveVis] = useState<Set<DocVisibility>>(new Set())
    const [sort, setSort] = useState<DocSortKey>('updated')
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [selectedDocId, setSelectedDocId] = useState<string | null>(null)
    const [previewOpen, setPreviewOpen] = useState(true)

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
        queryKey: ['doc-flat', defaultCollectionId],
        queryFn: () => api.docCollections.listDocuments(defaultCollectionId!),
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

    const pinMutation = useMutation({
        mutationFn: ({ id, isPinned }: { id: string; isPinned: boolean }) =>
            api.documents.pin(id, isPinned),
        onSuccess: (_, { isPinned }) => {
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            toast.success(
                isPinned
                    ? locale === 'zh' ? '已置顶' : 'Pinned'
                    : locale === 'zh' ? '已取消置顶' : 'Unpinned',
            )
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    const archiveMutation = useMutation({
        mutationFn: (id: string) => api.documents.update(id, { is_archived: true }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            queryClient.invalidateQueries({ queryKey: ['doc-flat-tags'] })
            toast.success(locale === 'zh' ? '已归档' : 'Archived')
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    const publishMutation = useMutation({
        mutationFn: ({ id, publish }: { id: string; publish: boolean }) =>
            publish ? api.documents.publish(id) : api.documents.unpublish(id),
        onSuccess: (_, { publish }) => {
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            toast.success(
                publish
                    ? locale === 'zh' ? '已发布到 Market' : 'Published to Market'
                    : locale === 'zh' ? '已撤回为私有' : 'Unpublished',
            )
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    const allDocuments: DocumentItem[] = useMemo(() => documentsQuery.data?.documents || [], [documentsQuery.data?.documents])
    const tags: DocumentTagCount[] = useMemo(() => tagsQuery.data?.tags || [], [tagsQuery.data?.tags])
    const isLoading = collectionsQuery.isLoading || documentsQuery.isLoading

    const isProfileCardName = (name: string) =>
        name === 'profile-card.md' || name === 'profile-card.en.md'
    const visibleDocuments = useMemo(
        () => allDocuments.filter((d) => !(d.source_space_item_id && isProfileCardName(d.title))),
        [allDocuments],
    )

    const topicTags = useMemo(
        () => tags.filter((tag) => !TAG_NOISE.has(tag.name.toLowerCase())).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
        [tags],
    )
    const visibilityFacets = useMemo(() => {
        const counts = new Map<DocVisibility, number>()
        for (const doc of visibleDocuments) {
            const visibility = doc.visibility as DocVisibility
            counts.set(visibility, (counts.get(visibility) || 0) + 1)
        }
        return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])
    }, [visibleDocuments])

    const feed = useMemo<FeedEntry[]>(() => {
        const q = search.trim().toLowerCase()
        const entries: FeedEntry[] = []
        let list = visibleDocuments
        if (activeTags.size > 0) {
            list = list.filter((d) => (d.tags || []).some((t) => activeTags.has(t)))
        }
        if (activeVis.size > 0) {
            list = list.filter((d) => activeVis.has(d.visibility as DocVisibility))
        }
        if (q) {
            list = list.filter(
                (d) =>
                    d.title.toLowerCase().includes(q) ||
                    (d.markdown || '').toLowerCase().includes(q),
            )
        }
        for (const d of list) {
            entries.push({
                kind: 'doc',
                key: `doc:${d.id}`,
                doc: d,
                updatedAt: d.updated_at,
                pinned: !!d.is_pinned,
            })
        }
        return entries.sort((a, b) => {
            const ap = a.pinned ? 1 : 0
            const bp = b.pinned ? 1 : 0
            if (ap !== bp) return bp - ap
            switch (sort) {
                case 'name_asc':
                    return a.doc.title.localeCompare(b.doc.title)
                case 'words':
                    return (b.doc.word_count || 0) - (a.doc.word_count || 0)
                case 'created':
                    return (b.doc.created_at || '').localeCompare(a.doc.created_at || '')
                case 'updated':
                default:
                    return (b.updatedAt || '').localeCompare(a.updatedAt || '')
            }
        })
    }, [activeTags, activeVis, search, sort, visibleDocuments])

    useEffect(() => {
        if (feed.length === 0) {
            setSelectedDocId(null)
            return
        }
        if (!selectedDocId || !feed.some((entry) => entry.doc.id === selectedDocId)) {
            setSelectedDocId(feed[0].doc.id)
        }
    }, [feed, selectedDocId])

    const selectedDoc = useMemo(
        () => feed.find((entry) => entry.doc.id === selectedDocId)?.doc ?? feed[0]?.doc ?? null,
        [feed, selectedDocId],
    )

    const stats = useMemo(() => {
        const published = visibleDocuments.filter((doc) => doc.visibility === 'public').length
        const words = visibleDocuments.reduce((sum, doc) => sum + (doc.word_count || 0), 0)
        const modules = visibleDocuments.reduce((sum, doc) => sum + countModules(doc), 0)
        return { published, private: visibleDocuments.length - published, words, modules }
    }, [visibleDocuments])

    const toggleTag = (name: string) => {
        setActiveTags((prev) => {
            const next = new Set(prev)
            if (next.has(name)) next.delete(name)
            else next.add(name)
            return next
        })
    }

    const clearAllFilters = () => {
        setSearch('')
        setActiveTags(new Set())
        setActiveVis(new Set())
    }
    const toggleVisibility = (visibility: DocVisibility) => {
        setActiveVis((prev) => {
            const next = new Set(prev)
            if (next.has(visibility)) next.delete(visibility)
            else next.add(visibility)
            return next
        })
    }
    const activeFilterCount = activeTags.size + activeVis.size + (search.trim() ? 1 : 0)

    const sortOptions: { key: DocSortKey; label: string }[] = [
        { key: 'updated', label: locale === 'zh' ? '最近更新' : 'Recently updated' },
        { key: 'created', label: locale === 'zh' ? '最新创建' : 'Newest' },
        { key: 'words', label: locale === 'zh' ? '字数最多' : 'Longest' },
        { key: 'name_asc', label: locale === 'zh' ? '标题 A-Z' : 'Title' },
    ]

    const filterSections: FilterRailSection[] = [
        ...(topicTags.length > 0
            ? [
                  {
                      id: 'topics',
                      title: locale === 'zh' ? '主题' : 'Topics',
                      items: topicTags.map((tg) => ({
                          id: tg.name,
                          label: tg.name,
                          selected: activeTags.has(tg.name),
                          onToggle: () => toggleTag(tg.name),
                          count: tg.count,
                          color: tg.color || tagColor(tg.name).fg,
                      })),
                  },
              ]
            : []),
        ...(visibilityFacets.length > 0
            ? [
                  {
                      id: 'visibility',
                      title: locale === 'zh' ? '可见性' : 'Visibility',
                      items: visibilityFacets.map(([visibility, count]) => ({
                          id: visibility,
                          label: visibility === 'public' ? 'Public' : 'Private',
                          selected: activeVis.has(visibility),
                          onToggle: () => toggleVisibility(visibility),
                          count,
                          icon: <Lock className="h-3.5 w-3.5" />,
                      })),
                  },
              ]
            : []),
    ]

    const tagManagerAction =
        tags.length > 0 && defaultCollectionId ? (
            <button
                type="button"
                onClick={() => setTagManagerOpen(true)}
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white text-[12px] font-medium text-gray-600 transition-colors hover:border-gray-300 hover:bg-gray-50 hover:text-gray-950 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300 dark:hover:bg-gray-900"
            >
                <Settings2 className="h-3.5 w-3.5" />
                {locale === 'zh' ? '管理标签' : 'Manage tags'}
            </button>
        ) : null

    const openDocument = (id: string) => router.push(`/doc-collections/${id}`)
    const onTagClick = (tag: string) => {
        setActiveTags((prev) => {
            const next = new Set(prev)
            next.add(tag)
            return next
        })
    }

    const headerAction = !creating ? (
        <Button size="sm" className="h-8 gap-1.5 rounded-lg px-3" onClick={() => setCreating(true)} disabled={!defaultCollectionId}>
            <Plus className="h-3.5 w-3.5" />
            {locale === 'zh' ? '新建文档' : 'New Document'}
        </Button>
    ) : (
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
            <input
                autoFocus
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' && newTitle.trim()) createMutation.mutate(newTitle.trim())
                    if (event.key === 'Escape') {
                        setCreating(false)
                        setNewTitle('')
                    }
                }}
                placeholder={locale === 'zh' ? '标题' : 'Title'}
                className="h-8 w-48 rounded-lg border border-gray-200 bg-white px-3 text-sm outline-none focus:border-gray-300 focus:ring-2 focus:ring-gray-100 dark:border-gray-800 dark:bg-gray-950 dark:focus:ring-gray-800"
            />
            <Button
                size="sm"
                className="h-8 rounded-lg px-3"
                onClick={() => newTitle.trim() && createMutation.mutate(newTitle.trim())}
                isLoading={createMutation.isPending}
            >
                {locale === 'zh' ? '创建' : 'Create'}
            </Button>
            <Button size="sm" variant="ghost" className="h-8 rounded-lg px-3" onClick={() => { setCreating(false); setNewTitle('') }}>
                {locale === 'zh' ? '取消' : 'Cancel'}
            </Button>
        </div>
    )

    return (
        <Tabs
            value={activeView}
            onValueChange={(value) => setActiveView(value as 'articles' | 'templates')}
            className="flex h-[calc(100vh-3.5rem)] min-h-0 flex-col overflow-hidden bg-white text-foreground dark:bg-gray-950"
        >
            {activeView === 'articles' && defaultCollectionId && (
                <TagManagerDialog
                    open={tagManagerOpen}
                    onOpenChange={setTagManagerOpen}
                    collectionId={defaultCollectionId}
                    tags={tags}
                />
            )}

            <TabsContent value="articles" className="mt-0 min-h-0 flex-1 overflow-hidden">
                <div className={cn(
                    'grid h-full min-h-0 grid-cols-[minmax(0,1fr)] border-t border-gray-100 bg-white lg:grid-cols-[260px_minmax(0,1fr)] dark:border-gray-800 dark:bg-gray-950',
                    previewOpen
                        ? 'xl:grid-cols-[260px_minmax(0,1fr)_360px]'
                        : 'xl:grid-cols-[260px_minmax(0,1fr)_44px]',
                )}>
                    <aside className="hidden min-h-0 border-r border-gray-100 bg-white lg:flex lg:flex-col dark:border-gray-800 dark:bg-gray-950">
                        <div className="flex h-12 shrink-0 items-center justify-between border-b border-gray-100 px-3 dark:border-gray-800">
                            <div className="flex items-center gap-2">
                                <TagIcon className="h-3.5 w-3.5 text-gray-400" />
                                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                                    {locale === 'zh' ? '筛选' : 'Filters'}
                                </span>
                            </div>
                            {activeFilterCount > 0 ? (
                                <span className="rounded-full bg-gray-950 px-1.5 text-[10px] font-semibold text-white dark:bg-gray-100 dark:text-gray-950">
                                    {activeFilterCount}
                                </span>
                            ) : null}
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
                            <FilterRail
                                sections={filterSections}
                                clearLabel={locale === 'zh' ? '清除' : 'Clear'}
                                onClear={clearAllFilters}
                            />
                            <div className="mt-3">{tagManagerAction}</div>
                        </div>
                    </aside>

                    <section className="flex min-h-0 min-w-0 flex-col">
                        <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-2 dark:border-gray-800 lg:px-5">
                            <div className="mr-auto flex min-w-[180px] items-center gap-2">
                                <FileText className="h-4 w-4 text-gray-400" />
                                <div className="min-w-0">
                                    <div className="flex items-baseline gap-2">
                                        <h1 className="text-[15px] font-semibold text-gray-950 dark:text-gray-100">
                                            {locale === 'zh' ? '文档库' : 'Document Library'}
                                        </h1>
                                        <span className="text-[12px] text-gray-400">
                                            {isLoading ? '...' : feed.length}
                                            {!isLoading && feed.length !== visibleDocuments.length ? ` / ${visibleDocuments.length}` : ''}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <TabsList className="h-8 rounded-lg bg-gray-100 p-0.5 dark:bg-gray-900">
                                <TabsTrigger value="articles" className="h-7 gap-1.5 rounded-md px-2.5 text-xs">
                                    <FileText className="h-3.5 w-3.5" />
                                    {locale === 'zh' ? '文章' : 'Articles'}
                                </TabsTrigger>
                                <TabsTrigger value="templates" className="h-7 gap-1.5 rounded-md px-2.5 text-xs">
                                    <Layers className="h-3.5 w-3.5" />
                                    {locale === 'zh' ? '范式' : 'Templates'}
                                </TabsTrigger>
                            </TabsList>

                            <div className="relative w-full min-w-0 sm:w-64">
                                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder={locale === 'zh' ? '搜索标题或正文' : 'Search title or body'}
                                    spellCheck={false}
                                    className="h-8 w-full rounded-lg border border-gray-200 bg-white pl-8 pr-3 text-sm outline-none placeholder:text-gray-400 focus:border-gray-300 focus:ring-2 focus:ring-gray-100 dark:border-gray-800 dark:bg-gray-950 dark:focus:ring-gray-800"
                                />
                            </div>

                            <select
                                value={sort}
                                onChange={(event) => setSort(event.target.value as DocSortKey)}
                                className="h-8 cursor-pointer rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-600 outline-none dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300"
                            >
                                {sortOptions.map((option) => (
                                    <option key={option.key} value={option.key}>
                                        {option.label}
                                    </option>
                                ))}
                            </select>

                            <button
                                type="button"
                                onClick={() => setFiltersOpen((value) => !value)}
                                className={cn(
                                    'inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-600 lg:hidden dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300',
                                    (filtersOpen || activeFilterCount > 0) && 'border-gray-900 text-gray-950 dark:border-gray-100 dark:text-gray-100',
                                )}
                            >
                                {locale === 'zh' ? '筛选' : 'Filters'}
                                {activeFilterCount > 0 ? <span className="rounded-full bg-gray-950 px-1.5 text-[10px] text-white dark:bg-gray-100 dark:text-gray-950">{activeFilterCount}</span> : null}
                            </button>

                            {headerAction}
                        </header>

                        {filtersOpen ? (
                            <div className="border-b border-gray-100 px-4 py-3 lg:hidden dark:border-gray-800">
                                <FilterRail
                                    activeCount={activeFilterCount}
                                    sections={filterSections}
                                    clearLabel={locale === 'zh' ? '清除' : 'Clear'}
                                    onClear={clearAllFilters}
                                />
                                <div className="mt-3">{tagManagerAction}</div>
                            </div>
                        ) : null}

                        <DocStatsBar
                            locale={locale}
                            total={visibleDocuments.length}
                            published={stats.published}
                            privateCount={stats.private}
                            words={stats.words}
                            modules={stats.modules}
                        />

                        {activeFilterCount > 0 ? (
                            <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-gray-100 px-4 py-2 dark:border-gray-800 lg:px-5">
                                {Array.from(activeVis).map((visibility) => (
                                    <FilterChip key={visibility} onRemove={() => toggleVisibility(visibility)}>
                                        <span className="text-gray-400">{locale === 'zh' ? '可见性' : 'Visibility'}:</span>
                                        {visibility === 'public' ? 'Public' : 'Private'}
                                    </FilterChip>
                                ))}
                                {Array.from(activeTags).map((tname) => (
                                    <FilterChip key={tname} onRemove={() => toggleTag(tname)}>
                                        <span className="h-2 w-2 rounded-full" style={{ background: tagColor(tname).fg }} />
                                        {tname}
                                    </FilterChip>
                                ))}
                                {search.trim() ? (
                                    <FilterChip onRemove={() => setSearch('')}>
                                        <span className="text-gray-400">{locale === 'zh' ? '搜索' : 'Query'}:</span>
                                        {search.trim()}
                                    </FilterChip>
                                ) : null}
                                <button onClick={clearAllFilters} className="px-1 text-xs text-blue-600 hover:underline dark:text-blue-400">
                                    {locale === 'zh' ? '清除全部' : 'Clear all'}
                                </button>
                            </div>
                        ) : null}

                        <div className="pwc min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 lg:px-6">
                            {isLoading ? (
                                <div className="paper-list">
                                    {Array.from({ length: 5 }).map((_, index) => (
                                        <DocRowSkeleton key={index} />
                                    ))}
                                </div>
                            ) : feed.length === 0 ? (
                                <div className="flex h-full min-h-[320px] items-center justify-center rounded-lg border border-dashed border-gray-200 bg-gray-50/40 px-6 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900/30 dark:text-gray-400">
                                    {emptyMessage({ locale, search, activeTags })}
                                </div>
                            ) : (
                                <div className="paper-list">
                                    {feed.map((entry) => {
                                        const doc = entry.doc
                                        const isPublished = doc.visibility === 'public'
                                        return (
                                            <DocLibraryRow
                                                key={entry.key}
                                                doc={doc}
                                                tagsMeta={tags}
                                                locale={locale}
                                                selected={selectedDoc?.id === doc.id}
                                                selectedTags={activeTags}
                                                onPreview={() => setSelectedDocId(doc.id)}
                                                onOpen={() => openDocument(doc.id)}
                                                onTagClick={onTagClick}
                                                onPin={() => pinMutation.mutate({ id: doc.id, isPinned: !doc.is_pinned })}
                                                onArchive={() => {
                                                    if (confirm(locale === 'zh' ? `归档「${doc.title}」？` : `Archive "${doc.title}"?`)) archiveMutation.mutate(doc.id)
                                                }}
                                                onDelete={() => {
                                                    if (confirm(locale === 'zh' ? `删除「${doc.title}」？` : `Delete "${doc.title}"?`)) deleteMutation.mutate(doc.id)
                                                }}
                                                isPublished={isPublished}
                                                onTogglePublish={() => publishMutation.mutate({ id: doc.id, publish: !isPublished })}
                                            />
                                        )
                                    })}
                                </div>
                            )}
                        </div>
                    </section>

                    <DocPreviewRail
                        doc={selectedDoc}
                        locale={locale}
                        open={previewOpen}
                        onOpenChange={setPreviewOpen}
                    />
                </div>
            </TabsContent>

            <TabsContent value="templates" className={paradigmWorkbenchActive ? 'mt-0 min-h-0 flex-1' : 'mt-0 min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950'}>
                {paradigmWorkbenchActive ? (
                    <ParadigmWorkspace onWorkbenchActiveChange={setParadigmWorkbenchActive} />
                ) : (
                    <div className="flex min-h-full flex-col">
                        <header className="flex h-12 shrink-0 items-center justify-between border-b border-gray-100 px-5 dark:border-gray-800">
                            <TabsList className="h-8 rounded-lg bg-gray-100 p-0.5 dark:bg-gray-900">
                                <TabsTrigger value="articles" className="h-7 gap-1.5 rounded-md px-2.5 text-xs">
                                    <FileText className="h-3.5 w-3.5" />
                                    {locale === 'zh' ? '文章' : 'Articles'}
                                </TabsTrigger>
                                <TabsTrigger value="templates" className="h-7 gap-1.5 rounded-md px-2.5 text-xs">
                                    <Layers className="h-3.5 w-3.5" />
                                    {locale === 'zh' ? '范式' : 'Templates'}
                                </TabsTrigger>
                            </TabsList>
                        </header>
                        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
                            <ParadigmWorkspace onWorkbenchActiveChange={setParadigmWorkbenchActive} />
                        </div>
                    </div>
                )}
            </TabsContent>
        </Tabs>
    )
}

function DocStatsBar({
    locale,
    total,
    published,
    privateCount,
    words,
    modules,
}: {
    locale: Locale
    total: number
    published: number
    privateCount: number
    words: number
    modules: number
}) {
    const items = [
        { icon: FileText, label: locale === 'zh' ? '文档' : 'Docs', value: total },
        { icon: UploadCloud, label: locale === 'zh' ? '已发布' : 'Public', value: published },
        { icon: Lock, label: locale === 'zh' ? '私有' : 'Private', value: privateCount },
        { icon: BookOpen, label: locale === 'zh' ? '字数' : 'Words', value: compactNumber(words) },
        { icon: Sparkles, label: locale === 'zh' ? '模块' : 'Modules', value: modules },
    ]

    return (
        <div className="grid shrink-0 grid-cols-2 gap-px border-b border-gray-100 bg-gray-100 text-xs sm:grid-cols-5 dark:border-gray-800 dark:bg-gray-800">
            {items.map((item) => (
                <div key={item.label} className="flex h-11 items-center gap-2 bg-white px-4 dark:bg-gray-950">
                    <item.icon className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                    <span className="text-gray-500">{item.label}</span>
                    <span className="ml-auto font-medium tabular-nums text-gray-950 dark:text-gray-100">{item.value}</span>
                </div>
            ))}
        </div>
    )
}

function FilterChip({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
    return (
        <button
            type="button"
            onClick={onRemove}
            className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300"
        >
            {children}
            <svg width="9" height="9" viewBox="0 0 10 10" className="text-gray-400" aria-hidden="true">
                <path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
        </button>
    )
}

function DocRowSkeleton() {
    return (
        <div className="paper-card">
            <Skeleton className="h-[132px] w-[96px] rounded-sm sm:h-[220px] sm:w-[160px]" />
            <div className="min-w-0 space-y-3 pt-1">
                <Skeleton className="h-3 w-32 rounded" />
                <Skeleton className="h-7 w-4/5 rounded" />
                <Skeleton className="h-4 w-full rounded" />
                <Skeleton className="h-4 w-11/12 rounded" />
                <Skeleton className="h-4 w-2/3 rounded" />
            </div>
        </div>
    )
}

function DocThumb({ doc, onOpen }: { doc: DocumentItem; onOpen: () => void }) {
    return (
        <div className="paper-thumb-wrap">
            <div className="paper-thumb-card" onClick={onOpen} role="button" tabIndex={0} onKeyDown={(event) => event.key === 'Enter' && onOpen()}>
                <div className="tt-kicker">{doc.icon ? `${doc.icon} ` : ''}Article</div>
                <div className="tt-title">{doc.title || 'Untitled'}</div>
                <div className="tt-rule" />
                <div className="tt-body">{extractFirstParagraph(doc.markdown || '', 260)}</div>
            </div>
        </div>
    )
}

function DocLibraryRow({
    doc,
    tagsMeta,
    locale,
    selected,
    selectedTags,
    onPreview,
    onOpen,
    onTagClick,
    onPin,
    onArchive,
    onDelete,
    isPublished,
    onTogglePublish,
}: {
    doc: DocumentItem
    tagsMeta: DocumentTagCount[]
    locale: Locale
    selected: boolean
    selectedTags: Set<string>
    onPreview: () => void
    onOpen: () => void
    onTagClick: (tag: string) => void
    onPin: () => void
    onArchive: () => void
    onDelete: () => void
    isPublished: boolean
    onTogglePublish: () => void
}) {
    const metaByName = useMemo(() => {
        const map = new Map<string, DocumentTagCount>()
        for (const tag of tagsMeta) map.set(tag.name, tag)
        return map
    }, [tagsMeta])
    const summary = useMemo(() => extractFirstParagraph(doc.markdown || '', 320), [doc.markdown])
    const modules = countModules(doc)
    const tags = (doc.tags || []).slice(0, 6)

    return (
        <article
            onMouseEnter={onPreview}
            onFocus={onPreview}
            className={cn(
                'paper-card group relative',
                selected && 'is-selected',
            )}
        >
            <DocThumb doc={doc} onOpen={onOpen} />
            <div className="paper-body">
                <div className="paper-body-main">
                    <div className="paper-meta-line">
                        <span>{formatDate(doc.updated_at, locale)}</span>
                        <span className="sep">·</span>
                        <span>{compactNumber(doc.word_count || 0)} words</span>
                        {doc.is_pinned ? (
                            <>
                                <span className="sep">·</span>
                                <span className="accent">{locale === 'zh' ? '置顶' : 'Pinned'}</span>
                            </>
                        ) : null}
                        {modules > 0 ? (
                            <>
                                <span className="sep">·</span>
                                <span>{modules} {locale === 'zh' ? '模块' : 'modules'}</span>
                            </>
                        ) : null}
                    </div>
                    <div className="flex min-w-0 items-start gap-2">
                        <button
                            type="button"
                            onClick={onOpen}
                            className="paper-title min-w-0 flex-1 text-left"
                        >
                            {doc.title || (locale === 'zh' ? '无标题' : 'Untitled')}
                        </button>
                    </div>
                    {summary ? <p className="paper-abstract">{summary}</p> : null}
                    <div className="paper-tags">
                        {tags.map((tag) => {
                            const meta = metaByName.get(tag)
                            const color = meta?.color ? { bg: meta.color, fg: '#fff' } : tagColor(tag)
                            return (
                                <button
                                    type="button"
                                    key={tag}
                                    className={cn('tag-chip', selectedTags.has(tag) && 'sel')}
                                    style={{ background: color.bg, color: color.fg }}
                                    onClick={() => onTagClick(tag)}
                                >
                                    <span className="dot" />
                                    {tag}
                                    {meta?.namespace === 'auto' ? <span className="opacity-70">AI</span> : null}
                                </button>
                            )
                        })}
                        <DocumentParadigmControl documentId={doc.id} locale={locale} compact />
                    </div>
                </div>
            </div>
            <div className="paper-action">
                <DocumentActionMenu
                    doc={doc}
                    locale={locale}
                    isPublished={isPublished}
                    onOpen={onOpen}
                    onTogglePublish={onTogglePublish}
                    onPin={onPin}
                    onArchive={onArchive}
                    onDelete={onDelete}
                />
            </div>
        </article>
    )
}

function DocPreviewRail({
    doc,
    locale,
    open,
    onOpenChange,
}: {
    doc: DocumentItem | null
    locale: Locale
    open: boolean
    onOpenChange: (open: boolean) => void
}) {
    const previewQuery = useQuery({
        enabled: open && !!doc?.id,
        queryKey: ['doc-preview', doc?.id],
        queryFn: () => api.documents.preview(doc!.id),
        staleTime: 5 * 60 * 1000,
    })
    const fallbackSummary = useMemo(
        () => extractFirstParagraph(doc?.markdown || '', 420),
        [doc?.markdown],
    )
    const summary = previewQuery.data?.summary || fallbackSummary
    const images = previewQuery.data?.images || []

    if (!open) {
        return (
            <aside className="hidden min-h-0 border-l border-gray-100 bg-white xl:flex xl:flex-col xl:items-center dark:border-gray-800 dark:bg-gray-950">
                <button
                    type="button"
                    onClick={() => onOpenChange(true)}
                    className="mt-2 inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-900 dark:hover:text-gray-200"
                    aria-label={locale === 'zh' ? '展开预览' : 'Expand preview'}
                    title={locale === 'zh' ? '展开预览' : 'Expand preview'}
                >
                    <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="mt-3 flex flex-col items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-400">
                    <BookOpen className="h-3.5 w-3.5" />
                    <span className="[writing-mode:vertical-rl]">{locale === 'zh' ? '预览' : 'Preview'}</span>
                </div>
            </aside>
        )
    }

    return (
        <aside className="hidden min-h-0 border-l border-gray-100 bg-white xl:flex xl:flex-col dark:border-gray-800 dark:bg-gray-950">
            <div className="flex h-12 shrink-0 items-center gap-2 border-b border-gray-100 px-3 dark:border-gray-800">
                <BookOpen className="h-3.5 w-3.5 text-gray-400" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                    {locale === 'zh' ? '预览' : 'Preview'}
                </span>
                <button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-900 dark:hover:text-gray-200"
                    aria-label={locale === 'zh' ? '收起预览' : 'Collapse preview'}
                    title={locale === 'zh' ? '收起预览' : 'Collapse preview'}
                >
                    <ChevronRight className="h-4 w-4" />
                </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
                {!doc ? (
                    <div className="flex h-full min-h-[240px] items-center justify-center rounded-lg border border-dashed border-gray-200 px-4 text-center text-sm text-gray-500 dark:border-gray-800 dark:text-gray-400">
                        {locale === 'zh' ? '选择一篇文档查看上下文。' : 'Select a document for context.'}
                    </div>
                ) : (
                    <div className="space-y-5">
                        <div className="border-b border-gray-100 pb-4 dark:border-gray-800">
                            <h2 className="text-[16px] font-semibold leading-6 text-gray-950 dark:text-gray-100">
                                {doc.title || (locale === 'zh' ? '无标题' : 'Untitled')}
                            </h2>
                            {previewQuery.isLoading ? (
                                <div className="mt-3 space-y-2">
                                    <Skeleton className="h-3 w-full rounded" />
                                    <Skeleton className="h-3 w-11/12 rounded" />
                                    <Skeleton className="h-3 w-2/3 rounded" />
                                </div>
                            ) : previewQuery.isError && !summary ? (
                                <p className="mt-3 text-[13px] leading-6 text-gray-500 dark:text-gray-400">
                                    {locale === 'zh' ? '摘要暂时不可用。' : 'Summary is unavailable.'}
                                </p>
                            ) : (
                                <p className="mt-3 text-[13px] leading-6 text-gray-700 dark:text-gray-300">
                                    {summary || (locale === 'zh' ? '暂无摘要。' : 'No summary yet.')}
                                </p>
                            )}
                        </div>

                        <section className="space-y-3">
                            <div className="flex items-center gap-2">
                                <ImageIcon className="h-3.5 w-3.5 text-gray-400" />
                                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-500">
                                    {locale === 'zh' ? '图片' : 'Images'}
                                </h3>
                                {previewQuery.isLoading ? (
                                    <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin text-gray-400" />
                                ) : (
                                    <span className="ml-auto text-[11px] tabular-nums text-gray-400">{images.length}</span>
                                )}
                            </div>
                            {previewQuery.isLoading ? (
                                <div className="space-y-3">
                                    <Skeleton className="h-40 w-full rounded-lg" />
                                    <Skeleton className="h-3 w-4/5 rounded" />
                                </div>
                            ) : images.length > 0 ? (
                                <div className="space-y-3">
                                    {images.map((image) => (
                                        <PreviewImageFigure key={`${image.index}:${image.url}`} image={image} locale={locale} />
                                    ))}
                                </div>
                            ) : (
                                <div className="rounded-lg border border-dashed border-gray-200 px-4 py-8 text-center text-[13px] text-gray-500 dark:border-gray-800 dark:text-gray-400">
                                    {locale === 'zh' ? '这篇文章未检测到图片。' : 'No images detected in this article.'}
                                </div>
                            )}
                        </section>
                    </div>
                )}
            </div>
        </aside>
    )
}

function PreviewImageFigure({ image, locale }: { image: DocumentPreviewImage; locale: Locale }) {
    const caption = image.caption || image.alt || image.title || `${locale === 'zh' ? '图片' : 'Image'} ${image.index}`
    const description = image.description && image.description !== caption ? image.description : ''

    return (
        <figure className="overflow-hidden rounded-lg border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-950">
            <div className="flex min-h-[160px] items-center justify-center bg-gray-50 dark:bg-gray-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src={image.url}
                    alt={image.alt || caption}
                    loading="lazy"
                    decoding="async"
                    className="max-h-[280px] w-full object-contain"
                />
            </div>
            <figcaption className="space-y-1 px-3 py-2.5">
                <div className="flex items-start gap-2">
                    <span className="mt-0.5 text-[11px] tabular-nums text-gray-400">{image.index}</span>
                    <p className="min-w-0 flex-1 text-[12px] font-medium leading-5 text-gray-800 dark:text-gray-200">
                        {caption}
                    </p>
                </div>
                {description ? (
                    <p className="pl-5 text-[12px] leading-5 text-gray-500 dark:text-gray-400">{description}</p>
                ) : null}
            </figcaption>
        </figure>
    )
}

function DocumentActionMenu({
    doc,
    locale,
    isPublished,
    onOpen,
    onTogglePublish,
    onPin,
    onArchive,
    onDelete,
}: {
    doc: DocumentItem
    locale: Locale
    isPublished: boolean
    onOpen: () => void
    onTogglePublish: () => void
    onPin: () => void
    onArchive: () => void
    onDelete: () => void
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 opacity-100 transition-colors hover:bg-gray-100 hover:text-gray-950 lg:opacity-0 lg:group-hover:opacity-100 dark:hover:bg-gray-900 dark:hover:text-gray-100"
                    aria-label="more"
                >
                    <MoreVertical className="h-4 w-4" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={onOpen}>{locale === 'zh' ? '打开' : 'Open'}</DropdownMenuItem>
                <DropdownMenuItem onClick={onTogglePublish}>
                    {isPublished ? (
                        <>
                            <Lock className="mr-2 h-3.5 w-3.5" />
                            {locale === 'zh' ? '撤回（私有）' : 'Unpublish'}
                        </>
                    ) : (
                        <>
                            <UploadCloud className="mr-2 h-3.5 w-3.5" />
                            {locale === 'zh' ? '发布到 Market' : 'Publish to Market'}
                        </>
                    )}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onPin}>
                    {doc.is_pinned ? (
                        <>
                            <PinOff className="mr-2 h-3.5 w-3.5" />
                            {locale === 'zh' ? '取消置顶' : 'Unpin'}
                        </>
                    ) : (
                        <>
                            <Pin className="mr-2 h-3.5 w-3.5" />
                            {locale === 'zh' ? '置顶' : 'Pin'}
                        </>
                    )}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onArchive}>
                    <Archive className="mr-2 h-3.5 w-3.5" />
                    {locale === 'zh' ? '归档' : 'Archive'}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
                    <Trash2 className="mr-2 h-3.5 w-3.5" />
                    {locale === 'zh' ? '删除' : 'Delete'}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

function countModules(doc: DocumentItem): number {
    const att = doc.attachments || {}
    return ['structure', 'format', 'reasoning'].filter(
        (k) => typeof att[k] === 'string' && (att[k] as string).trim().length > 0,
    ).length
}

function compactNumber(value: number) {
    if (!Number.isFinite(value)) return '0'
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}m`
    if (value >= 10_000) return `${Math.round(value / 1000)}k`
    if (value >= 1000) return `${(value / 1000).toFixed(1)}k`
    return String(value)
}

function emptyMessage({ locale, search, activeTags }: { locale: Locale; search: string; activeTags: Set<string> }) {
    if (search.trim()) {
        return locale === 'zh'
            ? `没有匹配「${search.trim()}」的文档。`
            : `No documents match "${search.trim()}".`
    }
    if (activeTags.size > 0) {
        return locale === 'zh' ? '没有含已选标签的文档。' : 'No documents with selected tags.'
    }
    return locale === 'zh' ? '这个文档集还没有文章。' : 'This collection has no articles yet.'
}

function DocumentParadigmControl({
    documentId,
    locale,
    compact = false,
}: {
    documentId: string
    locale: Locale
    compact?: boolean
}) {
    const queryClient = useQueryClient()
    const [open, setOpen] = useState(false)
    const [selectedVersionId, setSelectedVersionId] = useState('')

    const bindingQuery = useQuery({
        enabled: open,
        queryKey: ['document-template-binding', documentId],
        queryFn: () => api.documents.getTemplateBinding(documentId),
    })
    const paradigmsQuery = useQuery({
        enabled: open,
        queryKey: ['doc-creation-paradigms'],
        queryFn: () => api.docCreation.paradigms.list(),
    })

    useEffect(() => {
        if (!open) return
        setSelectedVersionId(bindingQuery.data?.bound_template_version_id ?? '')
    }, [bindingQuery.data?.bound_template_version_id, open])

    const invalidate = async (binding?: DocumentParadigmBinding) => {
        await queryClient.invalidateQueries({ queryKey: ['document-template-binding', documentId] })
        await queryClient.invalidateQueries({ queryKey: ['doc-creation-paradigms'] })
        if (binding?.template?.id) {
            await queryClient.invalidateQueries({ queryKey: ['doc-creation-paradigm-documents', binding.template.id] })
        }
    }

    const setBindingMutation = useMutation({
        mutationFn: () => api.documents.setTemplateBinding(documentId, selectedVersionId || null),
        onSuccess: async (binding) => {
            await invalidate(binding)
            toast.success(selectedVersionId ? '范式绑定已更新' : '范式绑定已解除')
            setOpen(false)
        },
        onError: (err) => toast.error(errorMessage(err, '更新范式绑定失败')),
    })

    const upgradeMutation = useMutation({
        mutationFn: () => api.documents.upgradeTemplateBinding(documentId),
        onSuccess: async (binding) => {
            await invalidate(binding)
            toast.success('已升级到默认版本')
        },
        onError: (err) => toast.error(errorMessage(err, '升级绑定失败')),
    })

    const binding = bindingQuery.data
    const paradigms = paradigmsQuery.data?.paradigms ?? []
    const selectedParadigm = findParadigmByVersion(paradigms, selectedVersionId)

    return (
        <>
            <button
                type="button"
                onClick={(event) => {
                    event.stopPropagation()
                    setOpen(true)
                }}
                className={cn(
                    'inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white text-gray-500 transition hover:border-gray-300 hover:text-gray-950 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-400 dark:hover:text-gray-100',
                    compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
                )}
                title={locale === 'zh' ? '绑定写作范式' : 'Bind writing paradigm'}
            >
                <Layers className="h-3 w-3" />
                {binding?.bound ? binding.template?.name ?? '已绑定范式' : locale === 'zh' ? '绑定范式' : 'Paradigm'}
                {binding?.is_outdated ? <span className="text-rose-600">需升级</span> : null}
            </button>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>绑定写作范式</DialogTitle>
                        <DialogDescription>
                            选择范式的默认版本；源 Document 不会被改写，只更新绑定关系。
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        {bindingQuery.isLoading ? (
                            <Skeleton className="h-10 rounded-md" />
                        ) : binding?.bound ? (
                            <div className="rounded-lg border border-border/70 p-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant={binding.is_outdated ? 'warning' : 'success'}>
                                        {binding.template?.name ?? '已绑定'} · v{binding.version_no ?? '?'}
                                    </Badge>
                                    {binding.is_outdated ? (
                                        <Badge variant="outline">最新 v{binding.latest_version_no ?? '?'}</Badge>
                                    ) : null}
                                </div>
                                {binding.is_outdated ? (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="mt-3"
                                        isLoading={upgradeMutation.isPending}
                                        onClick={() => upgradeMutation.mutate()}
                                    >
                                        升级到默认版本
                                    </Button>
                                ) : null}
                            </div>
                        ) : (
                            <p className="rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">
                                当前未绑定写作范式。
                            </p>
                        )}

                        <label className="block space-y-1">
                            <span className="text-xs font-medium text-muted-foreground">写作范式</span>
                            <select
                                value={selectedVersionId}
                                onChange={(event) => setSelectedVersionId(event.target.value)}
                                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/30"
                                disabled={paradigmsQuery.isLoading}
                            >
                                <option value="">不绑定</option>
                                {paradigms.map((paradigm) => {
                                    const versionId = paradigm.default_version?.id ?? paradigm.default_version_id ?? ''
                                    return (
                                        <option key={paradigm.id} value={versionId} disabled={!versionId}>
                                            {paradigm.name}
                                            {paradigm.default_version ? ` · v${paradigm.default_version.version_no}` : ''}
                                        </option>
                                    )
                                })}
                            </select>
                        </label>

                        {selectedParadigm ? (
                            <p className="text-xs text-muted-foreground">
                                将绑定到「{selectedParadigm.name}」的默认版本。
                            </p>
                        ) : null}
                    </div>

                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                            取消
                        </Button>
                        <Button
                            type="button"
                            isLoading={setBindingMutation.isPending}
                            onClick={() => setBindingMutation.mutate()}
                        >
                            保存绑定
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}

function findParadigmByVersion(paradigms: ParadigmListItem[], versionId: string) {
    if (!versionId) return null
    return paradigms.find((paradigm) => (paradigm.default_version?.id ?? paradigm.default_version_id) === versionId) ?? null
}

function errorMessage(error: unknown, fallback: string) {
    if (error instanceof Error && error.message) return error.message
    return fallback
}
