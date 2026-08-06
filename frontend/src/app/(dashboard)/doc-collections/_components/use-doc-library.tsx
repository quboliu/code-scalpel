'use client'

import { useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { DocumentItem, DocumentTagCount } from '@/lib/api'
import type { Locale } from '@/lib/i18n'
import {
    PAGE_SIZE,
    TAG_NOISE,
    isProfileCardName,
    type DocSortKey,
    type DocSource,
    type DocVisibility,
    type FeedEntry,
} from './doc-collections-model'
import { DocIcon, GridIcon, HexIcon } from './doc-filter-icons'

export interface DocLibraryState {
    visibleDocuments: DocumentItem[]
    hasDocuments: boolean
    feed: FeedEntry[]
    visible: number
    loadMore: () => void
    search: string
    setSearch: (value: string) => void
    sort: DocSortKey
    setSort: (value: DocSortKey) => void
    sortOptions: { key: DocSortKey; label: string }[]
    filtersOpen: boolean
    setFiltersOpen: Dispatch<SetStateAction<boolean>>
    showAllTags: boolean
    setShowAllTags: Dispatch<SetStateAction<boolean>>
    topicTags: DocumentTagCount[]
    shownTopics: DocumentTagCount[]
    activeTags: Set<string>
    toggleTag: (name: string) => void
    onTagClick: (tag: string) => void
    source: DocSource
    setSource: (value: DocSource) => void
    sourceOptions: { value: DocSource; label: string; count: number; icon: ReactNode }[]
    sourceLabel: string
    activeVis: Set<DocVisibility>
    toggleVisibility: (visibility: DocVisibility) => void
    visibilityFacets: [DocVisibility, number][]
    visibilityLabel: (visibility: DocVisibility) => string
    activeFilterCount: number
    clearAllFilters: () => void
    selectedDoc: DocumentItem | null
    selectDoc: (id: string) => void
    openDocument: (id: string) => void
    previewOpen: boolean
    setPreviewOpen: Dispatch<SetStateAction<boolean>>
}

export function useDocLibrary(
    allDocuments: DocumentItem[],
    tags: DocumentTagCount[],
    locale: Locale,
    urlDocId: string | null = null,
): DocLibraryState {
    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const [activeTags, setActiveTags] = useState<Set<string>>(new Set())
    const [search, setSearch] = useState('')
    const [source, setSource] = useState<DocSource>('all')
    const [activeVis, setActiveVis] = useState<Set<DocVisibility>>(new Set())
    const [sort, setSort] = useState<DocSortKey>('updated')
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [showAllTags, setShowAllTags] = useState(false)
    const [visible, setVisible] = useState(PAGE_SIZE)
    const [previewOpen, setPreviewOpen] = useState(true)

    const visibleDocuments = useMemo(
        () => allDocuments.filter((d) => !(d.source_space_item_id && isProfileCardName(d.title))),
        [allDocuments],
    )
    const hasDocuments = visibleDocuments.length > 0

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

    // 预览选中以 URL `?doc=` 为唯一真源：id 合法且在当前 feed 中才选中；
    // 缺失/非法/不在 feed 时视觉回落 feed[0]，不反向清洗 URL；feed 为空则无选中。
    const selectedDoc = useMemo(() => {
        if (feed.length === 0) return null
        return feed.find((entry) => entry.doc.id === urlDocId)?.doc ?? feed[0].doc
    }, [feed, urlDocId])

    // hover/focus 预览只改 URL：写入 doc=<id> 并保留其它 query 参数；
    // 与当前 query 完全一致时跳过 replace，避免重复导航。
    const selectDoc = (id: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('doc', id)
        const query = params.toString()
        if (query === searchParams.toString()) return
        router.replace(`${pathname}?${query}`, { scroll: false })
    }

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

    return {
        visibleDocuments,
        hasDocuments,
        feed,
        visible,
        loadMore: () => setVisible((value) => value + PAGE_SIZE),
        search,
        setSearch,
        sort,
        setSort,
        sortOptions,
        filtersOpen,
        setFiltersOpen,
        showAllTags,
        setShowAllTags,
        topicTags,
        shownTopics,
        activeTags,
        toggleTag,
        onTagClick,
        source,
        setSource,
        sourceOptions,
        sourceLabel,
        activeVis,
        toggleVisibility,
        visibilityFacets,
        visibilityLabel,
        activeFilterCount,
        clearAllFilters,
        selectedDoc,
        selectDoc,
        openDocument,
        previewOpen,
        setPreviewOpen,
    }
}
