'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    Calendar,
    ChevronDown,
    ChevronUp,
    FileText,
    Layers,
    Plus,
    Search,
    Tag,
    Trash2,
    X,
} from 'lucide-react'
import { toast } from 'sonner'
import { api, type DocumentItem } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip'
import { formatDate } from '@/lib/utils'
import { useI18n, type Locale } from '@/lib/i18n'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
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

const TAG_BAR_INITIAL_LIMIT = 12

export default function DocCollectionsPage() {
    const { locale } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()
    const [newTitle, setNewTitle] = useState('')
    const [creating, setCreating] = useState(false)
    // Task 202605240439：activeTag (string|null) → activeTags (Set<string>)，多选 OR
    const [activeTags, setActiveTags] = useState<Set<string>>(new Set())
    const [search, setSearch] = useState('')
    const [tagBarExpanded, setTagBarExpanded] = useState(false)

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
        return list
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

    // 显式控制：默认仅展示前 12 个；用户展开后全部显示
    const visibleTags = tagBarExpanded ? tags : tags.slice(0, TAG_BAR_INITIAL_LIMIT)
    const hiddenTagCount = Math.max(0, tags.length - TAG_BAR_INITIAL_LIMIT)

    return (
        <TooltipProvider delayDuration={500}>
            <div className="flex flex-col">
                {/* Sticky header：标题 / 描述 / 新建按钮 + 搜索 + tag bar 三段都吸顶 */}
                <div className="sticky top-0 z-20 -mx-6 border-b border-border/40 bg-background/85 px-6 backdrop-blur-md">
                    <div className="space-y-4 py-5">
                        {/* Row 1：标题 + 描述 + 新建按钮（整合一行） */}
                        <div className="flex flex-wrap items-end justify-between gap-3">
                            <div>
                                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                                    {locale === 'zh' ? '文章' : 'Articles'}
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

                        {/* Row 2：搜索 */}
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

                        {/* Row 3：tag bar — 多选 OR + 折叠 */}
                        {tags.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                    <Tag className="h-3 w-3" />
                                    {locale === 'zh' ? '标签' : 'Tags'}
                                </span>
                                <button
                                    onClick={clearTags}
                                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                                        activeTags.size === 0
                                            ? 'bg-foreground text-background'
                                            : 'bg-muted text-muted-foreground hover:text-foreground'
                                    }`}
                                >
                                    {locale === 'zh' ? '全部' : 'All'}{' '}
                                    <span className="opacity-60">{allDocuments.length}</span>
                                </button>
                                {visibleTags.map((t) => (
                                    <TagPill
                                        key={t.name}
                                        name={t.name}
                                        count={t.count}
                                        active={activeTags.has(t.name)}
                                        onClick={() => toggleTag(t.name)}
                                    />
                                ))}
                                {hiddenTagCount > 0 && (
                                    <button
                                        onClick={() => setTagBarExpanded((v) => !v)}
                                        className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                                    >
                                        {tagBarExpanded ? (
                                            <>
                                                <ChevronUp className="mr-0.5 inline h-3 w-3 align-[-1px]" />
                                                {locale === 'zh' ? '收起' : 'Collapse'}
                                            </>
                                        ) : (
                                            <>
                                                <ChevronDown className="mr-0.5 inline h-3 w-3 align-[-1px]" />+
                                                {hiddenTagCount}
                                            </>
                                        )}
                                    </button>
                                )}
                                {activeTags.size > 0 && (
                                    <button
                                        onClick={clearTags}
                                        className="ml-1 inline-flex items-center gap-1 rounded-full border border-border/60 px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                                    >
                                        <X className="h-3 w-3" />
                                        {locale === 'zh'
                                            ? `已选 ${activeTags.size} 个 · 清空`
                                            : `${activeTags.size} selected · clear`}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Body — card grid */}
                <div className="space-y-6 py-6">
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
                        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                            {documents.map((doc) => (
                                <DocCard
                                    key={doc.id}
                                    doc={doc}
                                    locale={locale}
                                    onOpen={() => router.push(`/doc-collections/${doc.id}`)}
                                    onTagClick={(t) => {
                                        // 卡片 pill 点击 = 追加到 filter；不替换已有选中
                                        setActiveTags((prev) => {
                                            if (prev.has(t)) return prev
                                            const next = new Set(prev)
                                            next.add(t)
                                            return next
                                        })
                                        // 平滑滚到顶部让用户看到 filter 状态变化
                                        if (typeof window !== 'undefined') {
                                            window.scrollTo({ top: 0, behavior: 'smooth' })
                                        }
                                    }}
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
            </div>
        </TooltipProvider>
    )
}

/* ─── 子组件 ──────────────────────────────────────────────────────────────── */

function TagPill({
    name,
    count,
    active,
    onClick,
}: {
    name: string
    count?: number
    active: boolean
    onClick: () => void
}) {
    const c = tagColor(name)
    return (
        <button
            onClick={onClick}
            className="rounded-full px-2.5 py-1 text-xs font-medium transition-all hover:brightness-95 dark:hover:brightness-110"
            style={{
                backgroundColor: active ? c.fg : c.bg,
                color: active ? c.bg : c.fg,
                border: `1px solid ${active ? c.fg : c.border}`,
            }}
            title={name}
        >
            #{name}
            {typeof count === 'number' && <span className="ml-1 opacity-70">{count}</span>}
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
    locale,
    onOpen,
    onTagClick,
    onDelete,
}: {
    doc: DocumentItem
    locale: Locale
    onOpen: () => void
    onTagClick: (tag: string) => void
    onDelete: () => void
}) {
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
            <button
                onClick={(e) => {
                    e.stopPropagation()
                    onDelete()
                }}
                className="absolute right-2 top-2 z-20 rounded-md bg-card/90 p-1.5 text-muted-foreground/50 opacity-0 shadow-sm backdrop-blur transition-opacity hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                aria-label="delete"
            >
                <Trash2 className="h-3.5 w-3.5" />
            </button>
        </article>
    )
}

function CardTagPill({
    name,
    onClick,
}: {
    name: string
    onClick: (e: React.MouseEvent) => void
}) {
    const c = tagColor(name)
    return (
        <button
            onClick={onClick}
            className="rounded-full px-1.5 py-0.5 text-[10px] font-medium transition-all hover:brightness-95 dark:hover:brightness-110"
            style={{
                backgroundColor: c.bg,
                color: c.fg,
                border: `1px solid ${c.border}`,
            }}
            title={`Click to filter by ${name}`}
        >
            #{name}
        </button>
    )
}
