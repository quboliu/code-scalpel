'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    Archive,
    ArrowDownAZ,
    Calendar,
    Check,
    ChevronDown,
    Clock3,
    FileText,
    FolderGit2,
    History,
    Layers,
    LayoutGrid,
    List,
    Lock,
    MoreVertical,
    Pin,
    PinOff,
    Plus,
    UploadCloud,
    Search,
    Settings2,
    SlidersHorizontal,
    Trash2,
    X,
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
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatDate } from '@/lib/utils'
import { useI18n, type Locale } from '@/lib/i18n'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { ParadigmWorkspace } from '@/components/doc-collection/ParadigmWorkspace'
import { TagManagerDialog } from '@/components/doc-collection/TagManagerDialog'
import {
    extractFirstParagraph,
    firstEmoji,
    tagColor,
} from '@/lib/tag-color'

/**
 * doc-collections —— 文章卡片画廊。
 *
 * Task 202605240439-doc-collections-card-redesign（PR1）重做封面与标签：
 * - DocCard 改为 Hero 视觉渐变卡：HSL 渐变色块 + Emoji 锚点 + 摘要首段
 * - 标签 hash → HSL 配色，全站一致
 * - 顶部 tag bar 多选 OR 过滤（前端聚合，不动后端）
 * - 卡片标签 pill 可点击 = 追加 filter
 * - sticky header + 标签 >12 折叠
 * - hover ≥500ms 弹 markdown preview tooltip（缓解删 markdown 失落感）
 *
 * 数据不动：documents.tags 仍是 jsonb string[]，配色由前端 hash 计算。
 */

// 合并网格条目：内置文档 与 来自 codeset 的 markdown 文件混排到同一 feed。
type FeedEntry =
    | { kind: 'doc'; key: string; doc: DocumentItem; updatedAt: string; pinned: boolean }
    | { kind: 'codeset'; key: string; file: SpaceFileItem; updatedAt: string }

type DocSortKey = 'updated' | 'created' | 'name_asc' | 'words'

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
    // 排序 + 窄屏 facet 折叠（对齐 codesets 设计语言）
    const [sort, setSort] = useState<DocSortKey>('updated')
    const [filtersOpen, setFiltersOpen] = useState(false)
    // PR2d: Grid/List 视图切换，localStorage 持久（SSR 安全延迟读）
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
    useEffect(() => {
        if (typeof window === 'undefined') return
        const saved = window.localStorage.getItem('doc-collections.view') as 'grid' | 'list' | null
        if (saved === 'grid' || saved === 'list') setViewMode(saved)
    }, [])
    const changeView = (v: 'grid' | 'list') => {
        setViewMode(v)
        if (typeof window !== 'undefined') {
            window.localStorage.setItem('doc-collections.view', v)
        }
    }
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
    const spaceMarkdownFiles: SpaceFileItem[] = spaceMarkdownQuery.data?.items || []

    const allDocuments: DocumentItem[] = documentsQuery.data?.documents || []
    const tags = tagsQuery.data?.tags || []
    const isLoading = collectionsQuery.isLoading || documentsQuery.isLoading

    // 合并 feed：内置文档 + 来自 codeset 的 markdown 文件，混排到同一网格。
    // 来源筛选 sourceFilter 控制纳入哪类；codeset 文件无 tags，标签筛选生效时不参与。
    const feed = useMemo<FeedEntry[]>(() => {
        const q = search.trim().toLowerCase()
        const entries: FeedEntry[] = []
        if (sourceFilter !== 'codeset') {
            let list = allDocuments
            // OR 多选：至少含一个选中 tag 才显示；activeTags 为空时不过滤
            if (activeTags.size > 0) {
                list = list.filter((d) => (d.tags || []).some((t) => activeTags.has(t)))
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
        if (sourceFilter !== 'builtin' && activeTags.size === 0) {
            let list = spaceMarkdownFiles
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
    }, [allDocuments, spaceMarkdownFiles, search, activeTags, sourceFilter, sort])

    const hasCodesetFiles = spaceMarkdownFiles.length > 0

    // Phase C2：codeset markdown 文件提升为独立 Document（原 SpaceFilesSection 内逻辑上移）
    const promoteMutation = useMutation({
        mutationFn: (itemId: string) => api.space.promoteFile(itemId),
        onSuccess: (doc) => {
            queryClient.invalidateQueries({ queryKey: ['doc-flat'] })
            queryClient.invalidateQueries({ queryKey: ['space-my-files-markdown'] })
            toast.success(locale === 'zh' ? '已提升为独立文档' : 'Promoted to document')
            router.push(`/doc-collections/${doc.id}`)
        },
        onError: () => toast.error(locale === 'zh' ? '提升失败，请重试' : 'Failed to promote file'),
    })

    const toggleTag = (name: string) => {
        setActiveTags((prev) => {
            const next = new Set(prev)
            if (next.has(name)) next.delete(name)
            else next.add(name)
            return next
        })
    }

    const clearTags = () => setActiveTags(new Set())
    const clearAllFilters = () => {
        setActiveTags(new Set())
        setSourceFilter('all')
    }
    const activeFilterCount = activeTags.size + (sourceFilter !== 'all' ? 1 : 0)

    const sortOptions: { key: DocSortKey; label: string; icon: React.ReactNode }[] = [
        { key: 'updated', label: locale === 'zh' ? '最近更新' : 'Recently updated', icon: <History className="h-3.5 w-3.5" /> },
        { key: 'created', label: locale === 'zh' ? '最近创建' : 'Recently created', icon: <Clock3 className="h-3.5 w-3.5" /> },
        { key: 'words', label: locale === 'zh' ? '字数最多' : 'Most words', icon: <FileText className="h-3.5 w-3.5" /> },
        { key: 'name_asc', label: locale === 'zh' ? '名称 A–Z' : 'Name A–Z', icon: <ArrowDownAZ className="h-3.5 w-3.5" /> },
    ]
    const currentSort = sortOptions.find((o) => o.key === sort) || sortOptions[0]

    // facet 面板（左侧边栏 + 窄屏折叠共用）
    const facetPanel = (
        <div className="space-y-5">
            {hasCodesetFiles && (
                <FacetGroup title={locale === 'zh' ? '来源' : 'Source'}>
                    <FacetItem
                        checked={sourceFilter === 'builtin'}
                        onToggle={() => setSourceFilter((p) => (p === 'builtin' ? 'all' : 'builtin'))}
                        count={allDocuments.length}
                        icon={<FileText className="h-3.5 w-3.5" />}
                        label={locale === 'zh' ? '内置文档' : 'Built-in'}
                    />
                    <FacetItem
                        checked={sourceFilter === 'codeset'}
                        onToggle={() => setSourceFilter((p) => (p === 'codeset' ? 'all' : 'codeset'))}
                        count={spaceMarkdownFiles.length}
                        icon={<FolderGit2 className="h-3.5 w-3.5" />}
                        label={locale === 'zh' ? '来自 codeset' : 'From codeset'}
                    />
                </FacetGroup>
            )}
            {tags.length > 0 && (
                <FacetGroup
                    title={locale === 'zh' ? '标签' : 'Tags'}
                    action={
                        <button
                            type="button"
                            onClick={() => setTagManagerOpen(true)}
                            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                        >
                            <Settings2 className="h-3 w-3" />
                            {locale === 'zh' ? '管理' : 'Manage'}
                        </button>
                    }
                >
                    <div className="max-h-[340px] space-y-0.5 overflow-y-auto pr-1">
                        {tags.map((tg) => (
                            <FacetItem
                                key={tg.name}
                                checked={activeTags.has(tg.name)}
                                onToggle={() => toggleTag(tg.name)}
                                count={tg.count}
                                dot={tg.color || tagColor(tg.name).fg}
                                label={tg.name}
                            />
                        ))}
                    </div>
                </FacetGroup>
            )}
        </div>
    )

    return (
        <TooltipProvider delayDuration={500}>
            <Tabs
                value={activeView}
                onValueChange={(value) => setActiveView(value as 'articles' | 'templates')}
                className="flex flex-col"
            >
                {/* 进入范式工作台时隐藏页面级头部，让工作台沉浸全屏 */}
                {!(activeView === 'templates' && paradigmWorkbenchActive) ? (
                <>
                {/* 标题区随页滚走（不吸顶）—— 头部压薄设计 */}
                <div className="-mx-6 px-6 pb-3 pt-5">
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        {locale === 'zh' ? 'Document 知识库' : 'Document Library'}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {locale === 'zh' ? '统一浏览文章与写作范式' : 'Browse articles and writing paradigms in one place'}
                    </p>
                </div>

                {/* 吸顶紧凑工具条：Tabs + 搜索 + 标签▾ + 视图切换 + 新建（单行） */}
                <div className="sticky top-0 z-20 -mx-6 flex flex-wrap items-center gap-3 border-b border-border/40 bg-background/85 px-6 py-2.5 backdrop-blur-md">
                    <TabsList className="bg-muted/60">
                        <TabsTrigger value="articles" className="gap-1.5">
                            <FileText className="h-3.5 w-3.5" />
                            {locale === 'zh' ? '文章视图' : 'Articles'}
                        </TabsTrigger>
                        <TabsTrigger value="templates" className="gap-1.5">
                            <Layers className="h-3.5 w-3.5" />
                            {locale === 'zh' ? '模板视图' : 'Templates'}
                        </TabsTrigger>
                    </TabsList>

                    {activeView === 'articles' ? (
                        <div className="ml-auto flex items-center gap-2">
                            {!creating ? (
                                <Button size="sm" className="shrink-0" onClick={() => setCreating(true)} disabled={!defaultCollectionId}>
                                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                                    {locale === 'zh' ? '新建文档' : 'New Document'}
                                </Button>
                            ) : (
                                <div className="flex shrink-0 items-center gap-2">
                                    <input
                                        autoFocus
                                        value={newTitle}
                                        onChange={(e) => setNewTitle(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && newTitle.trim()) createMutation.mutate(newTitle.trim())
                                            if (e.key === 'Escape') { setCreating(false); setNewTitle('') }
                                        }}
                                        placeholder={locale === 'zh' ? '标题' : 'Title'}
                                        className="h-9 w-48 rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-ring/40"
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
                    ) : null}
                </div>
                </>
                ) : null}

                {/* PR2b: Tag manager dialog */}
                {activeView === 'articles' && defaultCollectionId && (
                    <TagManagerDialog
                        open={tagManagerOpen}
                        onOpenChange={setTagManagerOpen}
                        collectionId={defaultCollectionId}
                        tags={tags}
                    />
                )}

                {/* Body — facet 边栏 + 主区（对齐 codesets 设计语言）*/}
                <TabsContent value="articles" className="mt-0 py-6">
                    <div className="lg:grid lg:grid-cols-[210px_1fr] lg:gap-6">
                        <aside className="hidden lg:block">
                            <div className="sticky top-16">{facetPanel}</div>
                        </aside>
                        <div className="min-w-0 space-y-4">
                            {/* 工具条：搜索 + 排序 + 视图切换（窄屏含筛选按钮）*/}
                            <div className="flex flex-wrap items-center gap-2.5">
                                <div className="relative min-w-[180px] flex-1">
                                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                                    <input
                                        type="text"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        placeholder={locale === 'zh' ? '搜索文档标题或正文…' : 'Search documents…'}
                                        className="h-9 w-full rounded-full border border-input bg-muted/40 pl-9 pr-4 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:bg-background focus:ring-2 focus:ring-ring/30"
                                    />
                                </div>
                                {(hasCodesetFiles || tags.length > 0) && (
                                    <button
                                        type="button"
                                        onClick={() => setFiltersOpen((v) => !v)}
                                        className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors lg:hidden ${
                                            filtersOpen || activeFilterCount > 0 ? 'border-foreground/80 text-foreground' : 'border-border/60 text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        <SlidersHorizontal className="h-3.5 w-3.5" />
                                        {locale === 'zh' ? '筛选' : 'Filters'}
                                        {activeFilterCount > 0 && (
                                            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-semibold text-background">{activeFilterCount}</span>
                                        )}
                                    </button>
                                )}
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button type="button" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border/60 px-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
                                            {currentSort.icon}
                                            <span className="hidden sm:inline">{currentSort.label}</span>
                                            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-44">
                                        {sortOptions.map((o) => (
                                            <DropdownMenuItem key={o.key} onClick={() => setSort(o.key)} className="gap-2">
                                                {o.icon}
                                                {o.label}
                                                {sort === o.key && <Check className="ml-auto h-3.5 w-3.5" />}
                                            </DropdownMenuItem>
                                        ))}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                                <div className="inline-flex shrink-0 items-center rounded-md border border-border/60 p-0.5 text-muted-foreground">
                                    <button onClick={() => changeView('grid')} aria-label="Grid view" title={locale === 'zh' ? '网格视图' : 'Grid view'} className={`rounded-sm p-1.5 transition-colors ${viewMode === 'grid' ? 'bg-foreground text-background' : 'hover:text-foreground'}`}>
                                        <LayoutGrid className="h-3.5 w-3.5" />
                                    </button>
                                    <button onClick={() => changeView('list')} aria-label="List view" title={locale === 'zh' ? '列表视图' : 'List view'} className={`rounded-sm p-1.5 transition-colors ${viewMode === 'list' ? 'bg-foreground text-background' : 'hover:text-foreground'}`}>
                                        <List className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                            {filtersOpen && (
                                <div className="rounded-xl border border-border/60 bg-card p-4 lg:hidden">{facetPanel}</div>
                            )}
                            {activeFilterCount > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {sourceFilter !== 'all' && (
                                        <FilterChip onRemove={() => setSourceFilter('all')}>
                                            {sourceFilter === 'builtin' ? (locale === 'zh' ? '内置文档' : 'Built-in') : locale === 'zh' ? '来自 codeset' : 'From codeset'}
                                        </FilterChip>
                                    )}
                                    {Array.from(activeTags).map((tname) => (
                                        <FilterChip key={tname} onRemove={() => toggleTag(tname)}>
                                            <span className="h-2 w-2 rounded-full" style={{ background: tagColor(tname).fg }} />
                                            {tname}
                                        </FilterChip>
                                    ))}
                                    <button onClick={clearAllFilters} className="ml-1 text-[12px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                                        {locale === 'zh' ? '清除全部' : 'Clear all'}
                                    </button>
                                </div>
                            )}
                            {isLoading ? (
                        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                            {[...Array(6)].map((_, i) => (
                                <Skeleton key={i} className="h-[280px] rounded-xl" />
                            ))}
                        </div>
                    ) : feed.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-border bg-muted/20 p-12 text-center">
                            <FileText className="mx-auto h-10 w-10 text-muted-foreground/40" />
                            <p className="mt-3 text-sm text-muted-foreground">
                                {search.trim()
                                    ? locale === 'zh'
                                        ? `没有匹配「${search.trim()}」的文档`
                                        : `No documents match "${search.trim()}"`
                                    : activeTags.size > 0
                                      ? locale === 'zh'
                                          ? `没有含已选标签的文档`
                                          : `No documents with selected tags`
                                      : sourceFilter === 'codeset'
                                        ? locale === 'zh'
                                            ? '没有来自 codeset 的 markdown 文件'
                                            : 'No markdown files from codesets'
                                        : locale === 'zh'
                                          ? '还没有文档，点击右上角新建'
                                          : 'No documents yet — click New above'}
                            </p>
                        </div>
                    ) : (
                        <div
                            className={
                                viewMode === 'grid'
                                    ? 'grid gap-5 sm:grid-cols-2 xl:grid-cols-3'
                                    : 'flex flex-col divide-y divide-border/40 rounded-xl border border-border/60 bg-card'
                            }
                        >
                            {feed.map((entry) => {
                                if (entry.kind === 'codeset') {
                                    const file = entry.file
                                    if (viewMode === 'list') {
                                        return (
                                            <CodesetFileRow
                                                key={entry.key}
                                                file={file}
                                                locale={locale}
                                                onOpen={() => router.push(`/codesets/${file.project_id}/space`)}
                                                onPromote={() => promoteMutation.mutate(file.id)}
                                                promoting={promoteMutation.isPending}
                                            />
                                        )
                                    }
                                    return (
                                        <CodesetFileCard
                                            key={entry.key}
                                            file={file}
                                            locale={locale}
                                            onOpen={() => router.push(`/codesets/${file.project_id}/space`)}
                                            onPromote={() => promoteMutation.mutate(file.id)}
                                            promoting={promoteMutation.isPending}
                                        />
                                    )
                                }
                                const doc = entry.doc
                                const onTagClick = (t: string) => {
                                    setActiveTags((prev) => {
                                        if (prev.has(t)) return prev
                                        const next = new Set(prev)
                                        next.add(t)
                                        return next
                                    })
                                    if (typeof window !== 'undefined') {
                                        window.scrollTo({ top: 0, behavior: 'smooth' })
                                    }
                                }
                                const onPin = () =>
                                    pinMutation.mutate({ id: doc.id, isPinned: !doc.is_pinned })
                                const onArchive = () => {
                                    if (confirm(locale === 'zh' ? `归档「${doc.title}」？` : `Archive "${doc.title}"?`)) {
                                        archiveMutation.mutate(doc.id)
                                    }
                                }
                                const onDelete = () => {
                                    if (confirm(locale === 'zh' ? `删除「${doc.title}」？` : `Delete "${doc.title}"?`)) {
                                        deleteMutation.mutate(doc.id)
                                    }
                                }
                                const isPublished = !!doc.published_revision_id
                                const onTogglePublish = () =>
                                    publishMutation.mutate({ id: doc.id, publish: !isPublished })
                                if (viewMode === 'list') {
                                    return (
                                        <DocListItem
                                            key={entry.key}
                                            doc={doc}
                                            tagsMeta={tags}
                                            locale={locale}
                                            onOpen={() => router.push(`/doc-collections/${doc.id}`)}
                                            onTagClick={onTagClick}
                                            onPin={onPin}
                                            onArchive={onArchive}
                                            onDelete={onDelete}
                                            isPublished={isPublished}
                                            onTogglePublish={onTogglePublish}
                                        />
                                    )
                                }
                                return (
                                    <DocCard
                                        key={entry.key}
                                        doc={doc}
                                        tagsMeta={tags}
                                        locale={locale}
                                        onOpen={() => router.push(`/doc-collections/${doc.id}`)}
                                        onTagClick={onTagClick}
                                        onPin={onPin}
                                        onArchive={onArchive}
                                        onDelete={onDelete}
                                        isPublished={isPublished}
                                        onTogglePublish={onTogglePublish}
                                    />
                                )
                            })}
                        </div>
                    )}
                        </div>
                    </div>
                </TabsContent>
                <TabsContent value="templates" className={paradigmWorkbenchActive ? 'mt-0' : 'mt-0 py-6'}>
                    <ParadigmWorkspace onWorkbenchActiveChange={setParadigmWorkbenchActive} />
                </TabsContent>
            </Tabs>
        </TooltipProvider>
    )
}

/* ─── 子组件 ──────────────────────────────────────────────────────────────── */

/* facet 边栏组件（对齐 codesets 设计语言）*/
function FacetGroup({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
    return (
        <div>
            <div className="mb-1.5 flex items-center justify-between px-2">
                <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground/80">{title}</h4>
                {action}
            </div>
            <div className="space-y-0.5">{children}</div>
        </div>
    )
}

function FacetItem({
    checked,
    onToggle,
    count,
    label,
    dot,
    icon,
}: {
    checked: boolean
    onToggle: () => void
    count: number
    label: string
    dot?: string
    icon?: React.ReactNode
}) {
    return (
        <button
            type="button"
            onClick={onToggle}
            className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
                checked ? 'bg-muted/70 text-foreground' : 'text-muted-foreground hover:bg-muted/40 hover:text-foreground'
            }`}
        >
            <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                    checked ? 'border-foreground bg-foreground text-background' : 'border-border'
                }`}
            >
                {checked && <Check className="h-3 w-3" />}
            </span>
            {dot && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: dot }} />}
            {icon && <span className="shrink-0 text-muted-foreground">{icon}</span>}
            <span className="flex-1 truncate">{label}</span>
            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground/70">{count}</span>
        </button>
    )
}

function FilterChip({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
    return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/40 py-0.5 pl-2.5 pr-1 text-[12px] text-foreground">
            <span className="inline-flex items-center gap-1.5">{children}</span>
            <button
                type="button"
                onClick={onRemove}
                aria-label="remove filter"
                className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    )
}

/**
 * CodesetFileCard —— 来自 codeset Space 的只读 markdown 文件，统一为内置文档同款图标块卡片。
 * 与 DocCard 共用 article 外壳；左上中性图标块放 FolderGit2 区分来源；
 * 来源徽标行标注 codeset + 项目名；右上 promote 按钮（hover 出现）。
 * task 202606050150（合并来源 + 来源筛选）。原 SpaceFilesSection（紧凑小卡）被取代。
 */
function CodesetFileCard({
    file,
    locale,
    onOpen,
    onPromote,
    promoting,
}: {
    file: SpaceFileItem
    locale: Locale
    onOpen: () => void
    onPromote: () => void
    promoting: boolean
}) {
    return (
        <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-1 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <button
                type="button"
                onClick={onOpen}
                title={locale === 'zh' ? '在 codeset 中打开' : 'Open in codeset'}
                className="flex flex-1 flex-col p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
                <div className="flex items-start gap-3 pr-7">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/50 bg-muted/40 text-muted-foreground">
                        <FolderGit2 className="h-5 w-5" />
                    </div>
                    <h3 className="line-clamp-2 pt-0.5 text-[15px] font-semibold leading-snug text-foreground">
                        {file.name}
                    </h3>
                </div>
                {/* 描述槽：与 DocCard 同结构、预留 2 行高度，标注来源与项目名 */}
                <p className="mt-2.5 line-clamp-2 min-h-[2.25rem] text-[12px] leading-relaxed text-muted-foreground">
                    <span className="font-medium text-foreground/70">{locale === 'zh' ? '来自 codeset' : 'From codeset'}</span>
                    <span className="text-muted-foreground/50"> · </span>
                    {file.project_name}
                </p>
                {/* chips 行（与 DocCard 同位）：来源 + 文件类型 */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        <FolderGit2 className="h-3 w-3" />
                        codeset
                    </span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">{file.file_kind}</span>
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/30 pt-2.5 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatDate(file.updated_at, locale)}
                    </span>
                </div>
            </button>
            {/* 提升为文档（markdown only，hover 出现） */}
            {file.file_kind === 'markdown' && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <button
                            type="button"
                            aria-label={locale === 'zh' ? '提升为文档' : 'Promote to Document'}
                            disabled={promoting}
                            onClick={(e) => {
                                e.stopPropagation()
                                onPromote()
                            }}
                            className="absolute right-2 top-2 z-20 rounded-md bg-card/90 p-1.5 text-muted-foreground/70 opacity-0 shadow-sm backdrop-blur transition-opacity hover:text-foreground group-hover:opacity-100 focus:opacity-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <UploadCloud className="h-3.5 w-3.5" />
                        </button>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                        {locale === 'zh' ? '提升为文档' : 'Promote to Document'}
                    </TooltipContent>
                </Tooltip>
            )}
        </article>
    )
}

/**
 * CodesetFileRow —— codeset 文件的列表视图行，仿 DocListItem 结构。
 */
function CodesetFileRow({
    file,
    locale,
    onOpen,
    onPromote,
    promoting,
}: {
    file: SpaceFileItem
    locale: Locale
    onOpen: () => void
    onPromote: () => void
    promoting: boolean
}) {
    return (
        <div className="group relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/30">
            <button
                onClick={onOpen}
                title={locale === 'zh' ? '在 codeset 中打开' : 'Open in codeset'}
                className="flex flex-1 items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted/60 text-muted-foreground">
                    <FolderGit2 className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-medium text-foreground">{file.name}</h3>
                    <p className="truncate text-[11px] text-muted-foreground">
                        codeset · {file.project_name}
                    </p>
                </div>
                <div className="hidden md:flex shrink-0 items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatDate(file.updated_at, locale)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <FileText className="h-3 w-3" />
                        {file.file_kind}
                    </span>
                </div>
            </button>
            {file.file_kind === 'markdown' && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <button
                            type="button"
                            aria-label={locale === 'zh' ? '提升为文档' : 'Promote to Document'}
                            disabled={promoting}
                            onClick={(e) => {
                                e.stopPropagation()
                                onPromote()
                            }}
                            className="shrink-0 rounded-md p-1.5 text-muted-foreground/60 opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100 focus:opacity-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <UploadCloud className="h-3.5 w-3.5" />
                        </button>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                        {locale === 'zh' ? '提升为文档' : 'Promote to Document'}
                    </TooltipContent>
                </Tooltip>
            )}
        </div>
    )
}

function TagPill({
    name,
    count,
    color,
    namespace,
    active,
    onClick,
}: {
    name: string
    count?: number
    color?: string
    namespace?: 'user' | 'auto'
    active: boolean
    onClick: () => void
}) {
    // PR2b: tag_metadata.color 优先；空则 fallback hash
    const c = color
        ? { bg: color, fg: 'inherit', border: 'transparent' }
        : tagColor(name)
    return (
        <button
            onClick={onClick}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-all hover:brightness-95 dark:hover:brightness-110"
            style={{
                backgroundColor: active ? (color || tagColor(name).fg) : c.bg,
                color: active ? '#fff' : c.fg,
                border: `1px solid ${active ? (color || tagColor(name).fg) : c.border}`,
            }}
            title={namespace === 'auto' ? `${name} (AI)` : name}
        >
            #{name}
            {namespace === 'auto' && <span className="text-[9px] opacity-70">AI</span>}
            {typeof count === 'number' && <span className="opacity-70">{count}</span>}
        </button>
    )
}

function countModules(doc: DocumentItem): number {
    const att = doc.attachments || {}
    return ['structure', 'format', 'reasoning'].filter(
        (k) => typeof att[k] === 'string' && (att[k] as string).trim().length > 0,
    ).length
}

function DocCard({
    doc,
    tagsMeta,
    locale,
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
    onOpen: () => void
    onTagClick: (tag: string) => void
    onPin: () => void
    onArchive: () => void
    onDelete: () => void
    isPublished: boolean
    onTogglePublish: () => void
}) {
    // PR2b: 把全局 tagsMeta 转 Map 给每个 doc tag 找 metadata.color/namespace
    const metaByName = useMemo(() => {
        const m = new Map<string, DocumentTagCount>()
        for (const t of tagsMeta) m.set(t.name, t)
        return m
    }, [tagsMeta])
    const summary = useMemo(() => extractFirstParagraph(doc.markdown || '', 80), [doc.markdown])
    const emoji = doc.icon || firstEmoji(doc.title) || doc.title.charAt(0) || '📄'
    const modules = countModules(doc)
    const allTags = doc.tags || []
    const VISIBLE = 3
    const visibleTags = allTags.slice(0, VISIBLE)
    const overflow = allTags.length - visibleTags.length

    return (
        <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-1 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <Tooltip>
                <TooltipTrigger asChild>
                    <div
                        role="link"
                        tabIndex={0}
                        onClick={onOpen}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                onOpen()
                            }
                        }}
                        className="flex flex-1 cursor-pointer flex-col outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                        {/* 紧凑统一卡：图标块+标题 · 描述(预留2行) · 标签/范式 chips · 元信息 footer */}
                        <div className="flex flex-1 flex-col p-4">
                            <div className="flex items-start gap-3 pr-7">
                                <div className="relative flex h-10 w-10 shrink-0 select-none items-center justify-center rounded-lg border border-border/50 bg-muted/40 text-[20px] leading-none">
                                    {emoji}
                                    {doc.is_pinned && (
                                        <span
                                            className="absolute -left-1 -top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-white shadow-sm"
                                            title={locale === 'zh' ? '已置顶' : 'Pinned'}
                                        >
                                            <Pin className="h-2.5 w-2.5 fill-current" />
                                        </span>
                                    )}
                                </div>
                                <h3 className="line-clamp-2 pt-0.5 text-[15px] font-semibold leading-snug text-foreground">
                                    {doc.title}
                                </h3>
                            </div>
                            {/* 描述槽：预留 2 行高度，保证与 codeset 卡等高 */}
                            <p className="mt-2.5 line-clamp-2 min-h-[2.25rem] text-[12px] leading-relaxed text-muted-foreground">
                                {doc.framework && (
                                    <span className="font-medium text-foreground/70">{doc.framework}</span>
                                )}
                                {doc.framework && summary && <span className="text-muted-foreground/50"> · </span>}
                                {summary || (doc.framework ? '' : locale === 'zh' ? '暂无摘要' : 'No summary')}
                            </p>
                            {/* 标签（≤3）+ 范式 compact，单行紧凑 */}
                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                                    {visibleTags.map((t) => (
                                        <CardTagPill
                                            key={t}
                                            name={t}
                                            color={metaByName.get(t)?.color}
                                            namespace={metaByName.get(t)?.namespace}
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                onTagClick(t)
                                            }}
                                        />
                                    ))}
                                    {overflow > 0 && (
                                        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                            +{overflow}
                                        </span>
                                    )}
                                    <span onClick={(e) => e.stopPropagation()}>
                                        <DocumentParadigmControl documentId={doc.id} locale={locale} compact />
                                    </span>
                            </div>
                            {/* Metadata footer */}
                            <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/30 pt-2.5 text-[11px] text-muted-foreground">
                                <span className="inline-flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    {formatDate(doc.updated_at, locale)}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                    <FileText className="h-3 w-3" />
                                    {doc.word_count} {locale === 'zh' ? '字' : 'words'}
                                </span>
                                {modules > 0 && (
                                    <span className="inline-flex items-center gap-1">
                                        <Layers className="h-3 w-3" />
                                        {modules} {locale === 'zh' ? '模块' : 'modules'}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </TooltipTrigger>
                {/* hover ≥500ms 弹出 markdown 前 600 字预览，缓解删 markdown preview 的失落感 */}
                {doc.markdown && doc.markdown.trim() && (
                    <TooltipContent
                        side="bottom"
                        align="start"
                        className="max-h-[60vh] max-w-md overflow-hidden p-0"
                    >
                        <div className="max-h-[60vh] overflow-y-auto p-3">
                            <MarkdownView
                                markdown={doc.markdown.slice(0, 600)}
                                theme="things"
                                compact
                                preview
                                className="text-[12px]"
                            />
                        </div>
                    </TooltipContent>
                )}
            </Tooltip>
            {/* 置顶指示已移至图标块左上角角标（见 Body 内 doc.is_pinned 渲染） */}
            {/* PR2b: 右上常驻 DropdownMenu —— 编辑/置顶/归档/删除 */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-2 top-2 z-20 rounded-md bg-card/90 p-1.5 text-muted-foreground/70 shadow-sm backdrop-blur transition-colors hover:text-foreground"
                        aria-label="more"
                    >
                        <MoreVertical className="h-3.5 w-3.5" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                    align="end"
                    className="w-44"
                    onClick={(e) => e.stopPropagation()}
                >
                    <DropdownMenuItem onClick={onOpen}>
                        {locale === 'zh' ? '打开' : 'Open'}
                    </DropdownMenuItem>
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
                    <DropdownMenuItem
                        onClick={onDelete}
                        className="text-destructive focus:text-destructive"
                    >
                        <Trash2 className="mr-2 h-3.5 w-3.5" />
                        {locale === 'zh' ? '删除' : 'Delete'}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </article>
    )
}

function CardTagPill({
    name,
    color,
    namespace,
    onClick,
}: {
    name: string
    color?: string
    namespace?: 'user' | 'auto'
    onClick: (e: React.MouseEvent) => void
}) {
    // PR2b: metadata.color 优先；空则 fallback hash
    const c = color
        ? { bg: color, fg: 'inherit', border: 'transparent' }
        : tagColor(name)
    return (
        <button
            onClick={onClick}
            className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium transition-all hover:brightness-95 dark:hover:brightness-110"
            style={{
                backgroundColor: c.bg,
                color: c.fg,
                border: `1px solid ${c.border}`,
            }}
            title={namespace === 'auto' ? `Click to filter by ${name} (AI)` : `Click to filter by ${name}`}
        >
            #{name}
            {namespace === 'auto' && <span className="text-[8px] opacity-70">AI</span>}
        </button>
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
                {binding?.is_outdated ? <span className="text-amber-600">需升级</span> : null}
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

/* ─── PR2d: List 视图紧凑组件 ────────────────────────────────────────── */
function DocListItem({
    doc,
    tagsMeta,
    locale,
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
    onOpen: () => void
    onTagClick: (tag: string) => void
    onPin: () => void
    onArchive: () => void
    onDelete: () => void
    isPublished: boolean
    onTogglePublish: () => void
}) {
    const metaByName = useMemo(() => {
        const m = new Map<string, DocumentTagCount>()
        for (const t of tagsMeta) m.set(t.name, t)
        return m
    }, [tagsMeta])
    const emoji = doc.icon || firstEmoji(doc.title) || doc.title.charAt(0) || '📄'
    const allTags = doc.tags || []
    const VISIBLE_LIST = 6
    const visibleTags = allTags.slice(0, VISIBLE_LIST)
    const overflow = allTags.length - visibleTags.length

    return (
        <div className="group relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/30">
            {doc.is_pinned && (
                <span className="absolute left-1 top-1/2 -translate-y-1/2" title={locale === 'zh' ? '已置顶' : 'Pinned'}>
                    <Pin className="h-3 w-3 fill-current text-amber-500" />
                </span>
            )}
            <button
                onClick={onOpen}
                className="flex flex-1 items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted/60 text-[18px]">{emoji}</span>
                <div className="flex-1 min-w-0">
                    <h3 className="truncate text-sm font-medium text-foreground">{doc.title}</h3>
                    {doc.framework && (
                        <p className="truncate text-[11px] text-muted-foreground">{doc.framework}</p>
                    )}
                </div>
                <div className="hidden lg:flex flex-wrap items-center justify-end gap-1 max-w-[40%]">
                    {visibleTags.map((t) => (
                        <CardTagPill
                            key={t}
                            name={t}
                            color={metaByName.get(t)?.color}
                            namespace={metaByName.get(t)?.namespace}
                            onClick={(e) => {
                                e.stopPropagation()
                                onTagClick(t)
                            }}
                        />
                    ))}
                    {overflow > 0 && (
                        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">+{overflow}</span>
                    )}
                </div>
                <div className="hidden md:flex shrink-0 items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatDate(doc.updated_at, locale)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <FileText className="h-3 w-3" />
                        {doc.word_count}
                    </span>
                </div>
            </button>
            <DocumentParadigmControl documentId={doc.id} locale={locale} compact />
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        onClick={(e) => e.stopPropagation()}
                        className="shrink-0 rounded-md p-1.5 text-muted-foreground/60 opacity-0 hover:text-foreground group-hover:opacity-100 focus:opacity-100"
                        aria-label="more"
                    >
                        <MoreVertical className="h-3.5 w-3.5" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44" onClick={(e) => e.stopPropagation()}>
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
        </div>
    )
}
