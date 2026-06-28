'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    Archive,
    FileText,
    FolderGit2,
    Layers,
    Lock,
    MoreVertical,
    Pin,
    PinOff,
    Plus,
    UploadCloud,
    Search,
    Settings2,
    Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocumentItem, type DocumentParadigmBinding, type DocumentTagCount, type ParadigmListItem, type SpaceFileItem } from '@/lib/api'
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
import { formatDate } from '@/lib/utils'
import { useI18n, type Locale } from '@/lib/i18n'
import { ParadigmWorkspace } from '@/components/doc-collection/ParadigmWorkspace'
import { TagManagerDialog } from '@/components/doc-collection/TagManagerDialog'
import {
    extractFirstParagraph,
    tagColor,
} from '@/lib/tag-color'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'

/**
 * doc-collections —— v2 paper-list 文档库。
 * 业务数据不动：documents.tags 仍是 jsonb string[]，配色由前端 hash 计算。
 */

// 合并网格条目：内置文档 与 来自 codeset 的 markdown 文件混排到同一 feed。
type FeedEntry =
    | { kind: 'doc'; key: string; doc: DocumentItem; updatedAt: string; pinned: boolean }
    | { kind: 'codeset'; key: string; file: SpaceFileItem; updatedAt: string }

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
    // Task 202605240439：activeTag (string|null) → activeTags (Set<string>)，多选 OR
    const [activeTags, setActiveTags] = useState<Set<string>>(new Set())
    const [search, setSearch] = useState('')
    // PR2b: 标签管理 Dialog 开关
    const [tagManagerOpen, setTagManagerOpen] = useState(false)
    // 进入范式工作台时隐藏页面级头部（沉浸全屏）
    const [paradigmWorkbenchActive, setParadigmWorkbenchActive] = useState(false)
    const [activeView, setActiveView] = useState<'articles' | 'templates'>('articles')
    // 来源筛选：内置文档 vs 来自 codeset 的 markdown 文件（合并网格混排时用于区分/过滤）
    const [sourceFilter, setSourceFilter] = useState<'all' | 'builtin' | 'codeset'>('all')
    const [activeVis, setActiveVis] = useState<Set<DocVisibility>>(new Set())
    // 排序 + 窄屏 facet 折叠（对齐 codesets 设计语言）
    const [sort, setSort] = useState<DocSortKey>('updated')
    const [filtersOpen, setFiltersOpen] = useState(false)
    const collectionsQuery = useQuery({
        queryKey: ['doc-collections-resolve-default'],
        queryFn: () => api.docCollections.list(),
    })
    const defaultCollectionId = useMemo(() => {
        const list = collectionsQuery.data?.collections || []
        return (list.find((c) => c.slug === 'default') || list[0])?.id
    }, [collectionsQuery.data])

    // 多选 OR 过滤改为前端聚合：拿全部 doc，前端按 activeTags 集合过滤。
    // 不传 tag 参数；不动后端 listDocuments 的单 tag 过滤契约。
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

    // PR2b: pin toggle + archive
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

    // Phase B 资产模型：per-doc 发布到 Market(public) / 撤回(private)。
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

    // Phase C1（只读汇聚）：来自我的 codeset Space 的 markdown 文件。
    // task 202606012100-phase-c-aggregation。
    // TODO(phase-c2): lazy promotion / codeset↔Document 绑定。
    const spaceMarkdownQuery = useQuery({
        queryKey: ['space-my-files-markdown'],
        queryFn: () => api.space.listMyFiles({ kinds: 'markdown', page_size: 50 }),
    })
    const spaceMarkdownFiles: SpaceFileItem[] = useMemo(() => spaceMarkdownQuery.data?.items || [], [spaceMarkdownQuery.data?.items])
    const allDocuments: DocumentItem[] = useMemo(() => documentsQuery.data?.documents || [], [documentsQuery.data?.documents])
    const tags: DocumentTagCount[] = useMemo(() => tagsQuery.data?.tags || [], [tagsQuery.data?.tags])
    const isLoading = collectionsQuery.isLoading || documentsQuery.isLoading

    // codeset 每库自动生成的「画像卡」profile-card（中/英）不是文章，一律不进 Document Library：
    // ① 排除 codeset 来源文件本身；② 排除已被接入成 Document 的画像卡（source 溯源 + 文件名匹配）。
    const isProfileCardName = (name: string) =>
        name === 'profile-card.md' || name === 'profile-card.en.md'
    const visibleDocuments = useMemo(
        () => allDocuments.filter((d) => !(d.source_space_item_id && isProfileCardName(d.title))),
        [allDocuments],
    )
    const visibleCodesetFiles = useMemo(
        () => spaceMarkdownFiles.filter((f) => !isProfileCardName(f.name)),
        [spaceMarkdownFiles],
    )
    const promotedSourceIds = useMemo(
        () => new Set(allDocuments.map((d) => d.source_space_item_id).filter(Boolean) as string[]),
        [allDocuments],
    )
    const browsableCodesetFiles = useMemo(
        () => visibleCodesetFiles.filter((f) => !promotedSourceIds.has(f.id)),
        [promotedSourceIds, visibleCodesetFiles],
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

    // 合并 feed：内置文档 + 来自 codeset 的 markdown 文件，混排到同一网格。
    // 来源筛选 sourceFilter 控制纳入哪类；codeset 文件无 tags，标签筛选生效时不参与。
    const feed = useMemo<FeedEntry[]>(() => {
        const q = search.trim().toLowerCase()
        const entries: FeedEntry[] = []
        if (sourceFilter !== 'codeset') {
            let list = visibleDocuments
            // OR 多选：至少含一个选中 tag 才显示；activeTags 为空时不过滤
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
        }
        if (sourceFilter !== 'builtin' && activeTags.size === 0 && activeVis.size === 0) {
            let list = browsableCodesetFiles
            if (q) list = list.filter((f) => f.name.toLowerCase().includes(q))
            for (const f of list) {
                entries.push({ kind: 'codeset', key: `cs:${f.id}`, file: f, updatedAt: f.updated_at })
            }
        }
        // 置顶（仅内置文档）始终在前；其余按 sort 维度排
        const entryName = (e: FeedEntry) => (e.kind === 'doc' ? e.doc.title : e.file.name)
        const entryCreated = (e: FeedEntry) => (e.kind === 'doc' ? e.doc.created_at : e.file.updated_at)
        const entryWords = (e: FeedEntry) => (e.kind === 'doc' ? e.doc.word_count || 0 : 0)
        return entries.sort((a, b) => {
            const ap = a.kind === 'doc' && a.pinned ? 1 : 0
            const bp = b.kind === 'doc' && b.pinned ? 1 : 0
            if (ap !== bp) return bp - ap
            switch (sort) {
                case 'name_asc':
                    return entryName(a).localeCompare(entryName(b))
                case 'words':
                    return entryWords(b) - entryWords(a)
                case 'created':
                    return (entryCreated(b) || '').localeCompare(entryCreated(a) || '')
                case 'updated':
                default:
                    return (b.updatedAt || '').localeCompare(a.updatedAt || '')
            }
        })
    }, [activeTags, activeVis, browsableCodesetFiles, search, sourceFilter, sort, visibleDocuments])

    const hasCodesetFiles = browsableCodesetFiles.length > 0

    // 懒接入：点开 codeset 文件 = 幂等 get-or-create 成 Document，跳文档详情页（统一文档体验）。
    // 后端 promote 已幂等（按 source_space_item_id + owner 去重），双击安全。
    const openCodesetMutation = useMutation({
        mutationFn: (itemId: string) => api.space.promoteFile(itemId),
        onSuccess: (doc) => {
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            queryClient.invalidateQueries({ queryKey: ['space-my-files-markdown'] })
            router.push(`/doc-collections/${doc.id}`)
        },
        onError: () => toast.error(locale === 'zh' ? '打开失败，请重试' : 'Failed to open document'),
    })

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
        setSourceFilter('all')
    }
    const toggleVisibility = (visibility: DocVisibility) => {
        setActiveVis((prev) => {
            const next = new Set(prev)
            if (next.has(visibility)) next.delete(visibility)
            else next.add(visibility)
            return next
        })
    }
    const activeFilterCount = activeTags.size + activeVis.size + (sourceFilter !== 'all' ? 1 : 0) + (search.trim() ? 1 : 0)

    const sortOptions: { key: DocSortKey; label: string }[] = [
        { key: 'updated', label: locale === 'zh' ? '最近更新' : 'Recently updated' },
        { key: 'created', label: locale === 'zh' ? '最新' : 'Newest' },
        { key: 'words', label: locale === 'zh' ? '最长' : 'Longest' },
        { key: 'name_asc', label: locale === 'zh' ? '标题' : 'Title' },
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
        ...(hasCodesetFiles
            ? [
                  {
                      id: 'source',
                      title: locale === 'zh' ? '来源' : 'Source',
                      items: [
                          {
                              id: 'all',
                              label: locale === 'zh' ? '全部' : 'All',
                              selected: sourceFilter === 'all',
                              countAsActive: false,
                              onToggle: () => setSourceFilter('all'),
                              count: visibleDocuments.length + browsableCodesetFiles.length,
                          },
                          {
                              id: 'builtin',
                              label: locale === 'zh' ? '文章' : 'Articles',
                              selected: sourceFilter === 'builtin',
                              onToggle: () => setSourceFilter((p) => (p === 'builtin' ? 'all' : 'builtin')),
                              count: visibleDocuments.length,
                              icon: <FileText className="h-3.5 w-3.5" />,
                          },
                          {
                              id: 'codeset',
                              label: locale === 'zh' ? '代码集笔记' : 'Codeset notes',
                              selected: sourceFilter === 'codeset',
                              onToggle: () => setSourceFilter((p) => (p === 'codeset' ? 'all' : 'codeset')),
                              count: browsableCodesetFiles.length,
                              icon: <FolderGit2 className="h-3.5 w-3.5" />,
                          },
                      ],
                  },
              ]
            : []),
        ...(visibilityFacets.length > 0
            ? [
                  {
                      id: 'visibility',
                      title: 'Visibility',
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
                className="mt-4 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-full border border-black/[0.08] text-[12px] font-medium text-neutral-600 transition-colors hover:border-black/15 hover:bg-neutral-50 hover:text-neutral-950"
            >
                <Settings2 className="h-3.5 w-3.5" />
                {locale === 'zh' ? '管理标签' : 'Manage tags'}
            </button>
        ) : null

    const headerAction = activeView === 'articles' ? (
        !creating ? (
            <Button size="sm" className="gap-1.5 rounded-full px-3.5" onClick={() => setCreating(true)} disabled={!defaultCollectionId}>
                <Plus className="h-3.5 w-3.5" />
                {locale === 'zh' ? '新建文档' : 'New Document'}
            </Button>
        ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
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
                    className="h-9 w-48 rounded-full border border-black/[0.08] bg-white px-3 text-sm outline-none focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                />
                <Button
                    size="sm"
                    className="rounded-full px-3.5"
                    onClick={() => newTitle.trim() && createMutation.mutate(newTitle.trim())}
                    isLoading={createMutation.isPending}
                >
                    {locale === 'zh' ? '创建' : 'Create'}
                </Button>
                <Button size="sm" variant="ghost" className="rounded-full px-3.5" onClick={() => { setCreating(false); setNewTitle('') }}>
                    {locale === 'zh' ? '取消' : 'Cancel'}
                </Button>
            </div>
        )
    ) : undefined

    return (
        <Tabs
            value={activeView}
            onValueChange={(value) => setActiveView(value as 'articles' | 'templates')}
            className="flex h-[calc(100vh-3.5rem)] min-h-0 flex-col overflow-hidden bg-white text-foreground"
        >
            {activeView === 'templates' && !paradigmWorkbenchActive ? (
                <div className="border-b border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-950">
                    <div className="container mx-auto px-4 py-4">
                        <TabsList className="bg-neutral-100/80">
                            <TabsTrigger value="articles" className="gap-1.5">
                                <FileText className="h-3.5 w-3.5" />
                                {locale === 'zh' ? '文章视图' : 'Articles'}
                            </TabsTrigger>
                            <TabsTrigger value="templates" className="gap-1.5">
                                <Layers className="h-3.5 w-3.5" />
                                {locale === 'zh' ? '模板视图' : 'Templates'}
                            </TabsTrigger>
                        </TabsList>
                    </div>
                </div>
            ) : null}

            {activeView === 'articles' && defaultCollectionId && (
                <TagManagerDialog
                    open={tagManagerOpen}
                    onOpenChange={setTagManagerOpen}
                    collectionId={defaultCollectionId}
                    tags={tags}
                />
            )}

            <TabsContent value="articles" className="mt-0 min-h-0 flex-1 overflow-y-auto bg-white lg:overflow-hidden dark:bg-gray-950">
                <div className="pwc h-full min-h-0">
                    <div className="min-h-0 lg:grid lg:h-full lg:grid-cols-12 lg:items-start lg:gap-6">
                        <aside className="no-scrollbar hidden lg:col-span-3 lg:block lg:sticky lg:top-0 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain">
                            <FilterRail
                                title={locale === 'zh' ? '筛选' : 'Filters'}
                                activeCount={activeFilterCount}
                                sections={filterSections}
                                clearLabel={locale === 'zh' ? '清除' : 'Clear'}
                                onClear={clearAllFilters}
                            />
                            {tagManagerAction}
                        </aside>

                        <main className="min-w-0 lg:col-span-9 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
                            <div className="mb-3 flex flex-wrap items-center gap-3">
                                <div className="flex items-baseline gap-2 text-lg">
                                    <h1 className="font-semibold leading-7">{locale === 'zh' ? '文章' : 'Articles'}</h1>
                                    <span className="text-sm font-normal text-gray-400">
                                        {isLoading ? '...' : feed.length}
                                        {!isLoading && feed.length !== visibleDocuments.length + browsableCodesetFiles.length && (
                                            <span className="text-gray-300"> / {visibleDocuments.length + browsableCodesetFiles.length}</span>
                                        )}
                                    </span>
                                </div>
                                <div className="relative min-w-0 flex-1 sm:max-w-xs">
                                    <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                                    <input
                                        type="text"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        placeholder={locale === 'zh' ? '按标题筛选...' : 'Filter by title...'}
                                        spellCheck={false}
                                        className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setFiltersOpen((v) => !v)}
                                    className={`btn rounded-full lg:hidden ${filtersOpen || activeFilterCount > 0 ? 'border-gray-900 text-gray-950 dark:border-gray-100 dark:text-gray-100' : ''}`}
                                >
                                    {locale === 'zh' ? '筛选' : 'Filters'}
                                    {activeFilterCount > 0 && (
                                        <span className="rounded-full bg-black px-1.5 text-xs text-white dark:bg-white dark:text-black">{activeFilterCount}</span>
                                    )}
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
                                <button type="button" onClick={() => setActiveView('templates')} className="btn rounded-full">
                                    <Layers className="h-3.5 w-3.5" />
                                    {locale === 'zh' ? '模板' : 'Templates'}
                                </button>
                                {headerAction}
                            </div>

                            {filtersOpen && (
                                <div className="mb-4 rounded-xl border border-gray-100 px-3 lg:hidden dark:border-gray-800">
                                    <FilterRail
                                        title={locale === 'zh' ? '筛选' : 'Filters'}
                                        activeCount={activeFilterCount}
                                        sections={filterSections}
                                        clearLabel={locale === 'zh' ? '清除' : 'Clear'}
                                        onClear={clearAllFilters}
                                    />
                                    {tagManagerAction}
                                </div>
                            )}

                            {activeFilterCount > 0 && (
                                <div className="mb-3 flex flex-wrap items-center gap-1.5">
                                    {sourceFilter !== 'all' && (
                                        <FilterChip onRemove={() => setSourceFilter('all')}>
                                            <span className="text-gray-400">{locale === 'zh' ? '来源' : 'Source'}:</span>
                                            {sourceFilter === 'builtin' ? (locale === 'zh' ? '文章' : 'Articles') : locale === 'zh' ? '代码集笔记' : 'Codeset notes'}
                                        </FilterChip>
                                    )}
                                    {Array.from(activeVis).map((visibility) => (
                                        <FilterChip key={visibility} onRemove={() => toggleVisibility(visibility)}>
                                            <span className="text-gray-400">Visibility:</span>
                                            {visibility === 'public' ? 'Public' : 'Private'}
                                        </FilterChip>
                                    ))}
                                    {Array.from(activeTags).map((tname) => (
                                        <FilterChip key={tname} onRemove={() => toggleTag(tname)}>
                                            <span className="h-2 w-2 rounded-full" style={{ background: tagColor(tname).fg }} />
                                            {tname}
                                        </FilterChip>
                                    ))}
                                    {search.trim() && (
                                        <FilterChip onRemove={() => setSearch('')}>
                                            <span className="text-gray-400">{locale === 'zh' ? '搜索' : 'Query'}:</span>
                                            {search.trim()}
                                        </FilterChip>
                                    )}
                                    <button onClick={clearAllFilters} className="px-1 text-xs text-blue-600 hover:underline dark:text-blue-400">
                                        {locale === 'zh' ? '清除全部' : 'Clear all'}
                                    </button>
                                </div>
                            )}

                            {isLoading || spaceMarkdownQuery.isLoading ? (
                                <div className="paper-list">
                                    {Array.from({ length: 5 }).map((_, index) => (
                                        <div key={index} className="paper-card">
                                            <div className="pwc-skel" style={{ width: 160, height: 220 }} />
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                                <div className="pwc-skel" style={{ height: 14, width: 120 }} />
                                                <div className="pwc-skel" style={{ height: 24, width: '70%' }} />
                                                <div className="pwc-skel" style={{ height: 48, width: '100%' }} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : feed.length === 0 ? (
                                <div className="pwc-empty">
                                    {search.trim()
                                        ? locale === 'zh'
                                            ? `没有匹配「${search.trim()}」的文档。`
                                            : `No documents match "${search.trim()}".`
                                        : activeTags.size > 0
                                          ? locale === 'zh'
                                              ? '没有含已选标签的文档。'
                                              : 'No documents with selected tags.'
                                          : sourceFilter === 'codeset'
                                            ? locale === 'zh'
                                                ? '没有来自 codeset 的 markdown 文件。'
                                                : 'No markdown files from codesets.'
                                            : locale === 'zh'
                                              ? '这个文档集还没有文章。'
                                              : 'This collection has no articles yet.'}
                                </div>
                            ) : (
                                <div className="paper-list">
                                    {feed.map((entry) => {
                                        if (entry.kind === 'codeset') {
                                            const file = entry.file
                                            return (
                                                <CodesetPaperCard
                                                    key={entry.key}
                                                    file={file}
                                                    locale={locale}
                                                    onOpen={() => openCodesetMutation.mutate(file.id)}
                                                    opening={openCodesetMutation.isPending}
                                                />
                                            )
                                        }
                                        const doc = entry.doc
                                        const isPublished = doc.visibility === 'public'
                                        const onTagClick = (tag: string) => {
                                            setActiveTags((prev) => {
                                                const next = new Set(prev)
                                                next.add(tag)
                                                return next
                                            })
                                            if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
                                        }
                                        return (
                                            <DocPaperCard
                                                key={entry.key}
                                                doc={doc}
                                                tagsMeta={tags}
                                                locale={locale}
                                                selectedTags={activeTags}
                                                onOpen={() => router.push(`/doc-collections/${doc.id}`)}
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
                        </main>
                    </div>
                </div>
            </TabsContent>

            <TabsContent value="templates" className={paradigmWorkbenchActive ? 'mt-0 min-h-0 flex-1' : 'mt-0 min-h-0 flex-1 overflow-y-auto bg-white py-6 dark:bg-gray-950'}>
                {paradigmWorkbenchActive ? (
                    <ParadigmWorkspace onWorkbenchActiveChange={setParadigmWorkbenchActive} />
                ) : (
                    <div className="container mx-auto px-4">
                        <ParadigmWorkspace onWorkbenchActiveChange={setParadigmWorkbenchActive} />
                    </div>
                )}
            </TabsContent>
        </Tabs>
    )
}

/* ─── 子组件 ──────────────────────────────────────────────────────────────── */

function FilterChip({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
    return (
        <button
            type="button"
            onClick={onRemove}
            className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-700 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300"
        >
            {children}
            <svg width="9" height="9" viewBox="0 0 10 10" className="text-gray-400" aria-hidden="true">
                <path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
        </button>
    )
}

function DocThumb({ doc, onOpen }: { doc: DocumentItem; onOpen: () => void }) {
    return (
        <div className="paper-thumb-wrap">
            <div className="paper-thumb-card" onClick={onOpen}>
                <div className="tt-kicker">{doc.icon ? `${doc.icon} ` : ''}Article</div>
                <div className="tt-title">{doc.title || 'Untitled'}</div>
                <div className="tt-rule" />
                <div className="tt-body">{extractFirstParagraph(doc.markdown || '', 260)}</div>
            </div>
        </div>
    )
}

function CodesetThumb({ file, onOpen }: { file: SpaceFileItem; onOpen: () => void }) {
    return (
        <div className="paper-thumb-wrap">
            <div className="paper-thumb-card paper-thumb-card--codeset" onClick={onOpen}>
                <div className="tt-kicker">Codeset note</div>
                <div className="tt-title">{file.name}</div>
                <div className="tt-rule" />
                <div className="tt-body">{`${file.project_name}\n${file.path}`}</div>
            </div>
        </div>
    )
}

function ResourceGutter({ codesets, paradigm }: { codesets: number; paradigm: boolean }) {
    return (
        <div className="paper-resources">
            <div className="paper-resource" title="Bound codesets">
                <FolderGit2 className="resource-icon h-3.5 w-3.5" />
                <span className={`resource-value${codesets ? '' : ' muted'}`}>{codesets || '—'}</span>
                <span className="resource-label">codesets</span>
            </div>
            <div className="paper-resource" title="Writing paradigm">
                <Layers className="resource-icon h-3.5 w-3.5" />
                <span className={`resource-value${paradigm ? '' : ' muted'}`}>{paradigm ? '✓' : '—'}</span>
                <span className="resource-label">paradigm</span>
            </div>
        </div>
    )
}

function CodesetPaperCard({
    file,
    locale,
    onOpen,
    opening,
}: {
    file: SpaceFileItem
    locale: Locale
    onOpen: () => void
    opening: boolean
}) {
    return (
        <article className="paper-card">
            <CodesetThumb file={file} onOpen={onOpen} />
            <div className="paper-body">
                <div className="paper-body-main">
                    <div className="paper-meta-line">
                        <span>{formatDate(file.updated_at, locale)}</span>
                        <span className="sep">·</span>
                        <span>代码集</span>
                    </div>
                    <h3 className="paper-title" onClick={() => !opening && onOpen()}>{file.name}</h3>
                    <div className="paper-submeta"><span className="faint">{file.project_name}</span></div>
                    <div className="paper-path">{file.path}</div>
                    <div className="paper-tags">
                        <button type="button" className="method-chip" onClick={() => !opening && onOpen()}>Markdown</button>
                        <span className="tag-chip" style={{ background: '#ecfdf5', color: '#065f46' }}>
                            <span className="dot" />
                            可导入
                        </span>
                    </div>
                </div>
                <ResourceGutter codesets={1} paradigm={false} />
            </div>
        </article>
    )
}

function countModules(doc: DocumentItem): number {
    const att = doc.attachments || {}
    return ['structure', 'format', 'reasoning'].filter(
        (k) => typeof att[k] === 'string' && (att[k] as string).trim().length > 0,
    ).length
}

function DocPaperCard({
    doc,
    tagsMeta,
    locale,
    selectedTags,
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
    selectedTags: Set<string>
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
    const codesets = doc.source_space_item_id ? 1 : 0
    const paradigm = Boolean(doc.framework && doc.framework.trim())

    return (
        <article className="paper-card group relative">
            <DocThumb doc={doc} onOpen={onOpen} />
            <div className="paper-body">
                <div className="paper-body-main">
                    <div className="paper-meta-line">
                        <span>{formatDate(doc.updated_at, locale)}</span>
                        <span className="sep">·</span>
                        <span>{doc.word_count} 字</span>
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
                    <div className="paper-tags">
                        {tags.map((tag) => {
                            const meta = metaByName.get(tag)
                            const color = meta?.color ? { bg: meta.color, fg: '#fff' } : tagColor(tag)
                            return (
                                <button
                                    type="button"
                                    key={tag}
                                    className={`tag-chip${selectedTags.has(tag) ? ' sel' : ''}`}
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
                <ResourceGutter codesets={codesets} paradigm={paradigm} />
            </div>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        onClick={(event) => event.stopPropagation()}
                        className="absolute right-0 top-5 z-20 rounded-md bg-white/90 p-1.5 text-neutral-400 opacity-0 shadow-sm backdrop-blur transition hover:bg-neutral-100 hover:text-neutral-950 group-hover:opacity-100 focus:opacity-100"
                        aria-label="more"
                    >
                        <MoreVertical className="h-3.5 w-3.5" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44" onClick={(event) => event.stopPropagation()}>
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
        </article>
    )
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
                className={[
                    'inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/80 text-muted-foreground transition hover:text-foreground',
                    compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs',
                ].join(' ')}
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
