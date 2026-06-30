'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
    BookOpen,
    ChevronLeft,
    ChevronRight,
    Image as ImageIcon,
    Loader2,
} from 'lucide-react'
import { api, type DocumentItem, type DocumentPreviewImage, type DocumentTagCount } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { useI18n, type Locale } from '@/lib/i18n'
import { extractFirstParagraph, tagColor } from '@/lib/tag-color'

type FeedEntry = { kind: 'doc'; key: string; doc: DocumentItem; updatedAt: string; pinned: boolean }
type DocSortKey = 'updated' | 'created' | 'name_asc' | 'words'
type DocSource = 'all' | 'builtin' | 'codeset'
type DocVisibility = 'public' | 'private'

const PAGE_SIZE = 15
const TAG_NOISE = new Set(
    ['mindcache', 'mindcache-import', 'clippings', '"clippings', 'wucai', 'obweb', 'weread', '公众号导出', '星标', '有图长文', 'readwise', 'pocket'].map((tag) => tag.toLowerCase()),
)

export default function DocCollectionsPage() {
    const { locale } = useI18n()
    const router = useRouter()
    const [activeTags, setActiveTags] = useState<Set<string>>(new Set())
    const [search, setSearch] = useState('')
    const [source, setSource] = useState<DocSource>('all')
    const [activeVis, setActiveVis] = useState<Set<DocVisibility>>(new Set())
    const [sort, setSort] = useState<DocSortKey>('updated')
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [showAllTags, setShowAllTags] = useState(false)
    const [visible, setVisible] = useState(PAGE_SIZE)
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

    const allDocuments: DocumentItem[] = useMemo(() => documentsQuery.data?.documents || [], [documentsQuery.data?.documents])
    const tags: DocumentTagCount[] = useMemo(() => tagsQuery.data?.tags || [], [tagsQuery.data?.tags])
    const isLoading = collectionsQuery.isLoading || documentsQuery.isLoading || tagsQuery.isLoading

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
        let list = source === 'codeset' ? [] : visibleDocuments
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
    }, [activeTags, activeVis, search, sort, source, visibleDocuments])

    useEffect(() => {
        setVisible(PAGE_SIZE)
    }, [activeTags, activeVis, search, sort, source])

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
        setSource('all')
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
    const activeFilterCount = activeTags.size + activeVis.size + (source !== 'all' ? 1 : 0) + (search.trim() ? 1 : 0)

    const sortOptions: { key: DocSortKey; label: string }[] = [
        { key: 'updated', label: locale === 'zh' ? '最近更新' : 'Recently updated' },
        { key: 'created', label: locale === 'zh' ? '最新创建' : 'Newest' },
        { key: 'words', label: locale === 'zh' ? '字数最多' : 'Longest' },
        { key: 'name_asc', label: locale === 'zh' ? '标题 A-Z' : 'Title' },
    ]

    const openDocument = (id: string) => router.push(`/doc-collections/${id}`)
    const onTagClick = (tag: string) => {
        setActiveTags((prev) => {
            const next = new Set(prev)
            next.add(tag)
            return next
        })
    }

    const shownTopics = showAllTags ? topicTags : topicTags.slice(0, 12)
    const sourceOptions: { value: DocSource; label: string; count: number; icon: ReactNode }[] = [
        { value: 'all', label: locale === 'zh' ? '全部' : 'All', count: visibleDocuments.length, icon: <GridIcon /> },
        { value: 'builtin', label: locale === 'zh' ? '文章' : 'Articles', count: visibleDocuments.length, icon: <DocIcon /> },
        { value: 'codeset', label: locale === 'zh' ? 'Codeset 笔记' : 'Codeset notes', count: 0, icon: <HexIcon /> },
    ]
    const sourceLabel = sourceOptions.find((option) => option.value === source)?.label ?? source
    const visibilityLabel = (visibility: DocVisibility) => (
        visibility === 'public'
            ? locale === 'zh' ? '公开' : 'Public'
            : locale === 'zh' ? '私有' : 'Private'
    )
    const rail = (
        <>
            <FacetGroup title={locale === 'zh' ? '主题' : 'Topics'} badge={activeTags.size || undefined}>
                {shownTopics.map((tag) => (
                    <Pill
                        key={tag.name}
                        active={activeTags.has(tag.name)}
                        count={tag.count}
                        dot={tag.color || tagColor(tag.name).fg}
                        onClick={() => toggleTag(tag.name)}
                    >
                        {tag.name}
                    </Pill>
                ))}
                {topicTags.length > 12 ? (
                    <button onClick={() => setShowAllTags((value) => !value)} className="tag tag-white text-blue-600 dark:text-blue-400">
                        {showAllTags ? (locale === 'zh' ? '收起' : 'Less') : `+ ${topicTags.length - 12}`}
                    </button>
                ) : null}
                {!topicTags.length && !isLoading ? <span className="text-xs text-gray-400">—</span> : null}
            </FacetGroup>

            <FacetGroup title={locale === 'zh' ? '来源' : 'Source'}>
                {sourceOptions.map((option) => (
                    <Pill
                        key={option.value}
                        active={source === option.value}
                        count={option.count}
                        icon={option.icon}
                        onClick={() => setSource(option.value)}
                    >
                        {option.label}
                    </Pill>
                ))}
            </FacetGroup>

            {visibilityFacets.length > 0 ? (
                <FacetGroup title={locale === 'zh' ? '可见性' : 'Visibility'} badge={activeVis.size || undefined}>
                    {visibilityFacets.map(([visibility, count]) => (
                        <Pill
                            key={visibility}
                            active={activeVis.has(visibility)}
                            count={count}
                            icon={visibility === 'public' ? <GlobeIcon /> : <LockIcon />}
                            onClick={() => toggleVisibility(visibility)}
                        >
                            {visibilityLabel(visibility)}
                        </Pill>
                    ))}
                </FacetGroup>
            ) : null}
        </>
    )
    const chipClass =
        'inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-700 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300'
    const chipX = (
        <svg width="9" height="9" viewBox="0 0 10 10" className="text-gray-400" aria-hidden="true">
            <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
    )

    return (
        <main className="flex h-[calc(100vh-3.5rem)] min-h-0 overflow-hidden bg-white dark:bg-gray-950">
            <div
                className={cn(
                    'grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] border-t border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-950',
                    previewOpen ? 'xl:grid-cols-[minmax(0,1fr)_360px]' : 'xl:grid-cols-[minmax(0,1fr)_44px]',
                )}
            >
                <section className="min-h-0 min-w-0 overflow-y-auto bg-white dark:bg-gray-950">
                    <div className="pwc container mx-auto px-4 py-6">
                        {collectionsQuery.isError || documentsQuery.isError || tagsQuery.isError ? (
                            <div className="pwc-empty">
                                <p style={{ color: 'var(--ink)' }}>
                                    {locale === 'zh' ? '文档库暂时无法加载。' : 'Document library could not be loaded.'}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        collectionsQuery.refetch()
                                        documentsQuery.refetch()
                                        tagsQuery.refetch()
                                    }}
                                    className="load-more"
                                    style={{ marginTop: 16 }}
                                >
                                    {locale === 'zh' ? '重试' : 'Retry'}
                                </button>
                            </div>
                        ) : (
                            <div className="min-h-0 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-6">
                                <aside className="no-scrollbar hidden lg:sticky lg:top-6 lg:block lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain">
                                    <div className="mb-1 flex items-center justify-between px-1">
                                        <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                                            {locale === 'zh' ? '筛选' : 'Filters'}
                                        </span>
                                        {activeFilterCount > 0 ? (
                                            <button onClick={clearAllFilters} className="text-xs text-blue-600 hover:underline dark:text-blue-400">
                                                {locale === 'zh' ? `清除 ${activeFilterCount}` : `Clear ${activeFilterCount}`}
                                            </button>
                                        ) : null}
                                    </div>
                                    {rail}
                                </aside>

                                <div className="min-w-0">
                                    <div className="mb-3 flex flex-wrap items-center gap-3">
                                        <div className="flex items-baseline gap-2 text-lg">
                                            <h1 className="font-semibold">{locale === 'zh' ? '文章' : 'Articles'}</h1>
                                            <span className="text-sm font-normal text-gray-400">{isLoading ? '…' : feed.length}</span>
                                        </div>
                                        <div className="relative min-w-0 flex-1 sm:max-w-xs">
                                            <svg className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" viewBox="0 0 32 32" aria-hidden="true">
                                                <path d="M30 28.59L22.45 21A11 11 0 1 0 21 22.45L28.59 30zM5 14a9 9 0 1 1 9 9a9 9 0 0 1-9-9z" fill="currentColor" />
                                            </svg>
                                            <input
                                                value={search}
                                                onChange={(event) => setSearch(event.target.value)}
                                                placeholder={locale === 'zh' ? '按标题筛选' : 'Filter by title'}
                                                spellCheck={false}
                                                className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                                            />
                                        </div>
                                        <button type="button" onClick={() => setFiltersOpen((open) => !open)} className="btn rounded-full lg:hidden">
                                            {locale === 'zh' ? '筛选' : 'Filters'}
                                            {activeFilterCount > 0 ? <span className="rounded-full bg-black px-1.5 text-xs text-white dark:bg-white dark:text-black">{activeFilterCount}</span> : null}
                                        </button>
                                        <label className="flex items-center gap-1.5 text-sm text-gray-500">
                                            <span className="hidden sm:inline">{locale === 'zh' ? '排序' : 'Sort'}</span>
                                            <select
                                                value={sort}
                                                onChange={(event) => setSort(event.target.value as DocSortKey)}
                                                className="h-9 cursor-pointer rounded-full border border-gray-200 bg-white px-3 text-sm outline-none dark:border-gray-700 dark:bg-gray-950"
                                            >
                                                {sortOptions.map((option) => (
                                                    <option key={option.key} value={option.key}>
                                                        {option.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    </div>

                                    {activeFilterCount > 0 ? (
                                        <div className="mb-3 flex flex-wrap items-center gap-1.5">
                                            {source !== 'all' ? (
                                                <button onClick={() => setSource('all')} className={chipClass}>
                                                    <span className="text-gray-400">{locale === 'zh' ? '来源' : 'Source'}:</span>
                                                    {sourceLabel}
                                                    {chipX}
                                                </button>
                                            ) : null}
                                            {Array.from(activeTags).map((tag) => (
                                                <button key={tag} onClick={() => toggleTag(tag)} className={chipClass}>
                                                    {tag}
                                                    {chipX}
                                                </button>
                                            ))}
                                            {Array.from(activeVis).map((visibility) => (
                                                <button key={visibility} onClick={() => toggleVisibility(visibility)} className={chipClass}>
                                                    <span className="text-gray-400">{locale === 'zh' ? '可见性' : 'Visibility'}:</span>
                                                    {visibilityLabel(visibility)}
                                                    {chipX}
                                                </button>
                                            ))}
                                            {search.trim() ? (
                                                <button onClick={() => setSearch('')} className={chipClass}>
                                                    “{search.trim()}”
                                                    {chipX}
                                                </button>
                                            ) : null}
                                            <button onClick={clearAllFilters} className="px-1 text-xs text-blue-600 hover:underline dark:text-blue-400">
                                                {locale === 'zh' ? '清除全部' : 'Clear all'}
                                            </button>
                                        </div>
                                    ) : null}

                                    {filtersOpen ? <div className="mb-4 rounded-xl border border-gray-100 px-3 lg:hidden dark:border-gray-800">{rail}</div> : null}

                                    {isLoading ? (
                                        <div className="paper-list">
                                            {Array.from({ length: 5 }).map((_, index) => (
                                                <DocRowSkeleton key={index} />
                                            ))}
                                        </div>
                                    ) : feed.length === 0 ? (
                                        <div className="pwc-empty">
                                            {emptyMessage({ locale, search, activeTags, source })}
                                            {activeFilterCount > 0 ? (
                                                <div>
                                                    <button className="chip-clear" style={{ marginTop: 10 }} onClick={clearAllFilters}>
                                                        {locale === 'zh' ? '清除筛选' : 'Clear filters'}
                                                    </button>
                                                </div>
                                            ) : null}
                                        </div>
                                    ) : (
                                        <>
                                            <div className="paper-list">
                                                {feed.slice(0, visible).map((entry) => (
                                                    <DocLibraryRow
                                                        key={entry.key}
                                                        doc={entry.doc}
                                                        locale={locale}
                                                        selectedTags={activeTags}
                                                        onPreview={() => setSelectedDocId(entry.doc.id)}
                                                        onOpen={() => openDocument(entry.doc.id)}
                                                        onTagClick={onTagClick}
                                                    />
                                                ))}
                                            </div>
                                            {visible < feed.length ? (
                                                <div style={{ marginTop: 28, display: 'flex', justifyContent: 'center' }}>
                                                    <button className="load-more" onClick={() => setVisible((value) => value + PAGE_SIZE)}>
                                                        {locale === 'zh' ? `加载更多 ${feed.length - visible}` : `Load more ${feed.length - visible}`}
                                                    </button>
                                                </div>
                                            ) : null}
                                        </>
                                    )}
                                </div>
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
        </main>
    )
}

function FacetGroup({ title, badge, children }: { title: string; badge?: number; children: ReactNode }) {
    const [open, setOpen] = useState(true)
    return (
        <div className="border-b border-gray-100 py-3 dark:border-gray-800">
            <button type="button" onClick={() => setOpen((value) => !value)} className="mb-2 flex w-full items-center gap-1.5 text-left">
                <span className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">{title}</span>
                {badge ? <span className="rounded-full bg-black px-1.5 text-[10px] leading-tight text-white dark:bg-white dark:text-black">{badge}</span> : null}
                <svg className={cn('ml-auto h-3.5 w-3.5 flex-none text-gray-400 transition-transform', open && 'rotate-90')} viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="M6 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </button>
            {open ? <div className="flex flex-wrap gap-1.5">{children}</div> : null}
        </div>
    )
}

function Pill({
    active,
    count,
    dot,
    icon,
    onClick,
    children,
}: {
    active: boolean
    count?: number
    dot?: string
    icon?: ReactNode
    onClick: () => void
    children: ReactNode
}) {
    return (
        <button type="button" onClick={onClick} className={cn('tag', active ? 'tag-active' : 'tag-white')}>
            {icon ? (
                <span className="flex-none">{icon}</span>
            ) : dot ? (
                <span className="h-2 w-2 flex-none rounded-full" style={{ backgroundColor: dot }} />
            ) : null}
            <span className="truncate">{children}</span>
            {count != null ? <span className="opacity-60">{count}</span> : null}
        </button>
    )
}

const GridIcon = () => (
    <svg className="h-3.5 w-3.5 flex-none" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.2" />
        <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.2" />
        <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.2" />
        <rect x="9" y="9" width="4.5" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.2" />
    </svg>
)

const DocIcon = () => (
    <svg className="h-3.5 w-3.5 flex-none" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M9 1.8H4.8A1.3 1.3 0 0 0 3.5 3.1v9.8a1.3 1.3 0 0 0 1.3 1.3h6.4a1.3 1.3 0 0 0 1.3-1.3V5.3L9 1.8z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M9 1.8V5.3h3.5M5.8 8.6h4.4M5.8 11h4.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
)

const HexIcon = () => (
    <svg className="h-3.5 w-3.5 flex-none" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 1.6l5.5 3.1v6.6L8 14.4 2.5 11.3V4.7L8 1.6z" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M2.6 4.8L8 7.9l5.4-3.1M8 7.9v6.4" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
    </svg>
)

const LockIcon = () => (
    <svg className="h-3.5 w-3.5 flex-none" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="3.5" y="7" width="9" height="6.5" rx="1.3" stroke="currentColor" strokeWidth="1.2" />
        <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
)

const GlobeIcon = () => (
    <svg className="h-3.5 w-3.5 flex-none" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.2" />
        <path d="M2.2 8h11.6M8 2.2c1.7 1.6 2.6 3.7 2.6 5.8S9.7 12.2 8 13.8C6.3 12.2 5.4 10.1 5.4 8S6.3 3.8 8 2.2z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
)

const CodesetIcon = () => (
    <svg className="resource-icon" width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 1.6l5.5 3.1v6.6L8 14.4 2.5 11.3V4.7L8 1.6z" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M2.6 4.8L8 7.9l5.4-3.1M8 7.9v6.4" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
    </svg>
)

const ParadigmIcon = () => (
    <svg className="resource-icon" width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="2.4" y="2.4" width="11.2" height="11.2" rx="1.4" stroke="currentColor" strokeWidth="1.1" />
        <path d="M2.6 6.1h10.8M6.2 6.3v7" stroke="currentColor" strokeWidth="1.1" />
    </svg>
)

function ResourceGutter({ codesets, paradigm, locale }: { codesets: number; paradigm: boolean; locale: Locale }) {
    return (
        <div className="paper-resources">
            <div className="paper-resource" title={locale === 'zh' ? '关联 Codeset' : 'Bound codesets'}>
                <CodesetIcon />
                <span className={cn('resource-value', !codesets && 'muted')}>{codesets || '-'}</span>
                <span className="resource-label">Codesets</span>
            </div>
            <div className="paper-resource" title={locale === 'zh' ? '关联写作范式' : 'Bound paradigm'}>
                <ParadigmIcon />
                <span className={cn('resource-value', !paradigm && 'muted')}>{paradigm ? '✓' : '-'}</span>
                <span className="resource-label">{locale === 'zh' ? '范式' : 'Paradigm'}</span>
            </div>
        </div>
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
    locale,
    selectedTags,
    onPreview,
    onOpen,
    onTagClick,
}: {
    doc: DocumentItem
    locale: Locale
    selectedTags: Set<string>
    onPreview: () => void
    onOpen: () => void
    onTagClick: (tag: string) => void
}) {
    const summary = useMemo(() => extractFirstParagraph(doc.markdown || '', 320), [doc.markdown])
    const modules = countModules(doc)
    const tags = (doc.tags || []).slice(0, 6)
    const codesets = doc.source_space_item_id ? 1 : 0
    const paradigm = !!(doc.framework && doc.framework.trim())

    return (
        <article
            onMouseEnter={onPreview}
            onFocus={onPreview}
            className="paper-card"
        >
            <DocThumb doc={doc} onOpen={onOpen} />
            <div className="paper-body">
                <div className="paper-body-main">
                    <div className="paper-meta-line">
                        <span>{formatDate(doc.updated_at, locale)}</span>
                        <span className="sep">·</span>
                        <span>{locale === 'zh' ? `${doc.word_count || 0} 字` : `${compactNumber(doc.word_count || 0)} words`}</span>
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
                    <h3 className="paper-title" onClick={onOpen}>{doc.title || (locale === 'zh' ? '无标题' : 'Untitled')}</h3>
                    {summary ? <p className="paper-abstract">{summary}</p> : null}
                    {tags.length > 0 ? (
                        <div className="paper-tags">
                            {tags.map((tag) => {
                                const color = tagColor(tag)
                                return (
                                    <button
                                        type="button"
                                        key={tag}
                                        className={cn('tag-chip', selectedTags.has(tag) && 'sel')}
                                        style={{ background: color.bg, color: color.fg }}
                                        onClick={(event) => {
                                            event.stopPropagation()
                                            onTagClick(tag)
                                        }}
                                    >
                                        <span className="dot" />
                                        {tag}
                                    </button>
                                )
                            })}
                        </div>
                    ) : null}
                </div>
                <ResourceGutter codesets={codesets} paradigm={paradigm} locale={locale} />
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

function emptyMessage({ locale, search, activeTags, source }: { locale: Locale; search: string; activeTags: Set<string>; source: DocSource }) {
    if (search.trim()) {
        return locale === 'zh'
            ? `没有匹配「${search.trim()}」的文档。`
            : `No documents match "${search.trim()}".`
    }
    if (source === 'codeset') {
        return locale === 'zh' ? '没有已发布到文档库的 Codeset 笔记。' : 'No published codeset notes in this library.'
    }
    if (activeTags.size > 0) {
        return locale === 'zh' ? '没有含已选标签的文档。' : 'No documents with selected tags.'
    }
    return locale === 'zh' ? '这个文档集还没有文章。' : 'This collection has no articles yet.'
}
