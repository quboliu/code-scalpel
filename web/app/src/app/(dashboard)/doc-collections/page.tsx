'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    Archive,
    Calendar,
    ChevronDown,
    FileText,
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
    Tag,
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
    coverGradient,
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
    // 头部压薄：标签筛选收进「标签 ▾」下拉（吸顶工具条只剩一行）
    const [tagMenuOpen, setTagMenuOpen] = useState(false)
    const tagMenuRef = useRef<HTMLDivElement | null>(null)
    // 进入范式工作台时隐藏页面级头部（沉浸全屏）
    const [paradigmWorkbenchActive, setParadigmWorkbenchActive] = useState(false)
    const [activeView, setActiveView] = useState<'articles' | 'templates'>('articles')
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
    // 「标签 ▾」下拉点外关闭
    useEffect(() => {
        if (!tagMenuOpen) return
        const onMouseDown = (e: MouseEvent) => {
            if (tagMenuRef.current && !tagMenuRef.current.contains(e.target as Node)) setTagMenuOpen(false)
        }
        document.addEventListener('mousedown', onMouseDown)
        return () => document.removeEventListener('mousedown', onMouseDown)
    }, [tagMenuOpen])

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

    const documents = useMemo(() => {
        const q = search.trim().toLowerCase()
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
        // PR2b：前端 OR filter 后稳定排序，pinned 在前；同组按后端 updated_at 顺序
        return [...list].sort((a, b) => {
            const ap = a.is_pinned ? 1 : 0
            const bp = b.is_pinned ? 1 : 0
            return bp - ap
        })
    }, [allDocuments, search, activeTags])

    const toggleTag = (name: string) => {
        setActiveTags((prev) => {
            const next = new Set(prev)
            if (next.has(name)) next.delete(name)
            else next.add(name)
            return next
        })
    }

    const clearTags = () => setActiveTags(new Set())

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
                        <>
                            <div className="relative min-w-[160px] max-w-md flex-1">
                                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder={locale === 'zh' ? '搜索文档标题或正文…' : 'Search documents…'}
                                    className="h-9 w-full rounded-full border border-input bg-muted/40 pl-9 pr-4 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:bg-background focus:ring-2 focus:ring-ring/30"
                                />
                            </div>

                            {/* 标签筛选收进下拉，避免吸顶条被标签撑高（多选 OR） */}
                            {tags.length > 0 ? (
                                <div className="relative shrink-0" ref={tagMenuRef}>
                                    <button
                                        type="button"
                                        onClick={() => setTagMenuOpen((v) => !v)}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border/60 px-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                                    >
                                        <Tag className="h-3.5 w-3.5" />
                                        {locale === 'zh' ? '标签' : 'Tags'}
                                        {activeTags.size > 0 ? (
                                            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[10px] font-semibold text-background">
                                                {activeTags.size}
                                            </span>
                                        ) : null}
                                        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                                    </button>
                                    {tagMenuOpen ? (
                                        <div className="absolute left-0 top-full z-30 mt-1 w-72 overflow-hidden rounded-xl border border-border bg-background shadow-xl">
                                            <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
                                                <button
                                                    onClick={clearTags}
                                                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                                                        activeTags.size === 0 ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground'
                                                    }`}
                                                >
                                                    {locale === 'zh' ? '全部' : 'All'} <span className="opacity-60">{allDocuments.length}</span>
                                                </button>
                                                <div className="flex items-center gap-1.5">
                                                    {activeTags.size > 0 ? (
                                                        <button
                                                            onClick={clearTags}
                                                            className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                                                        >
                                                            <X className="h-3 w-3" />
                                                            {locale === 'zh' ? '清空' : 'Clear'}
                                                        </button>
                                                    ) : null}
                                                    <button
                                                        onClick={() => { setTagManagerOpen(true); setTagMenuOpen(false) }}
                                                        className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                                                    >
                                                        <Settings2 className="h-3 w-3" />
                                                        {locale === 'zh' ? '管理' : 'Manage'}
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex max-h-72 flex-wrap gap-1.5 overflow-auto p-3">
                                                {tags.map((t) => (
                                                    <TagPill
                                                        key={t.name}
                                                        name={t.name}
                                                        count={t.count}
                                                        color={t.color}
                                                        namespace={t.namespace}
                                                        active={activeTags.has(t.name)}
                                                        onClick={() => toggleTag(t.name)}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                    ) : null}
                                </div>
                            ) : null}

                            <div className="inline-flex shrink-0 items-center rounded-md border border-border/60 p-0.5 text-muted-foreground">
                                <button
                                    onClick={() => changeView('grid')}
                                    aria-label="Grid view"
                                    className={`rounded-sm p-1.5 transition-colors ${viewMode === 'grid' ? 'bg-foreground text-background' : 'hover:text-foreground'}`}
                                    title={locale === 'zh' ? '网格视图' : 'Grid view'}
                                >
                                    <LayoutGrid className="h-3.5 w-3.5" />
                                </button>
                                <button
                                    onClick={() => changeView('list')}
                                    aria-label="List view"
                                    className={`rounded-sm p-1.5 transition-colors ${viewMode === 'list' ? 'bg-foreground text-background' : 'hover:text-foreground'}`}
                                    title={locale === 'zh' ? '列表视图' : 'List view'}
                                >
                                    <List className="h-3.5 w-3.5" />
                                </button>
                            </div>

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
                        </>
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

                {/* Body — card grid */}
                <TabsContent value="articles" className="mt-0 space-y-6 py-6">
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
                                    ? locale === 'zh'
                                        ? `没有匹配「${search.trim()}」的文档`
                                        : `No documents match "${search.trim()}"`
                                    : activeTags.size > 0
                                      ? locale === 'zh'
                                          ? `没有含已选标签的文档`
                                          : `No documents with selected tags`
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
                            {documents.map((doc) => {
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
                                            key={doc.id}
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
                                        key={doc.id}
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

                    {/* Phase C1（只读汇聚）：来自我的 codeset Space 的 markdown 文件。
                        只追加分组，不影响上方现有 Document 列表 / 双视图 / 发布按钮。
                        task 202606012100-phase-c-aggregation。 */}
                    <SpaceFilesSection
                        title={locale === 'zh' ? '来自我的 codeset' : 'From my codesets'}
                        files={spaceMarkdownFiles}
                        loading={spaceMarkdownQuery.isLoading}
                        locale={locale}
                    />
                </TabsContent>
                <TabsContent value="templates" className={paradigmWorkbenchActive ? 'mt-0' : 'mt-0 py-6'}>
                    <ParadigmWorkspace onWorkbenchActiveChange={setParadigmWorkbenchActive} />
                </TabsContent>
            </Tabs>
        </TooltipProvider>
    )
}

/* ─── 子组件 ──────────────────────────────────────────────────────────────── */

/**
 * Phase C1/C2：来自 codeset Space 的文件分组卡片列表。
 * 只追加展示，不影响现有 Document 列表逻辑。
 * C1 task 202606012100-phase-c-aggregation（只读汇聚）。
 * C2 task 202606012200-phase-c2-promote（按需提升为独立 Document）。
 */
function SpaceFilesSection({
    title,
    files,
    loading,
    locale,
}: {
    title: string
    files: SpaceFileItem[]
    loading: boolean
    locale: string
}) {
    const router = useRouter()
    const promoteMutation = useMutation({
        mutationFn: (itemId: string) => api.space.promoteFile(itemId),
        onSuccess: (doc) => {
            toast.success(locale === 'zh' ? '已成功提升为独立文档' : 'Promoted to document successfully')
            router.push(`/doc-collections/${doc.id}`)
        },
        onError: () => {
            toast.error(locale === 'zh' ? '提升失败，请重试' : 'Failed to promote file')
        },
    })

    if (loading) {
        return (
            <div className="mt-6">
                <h2 className="mb-3 text-sm font-semibold text-muted-foreground">{title}</h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {[...Array(3)].map((_, i) => (
                        <Skeleton key={i} className="h-[72px] rounded-lg" />
                    ))}
                </div>
            </div>
        )
    }
    if (files.length === 0) return null

    return (
        <div className="mt-6">
            <div className="mb-3 flex items-center gap-2">
                <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                    {files.length}
                </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {files.map((file) => (
                    <div
                        key={file.id}
                        className="group flex flex-col gap-1 rounded-lg border border-border/60 bg-card px-4 py-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-border hover:shadow-md"
                    >
                        {/* 文件名行 + 提升按钮（markdown only，只在 hover 时出现） */}
                        <div className="flex items-center gap-2 overflow-hidden">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                            <button
                                type="button"
                                className="flex-1 truncate text-[13px] font-medium text-foreground text-left"
                                onClick={() => router.push(`/codesets/${file.project_id}/space`)}
                                title={locale === 'zh' ? '在 codeset 中打开' : 'Open in codeset'}
                            >
                                {file.name}
                            </button>
                            {/* Phase C2：提升为文档 — 只对 markdown 卡片显示，不破坏其他 file_kind */}
                            {file.file_kind === 'markdown' && (
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <button
                                            type="button"
                                            aria-label={locale === 'zh' ? '提升为文档' : 'Promote to Document'}
                                            disabled={promoteMutation.isPending}
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                promoteMutation.mutate(file.id)
                                            }}
                                            className="ml-auto shrink-0 rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            <UploadCloud className="h-3.5 w-3.5 text-muted-foreground" />
                                        </button>
                                    </TooltipTrigger>
                                    <TooltipContent side="top">
                                        {locale === 'zh' ? '提升为文档' : 'Promote to Document'}
                                    </TooltipContent>
                                </Tooltip>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1 truncate rounded bg-muted/60 px-1.5 py-0.5">
                                {file.project_name}
                            </span>
                            <span className="shrink-0 opacity-50">·</span>
                            <span className="shrink-0">{file.file_kind}</span>
                        </div>
                    </div>
                ))}
            </div>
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
    const grad = useMemo(() => coverGradient(doc.id || doc.title), [doc.id, doc.title])
    const emoji = doc.icon || firstEmoji(doc.title) || doc.title.charAt(0) || '📄'
    const modules = countModules(doc)
    const allTags = doc.tags || []
    const VISIBLE = 5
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
                        {/* Hero 区：HSL 渐变色块 + Emoji 锚点 */}
                        <div
                            className="relative flex h-[88px] items-center justify-center border-b border-border/30"
                            style={{
                                background: `linear-gradient(${grad.angle}deg, ${grad.from} 0%, ${grad.to} 100%)`,
                            }}
                        >
                            <span className="select-none text-[40px] leading-none drop-shadow-sm">
                                {emoji}
                            </span>
                        </div>
                        {/* Body */}
                        <div className="flex flex-1 flex-col p-4">
                            <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">
                                {doc.title}
                            </h3>
                            {(doc.framework || summary) && (
                                <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">
                                    {doc.framework && (
                                        <span className="font-medium text-foreground/70">
                                            {doc.framework}
                                        </span>
                                    )}
                                    {doc.framework && summary && (
                                        <span className="text-muted-foreground/50"> · </span>
                                    )}
                                    {summary}
                                </p>
                            )}
                            {/* Tags */}
                            {allTags.length > 0 && (
                                <div className="mt-3 flex flex-1 flex-wrap items-start gap-1.5">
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
                                </div>
                            )}
                            <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                                <DocumentParadigmControl documentId={doc.id} locale={locale} />
                            </div>
                            {/* Metadata */}
                            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/30 pt-2 text-[11px] text-muted-foreground">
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
            {/* PR2b: 左上常驻 Pin 指示（仅置顶时显示），让用户一眼分辨置顶卡片 */}
            {doc.is_pinned && (
                <span
                    className="absolute left-2 top-2 z-20 inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-400/95 text-white shadow-sm"
                    title={locale === 'zh' ? '已置顶' : 'Pinned'}
                >
                    <Pin className="h-3 w-3 fill-current" />
                </span>
            )}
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
