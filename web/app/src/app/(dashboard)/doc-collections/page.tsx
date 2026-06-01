'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
    Calendar,
    ChevronDown,
    ChevronUp,
    FileText,
    Layers,
    LayoutGrid,
    List,
    Search,
    Sparkles,
    Tag,
    X,
} from 'lucide-react'
import { api, type DocumentItem } from '@/lib/api'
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
 * doc-collections —— 公共文章库（纯只读）。
 *
 * Studio task 202606010014-studio-user-creation-home：本页由「个人文档管理页」
 * 收敛为「面向全用户的公共文章库」，只展示**已发布**文档（GET /public/documents）。
 * 新建/置顶/归档/删除/标签管理等管理动作统一回 Studio + 编辑器，本页不再承载。
 * 卡片点开 → /doc-collections/[id] viewer（非 owner 自动只读，serve 已发布快照）。
 *
 * 标签筛选改为前端对已拉取的已发布文档聚合（OR 多选），不依赖某个 collection。
 */

const TAG_BAR_INITIAL_LIMIT = 12

export default function PublicArticlesPage() {
    const { locale } = useI18n()
    const router = useRouter()
    const [activeTags, setActiveTags] = useState<Set<string>>(new Set())
    const [search, setSearch] = useState('')
    const [tagBarExpanded, setTagBarExpanded] = useState(false)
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

    // 公共库：拉已发布文档。一次拉一页（上限 100），分页/无限滚动列入后续待办。
    const documentsQuery = useQuery({
        queryKey: ['public-documents'],
        queryFn: () => api.documents.listPublic({ page_size: 100 }),
    })

    const allDocuments: DocumentItem[] = documentsQuery.data?.documents || []
    const isLoading = documentsQuery.isLoading

    // 标签从已发布文档前端聚合（按出现次数排序）。
    const tags = useMemo(() => {
        const counts = new Map<string, number>()
        for (const d of allDocuments) {
            for (const t of d.tags || []) counts.set(t, (counts.get(t) ?? 0) + 1)
        }
        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([name, count]) => ({ name, count }))
    }, [allDocuments])

    const documents = useMemo(() => {
        const q = search.trim().toLowerCase()
        let list = allDocuments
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

    const visibleTags = tagBarExpanded ? tags : tags.slice(0, TAG_BAR_INITIAL_LIMIT)
    const hiddenTagCount = Math.max(0, tags.length - TAG_BAR_INITIAL_LIMIT)

    return (
        <TooltipProvider delayDuration={500}>
            <div className="flex flex-col">
                {/* Sticky header */}
                <div className="sticky top-0 z-20 -mx-6 border-b border-border/40 bg-background/85 px-6 backdrop-blur-md">
                    <div className="space-y-4 py-5">
                        {/* Row 1：标题 + 描述 + 去 Studio 创作 */}
                        <div className="flex flex-wrap items-end justify-between gap-3">
                            <div>
                                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                                    {locale === 'zh' ? '公共文章库' : 'Public Articles'}
                                </h1>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    {locale === 'zh'
                                        ? '浏览全部已发布文章（只读）。创作与管理你自己的文章请到 Studio。'
                                        : 'Browse all published articles (read-only). Create and manage your own in Studio.'}
                                </p>
                            </div>
                            <a
                                href="/studio"
                                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-primary/40 bg-primary/5 px-3 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
                            >
                                <Sparkles className="h-3.5 w-3.5" />
                                {locale === 'zh' ? '去 Studio 创作' : 'Create in Studio'}
                            </a>
                        </div>

                        {/* Row 2：搜索 + 视图切换 */}
                        <div className="flex items-center gap-3">
                            <div className="relative max-w-md flex-1">
                                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder={locale === 'zh' ? '搜索文章标题或正文…' : 'Search articles…'}
                                    className="h-9 w-full rounded-full border border-input bg-muted/40 pl-9 pr-4 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:bg-background focus:ring-2 focus:ring-ring/30"
                                />
                            </div>
                            <div className="ml-auto inline-flex items-center rounded-md border border-border/60 p-0.5 text-muted-foreground">
                                <button
                                    onClick={() => changeView('grid')}
                                    aria-label="Grid view"
                                    className={`rounded-sm p-1.5 transition-colors ${
                                        viewMode === 'grid' ? 'bg-foreground text-background' : 'hover:text-foreground'
                                    }`}
                                    title={locale === 'zh' ? '网格视图' : 'Grid view'}
                                >
                                    <LayoutGrid className="h-3.5 w-3.5" />
                                </button>
                                <button
                                    onClick={() => changeView('list')}
                                    aria-label="List view"
                                    className={`rounded-sm p-1.5 transition-colors ${
                                        viewMode === 'list' ? 'bg-foreground text-background' : 'hover:text-foreground'
                                    }`}
                                    title={locale === 'zh' ? '列表视图' : 'List view'}
                                >
                                    <List className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>

                        {/* Row 3：tag bar — 多选 OR + 折叠（只读，无管理） */}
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
                                        ? `没有匹配「${search.trim()}」的已发布文章`
                                        : `No published articles match "${search.trim()}"`
                                    : activeTags.size > 0
                                      ? locale === 'zh'
                                          ? `没有含已选标签的已发布文章`
                                          : `No published articles with selected tags`
                                      : locale === 'zh'
                                        ? '还没有已发布的文章。去 Studio 创作并发布你的第一篇。'
                                        : 'No published articles yet — create and publish one in Studio.'}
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
                                const onOpen = () => router.push(`/doc-collections/${doc.id}`)
                                if (viewMode === 'list') {
                                    return (
                                        <DocListItem
                                            key={doc.id}
                                            doc={doc}
                                            locale={locale}
                                            onOpen={onOpen}
                                            onTagClick={onTagClick}
                                        />
                                    )
                                }
                                return (
                                    <DocCard
                                        key={doc.id}
                                        doc={doc}
                                        locale={locale}
                                        onOpen={onOpen}
                                        onTagClick={onTagClick}
                                    />
                                )
                            })}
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
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-all hover:brightness-95 dark:hover:brightness-110"
            style={{
                backgroundColor: active ? c.fg : c.bg,
                color: active ? '#fff' : c.fg,
                border: `1px solid ${active ? c.fg : c.border}`,
            }}
            title={name}
        >
            #{name}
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
    locale,
    onOpen,
    onTagClick,
}: {
    doc: DocumentItem
    locale: Locale
    onOpen: () => void
    onTagClick: (tag: string) => void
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
            className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium transition-all hover:brightness-95 dark:hover:brightness-110"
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

function DocListItem({
    doc,
    locale,
    onOpen,
    onTagClick,
}: {
    doc: DocumentItem
    locale: Locale
    onOpen: () => void
    onTagClick: (tag: string) => void
}) {
    const emoji = doc.icon || firstEmoji(doc.title) || doc.title.charAt(0) || '📄'
    const allTags = doc.tags || []
    const VISIBLE_LIST = 6
    const visibleTags = allTags.slice(0, VISIBLE_LIST)
    const overflow = allTags.length - visibleTags.length

    return (
        <div className="group relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/30">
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
        </div>
    )
}
