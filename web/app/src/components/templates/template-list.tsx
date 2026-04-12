'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { LayoutTemplate, Loader2, Search, Sparkles } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { api, type Template } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { GraphRenderer, ENGINE_META, ALL_ENGINES, type GraphEngine } from '@/components/graph-renderer'

interface TemplateListProps {
    kind: 'document' | 'diagram'
    basePath: string
}

const PAGE_SIZE = 30
const SCROLL_KEY = 'template-list-scroll'

const STATUS_DOT: Record<string, string> = {
    active: 'bg-green-500',
    draft: 'bg-gray-400',
    archived: 'bg-orange-400',
}

const MARKDOWN_META = {
    label: 'Markdown',
    color: 'bg-slate-600',
    gradient: 'from-slate-500 via-slate-600 to-slate-700',
    icon: '📝',
    pillBg: 'bg-slate-50 border-slate-200',
    pillText: 'text-slate-700',
}

export function TemplateList({ kind, basePath }: TemplateListProps) {
    const { t, locale } = useI18n()
    const [search, setSearch] = useState('')
    const [engineFilter, setEngineFilter] = useState<string | null>(null)
    const sentinelRef = useRef<HTMLDivElement>(null)
    const containerRef = useRef<HTMLDivElement>(null)
    const scrollRestored = useRef(false)

    // ── Overview query: stable engine_counts independent of the current filter.
    // We fetch one record so the server still returns engine_counts on page 1 cheaply.
    const { data: overview } = useQuery({
        queryKey: ['templates-overview', kind],
        queryFn: () => api.templates.list({ kind, page: 1, page_size: 1 }),
        staleTime: 60_000,
    })

    // ── Infinite query (engine filter pushed down to the server) ──
    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        error,
    } = useInfiniteQuery({
        queryKey: ['templates-infinite', kind, engineFilter],
        queryFn: ({ pageParam = 1 }) =>
            api.templates.list({
                kind,
                engine: engineFilter ?? undefined,
                page: pageParam,
                page_size: PAGE_SIZE,
            }),
        getNextPageParam: (lastPage, allPages) => {
            const loaded = allPages.reduce((sum, p) => sum + p.templates.length, 0)
            return loaded < lastPage.total ? allPages.length + 1 : undefined
        },
        initialPageParam: 1,
    })

    const allTemplates = useMemo(
        () => data?.pages.flatMap((p) => p.templates) || [],
        [data]
    )

    // ── Search filter (client-side; engine filter is now server-side) ──
    const filteredTemplates = useMemo(() => {
        const lower = search.trim().toLowerCase()
        if (!lower) return allTemplates
        return allTemplates.filter((t) =>
            [t.name, t.slug, t.summary || '', t.tags.join(' ')].join(' ').toLowerCase().includes(lower)
        )
    }, [allTemplates, search])

    const overviewTotal = overview?.total ?? 0
    const totalCount = engineFilter ? data?.pages[0]?.total ?? 0 : overviewTotal

    // Engine list comes from the unfiltered overview so every engine button stays
    // visible after the user picks a single-engine filter.
    const overviewCounts = overview?.engine_counts
    const allEngineKeys = useMemo(() => {
        const engines = new Set<string>(ALL_ENGINES)
        if (overviewCounts) Object.keys(overviewCounts).forEach((e) => engines.add(e))
        return Array.from(engines)
    }, [overviewCounts])

    const engineCounts = useMemo(() => {
        const counts: Record<string, number> = { all: overviewTotal }
        for (const eng of allEngineKeys) {
            counts[eng] = overviewCounts?.[eng] ?? 0
        }
        return counts
    }, [overviewCounts, overviewTotal, allEngineKeys])

    // ── Infinite scroll ──
    // The dashboard layout's <main> owns overflow-auto, so scroll events do
    // NOT bubble to the window. Earlier attempts to use IntersectionObserver
    // with various root detection strategies kept failing (stuck on page 1),
    // so we use a straight scroll listener on <main> plus a scroll+resize
    // pass on mount. This is boring but impossible to misroute.
    useEffect(() => {
        if (!hasNextPage) return
        const main =
            typeof document !== 'undefined'
                ? (document.querySelector('main') as HTMLElement | null)
                : null
        const target: HTMLElement | Window = main ?? window

        const check = () => {
            if (isFetchingNextPage || !hasNextPage) return
            let remaining: number
            if (target instanceof Window) {
                remaining =
                    document.documentElement.scrollHeight -
                    window.innerHeight -
                    window.scrollY
            } else {
                remaining = target.scrollHeight - target.clientHeight - target.scrollTop
            }
            if (remaining < 600) fetchNextPage()
        }

        // Initial pass after layout: if the current page doesn't fill the
        // viewport (likely after switching engine filters), auto-fetch more.
        const raf = requestAnimationFrame(check)
        target.addEventListener('scroll', check, { passive: true })
        window.addEventListener('resize', check)
        return () => {
            cancelAnimationFrame(raf)
            target.removeEventListener('scroll', check)
            window.removeEventListener('resize', check)
        }
    }, [hasNextPage, isFetchingNextPage, fetchNextPage, allTemplates.length, engineFilter])

    // ── Scroll position restoration ──
    // The dashboard's main element is the scroll container, not the window.
    const getScrollContainer = (): HTMLElement | Window => {
        const main = typeof document !== 'undefined' ? document.querySelector('main') : null
        return (main as HTMLElement) ?? window
    }
    useEffect(() => {
        if (scrollRestored.current) return
        if (allTemplates.length === 0) return

        const saved = sessionStorage.getItem(SCROLL_KEY)
        scrollRestored.current = true
        if (!saved) return

        sessionStorage.removeItem(SCROLL_KEY)
        const y = parseInt(saved, 10)
        setTimeout(() => {
            const container = getScrollContainer()
            if (container instanceof Window) container.scrollTo(0, y)
            else container.scrollTop = y
        }, 80)
    }, [allTemplates])

    // Save scroll position on link click
    const saveScroll = useCallback(() => {
        const container = getScrollContainer()
        const y = container instanceof Window ? container.scrollY : container.scrollTop
        sessionStorage.setItem(SCROLL_KEY, String(y))
    }, [])

    if (isLoading) {
        return (
            <div className="space-y-4">
                <div className="flex gap-2">
                    {Array.from({ length: 5 }).map((_, i) => (
                        <Skeleton key={i} className="h-8 w-24 rounded-full" />
                    ))}
                </div>
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} className="h-[280px] rounded-xl" />
                    ))}
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive">
                {t('templates.loadError')}
            </div>
        )
    }

    return (
        <div ref={containerRef} className="space-y-4">
            {/* Filter bar */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                    <button
                        onClick={() => setEngineFilter(null)}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all ${
                            engineFilter === null
                                ? 'border-foreground/20 bg-foreground text-background shadow-sm'
                                : 'border-border bg-background text-muted-foreground hover:border-foreground/20 hover:bg-muted/50'
                        }`}
                    >
                        All
                        <span className="rounded-full bg-white/20 px-1.5 py-0 text-[10px]">{totalCount}</span>
                    </button>

                    {allEngineKeys.map((eng) => {
                        const engMeta = eng === 'markdown' ? MARKDOWN_META : ENGINE_META[eng as GraphEngine]
                        if (!engMeta) return null
                        const count = engineCounts[eng] || 0
                        if (count === 0) return null
                        const isActive = engineFilter === eng
                        return (
                            <button
                                key={eng}
                                onClick={() => setEngineFilter(isActive ? null : eng)}
                                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all ${
                                    isActive
                                        ? `${engMeta.pillBg} ${engMeta.pillText} shadow-sm`
                                        : 'border-border bg-background text-muted-foreground hover:border-foreground/20 hover:bg-muted/50'
                                }`}
                            >
                                <span className="text-sm leading-none">{engMeta.icon}</span>
                                {engMeta.label}
                                <span className={`rounded-full px-1.5 py-0 text-[10px] ${isActive ? 'bg-white/60' : 'bg-muted'}`}>
                                    {count}
                                </span>
                            </button>
                        )
                    })}
                </div>

                <div className="relative flex-1 sm:max-w-xs sm:ml-auto">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                    <input
                        type="text"
                        className="flex h-9 w-full rounded-full border border-input bg-muted/40 pl-9 pr-4 text-[13px] text-foreground placeholder:text-muted-foreground/60 focus:bg-background focus:outline-none focus:ring-2 focus:ring-ring/30 transition-colors"
                        placeholder={t('templates.searchPlaceholder')}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
            </div>

            {/* Grid */}
            {filteredTemplates.length === 0 ? (
                <Card className="border-dashed">
                    <CardContent className="py-14 text-center">
                        <LayoutTemplate className="mx-auto h-10 w-10 text-muted-foreground/40" />
                        <h2 className="mt-3 text-lg font-semibold text-foreground">{t('templates.emptyTitle')}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">{t('templates.emptyDescription')}</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {filteredTemplates.map((template) => (
                        <TemplateCard key={template.id} template={template} locale={locale} basePath={basePath} onNavigate={saveScroll} />
                    ))}
                </div>
            )}

            {/* Infinite scroll sentinel */}
            <div ref={sentinelRef} className="h-1" />
            {isFetchingNextPage && (
                <div className="flex justify-center py-4">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
            )}
            {!hasNextPage && allTemplates.length > 0 && (
                <p className="text-center text-[12px] text-muted-foreground/40 py-2">
                    已加载全部 {allTemplates.length} 个模板
                </p>
            )}
        </div>
    )
}

function TemplateCard({ template, locale, basePath, onNavigate }: {
    template: Template; locale: 'en' | 'zh'; basePath: string; onNavigate: () => void
}) {
    const engineKey = template.engine as GraphEngine
    const isMarkdown = template.engine === 'markdown'
    const isGraphEngine = !isMarkdown && ALL_ENGINES.includes(engineKey)
    const meta = isMarkdown ? MARKDOWN_META : (ENGINE_META[engineKey] || ENGINE_META.mermaid)
    const statusDot = STATUS_DOT[template.status] || STATUS_DOT.draft
    const previewBody = template.default_version?.template_body || template.latest_version?.template_body || ''
    const hasGraphPreview = isGraphEngine && previewBody

    return (
        <Link href={`${basePath}/${template.id}`} className="group block" onClick={onNavigate}>
            <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 group-hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)] group-hover:-translate-y-1 group-hover:border-border/90">
                {hasGraphPreview ? (
                    <div className="relative h-[140px] overflow-hidden border-b border-border/30 bg-gray-50/50">
                        <div className="pointer-events-none h-full w-full origin-top-left scale-[0.55]">
                            <GraphRenderer
                                engine={engineKey}
                                source={previewBody}
                                interactionMode="static"
                                className="h-[260px] border-0 rounded-none"
                            />
                        </div>
                        <div className="absolute top-2 right-2 z-20">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm ${meta.color}`}>
                                {meta.icon} {meta.label}
                            </span>
                        </div>
                    </div>
                ) : isMarkdown && previewBody ? (
                    <div className="relative h-[140px] overflow-hidden border-b border-border/30 bg-white">
                        <div className="pointer-events-none p-3 overflow-hidden h-full prose prose-sm max-w-none [&_h1]:text-[11px] [&_h1]:font-bold [&_h1]:mb-1 [&_h1]:mt-1.5 [&_h2]:text-[10px] [&_h2]:font-semibold [&_h2]:mb-0.5 [&_h2]:mt-1 [&_h3]:text-[9px] [&_h3]:font-semibold [&_h3]:mb-0.5 [&_p]:text-[8px] [&_p]:leading-[1.5] [&_p]:text-slate-600 [&_p]:mb-0.5 [&_ul]:text-[8px] [&_ul]:leading-[1.5] [&_ul]:mb-0.5 [&_ul]:pl-3 [&_ol]:text-[8px] [&_ol]:leading-[1.5] [&_ol]:mb-0.5 [&_ol]:pl-3 [&_li]:mb-0 [&_strong]:font-semibold [&_code]:text-[7px] [&_code]:bg-slate-100 [&_code]:px-0.5 [&_code]:rounded [&_pre]:text-[7px] [&_pre]:bg-slate-50 [&_pre]:p-1 [&_pre]:rounded [&_pre]:mb-1 [&_table]:text-[7px] [&_th]:px-1 [&_th]:py-0.5 [&_td]:px-1 [&_td]:py-0.5 [&_blockquote]:border-l-2 [&_blockquote]:pl-2 [&_blockquote]:text-[8px] [&_blockquote]:text-slate-400">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {previewBody.slice(0, 800)}
                            </ReactMarkdown>
                        </div>
                        <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent" />
                        <div className="absolute top-2 right-2 z-20">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm ${meta.color}`}>
                                {meta.icon} {meta.label}
                            </span>
                        </div>
                    </div>
                ) : previewBody && isGraphEngine ? (
                    <div className={`relative flex h-[100px] items-center justify-center bg-gradient-to-br ${meta.gradient}`}>
                        <span className="text-3xl font-black text-white/90 drop-shadow-sm">{meta.icon} {meta.label}</span>
                    </div>
                ) : (
                    <div className={`relative flex h-[80px] items-center justify-center bg-gradient-to-br ${meta.gradient}`}>
                        <span className="text-2xl font-black text-white/90 drop-shadow-sm">{meta.icon} {meta.label}</span>
                    </div>
                )}

                <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                            {template.name}
                        </p>
                        {template.visibility === 'system' && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                                <Sparkles className="h-2.5 w-2.5" />
                                built-in
                            </span>
                        )}
                    </div>

                    <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-muted-foreground">
                        {template.summary || template.slug}
                    </p>

                    <div className="mt-3 flex items-center gap-1.5 flex-wrap pt-2 border-t border-border/30">
                        {template.tags.slice(0, 3).map((tag) => (
                            <span key={tag} className="inline-block rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                {tag}
                            </span>
                        ))}
                        {template.tags.length > 3 && (
                            <span className="text-[10px] text-muted-foreground">+{template.tags.length - 3}</span>
                        )}
                        <span className="ml-auto flex items-center gap-1">
                            <span className={`inline-block h-1.5 w-1.5 rounded-full ${statusDot}`} />
                            <span className="text-[10px] text-muted-foreground">{template.status}</span>
                        </span>
                    </div>

                    <p className="mt-2 text-[11px] text-muted-foreground/50">
                        v{template.latest_version_no} &middot; {formatDate(template.updated_at, locale)}
                    </p>
                </div>
            </div>
        </Link>
    )
}
