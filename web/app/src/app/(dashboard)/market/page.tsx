'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
    AlertCircle,
    BookOpen,
    ClipboardList,
    FolderGit2,
    GitFork,
    LayoutGrid,
    Link2,
    Network,
    Palette,
    Search,
} from 'lucide-react'
import { toast } from 'sonner'
import {
    api,
    type MarketAsset,
    type MarketAssetKind,
    type MarketAssetTypeFilter,
} from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { BorrowParadigmDialog } from '@/components/diagram-paradigm/BorrowParadigmDialog'

const PAGE_SIZE = 24

const TYPE_OPTIONS: Array<{ value: MarketAssetTypeFilter; labelKey: string }> = [
    { value: 'all', labelKey: 'market.assets.type.all' },
    { value: 'codeset', labelKey: 'market.assets.type.codeset' },
    { value: 'diagram', labelKey: 'market.assets.type.diagram' },
    { value: 'doc', labelKey: 'market.assets.type.doc' },
    { value: 'skill', labelKey: 'market.assets.type.skill' },
    { value: 'diagram_paradigm', labelKey: 'market.assets.type.diagram_paradigm' },
]

// 图范式支持 Reference 借用（task 202606021800）；codeset/skill fork 仍留 TODO。

const VALID_TYPE_FILTERS: MarketAssetTypeFilter[] = [
    'all',
    'codeset',
    'diagram',
    'doc',
    'skill',
    'diagram_paradigm',
]

export default function MarketPage() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const { t } = useI18n()
    // 支持从 /diagram-sets 等页面带 ?type=diagram 深链直达对应分类。
    const initialType = ((): MarketAssetTypeFilter => {
        const t = searchParams.get('type')
        return t && (VALID_TYPE_FILTERS as string[]).includes(t)
            ? (t as MarketAssetTypeFilter)
            : 'all'
    })()
    const [typeFilter, setTypeFilter] = useState<MarketAssetTypeFilter>(initialType)
    const [search, setSearch] = useState('')
    const [debouncedSearch, setDebouncedSearch] = useState('')
    const [items, setItems] = useState<MarketAsset[]>([])
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [revision, setRevision] = useState(0)
    const [forkingId, setForkingId] = useState<string | null>(null)
    // 借用（Reference）目标图范式（来自卡片「借用」按钮）；非空即打开借用对话框。
    const [borrowTarget, setBorrowTarget] = useState<MarketAsset | null>(null)

    // Debounce search input
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedSearch(search.trim())
        }, 300)
        return () => window.clearTimeout(timer)
    }, [search])

    // Fetch first page whenever filters change
    useEffect(() => {
        let cancelled = false

        setLoading(true)
        setError(null)
        setItems([])
        setPage(1)

        api.market
            .listAssets({
                type: typeFilter,
                q: debouncedSearch || undefined,
                page: 1,
                page_size: PAGE_SIZE,
            })
            .then((res) => {
                if (cancelled) return
                setItems(Array.isArray(res.items) ? res.items : [])
                setTotal(typeof res.total === 'number' ? res.total : 0)
                setPage(typeof res.page === 'number' ? res.page : 1)
            })
            .catch((err) => {
                if (cancelled) return
                setError(err instanceof Error ? err.message : String(err))
                setTotal(0)
            })
            .finally(() => {
                if (!cancelled) setLoading(false)
            })

        return () => {
            cancelled = true
        }
    }, [typeFilter, debouncedSearch, revision])

    const hasMore = items.length < total
    const hasFilters = typeFilter !== 'all' || search.trim().length > 0

    const openAsset = useCallback(
        (asset: MarketAsset) => {
            switch (asset.kind) {
                case 'codeset':
                    router.push(`/codesets/${asset.id}`)
                    break
                case 'diagram':
                    router.push(`/diagram-sets/${asset.id}`)
                    break
                case 'doc':
                    router.push(`/doc-collections/${asset.id}`)
                    break
                case 'skill':
                    router.push(`/skills`)
                    break
                case 'diagram_paradigm':
                    // 图范式卡点击 → 跳图范式画廊（/diagram-sets?tab=paradigms）
                    router.push(`/diagram-sets`)
                    break
            }
        },
        [router],
    )

    const loadMore = useCallback(async () => {
        if (loadingMore || !hasMore) return

        const nextPage = page + 1
        setLoadingMore(true)
        setError(null)

        try {
            const res = await api.market.listAssets({
                type: typeFilter,
                q: debouncedSearch || undefined,
                page: nextPage,
                page_size: PAGE_SIZE,
            })

            setItems((prev) => [...prev, ...(Array.isArray(res.items) ? res.items : [])])
            setTotal(typeof res.total === 'number' ? res.total : total)
            setPage(typeof res.page === 'number' ? res.page : nextPage)
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
        } finally {
            setLoadingMore(false)
        }
    }, [debouncedSearch, hasMore, loadingMore, page, total, typeFilter])

    const retry = useCallback(() => setRevision((v) => v + 1), [])

    // Fork handler：对 diagram / doc / diagram_paradigm 类型生效；其他类型按钮不可见。
    const handleFork = useCallback(
        async (asset: MarketAsset, e: React.MouseEvent) => {
            e.stopPropagation() // 阻止冒泡到 openAsset
            if (forkingId) return
            setForkingId(asset.id)
            try {
                if (asset.kind === 'diagram') {
                    await api.diagramSets.fork(asset.id)
                } else if (asset.kind === 'doc') {
                    await api.documents.fork(asset.id)
                } else if (asset.kind === 'diagram_paradigm') {
                    // ADR 0014 §一 §3 Slice 4：fork 图范式（只 fork public/system）
                    await api.diagramParadigms.fork(asset.id)
                } else {
                    return
                }
                toast.success(t('market.forkSuccess'))
                // 跳转到对应资产列表
                if (asset.kind === 'diagram') {
                    router.push('/diagram-sets')
                } else if (asset.kind === 'diagram_paradigm') {
                    router.push('/diagram-sets') // 图范式在 /diagram-sets?tab=paradigms 画廊
                } else {
                    router.push('/doc-collections')
                }
            } catch {
                toast.error(t('market.forkError'))
            } finally {
                setForkingId(null)
            }
        },
        [forkingId, router, t],
    )

    // Borrow（Reference）handler：仅 diagram_paradigm 生效，打开选图对话框。
    const handleBorrow = useCallback((asset: MarketAsset, e: React.MouseEvent) => {
        e.stopPropagation() // 阻止冒泡到 openAsset
        setBorrowTarget(asset)
    }, [])

    return (
        <div className="flex min-h-[calc(100vh-4rem)] flex-col bg-background text-foreground">
            <header className="border-b border-border bg-background px-4 py-4 sm:px-6 lg:px-8">
                <div className="min-w-0">
                    <h1 className="text-xl font-semibold tracking-normal text-foreground">
                        {t('market.assets.title')}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {t('market.assets.subtitle')}
                    </p>
                </div>

                <div className="mt-4 flex flex-col gap-3 xl:flex-row xl:items-center">
                    <SegmentedFilter
                        label={t('market.assets.typeFilterLabel')}
                        options={TYPE_OPTIONS}
                        value={typeFilter}
                        onChange={setTypeFilter}
                        t={t}
                    />

                    <div className="relative min-w-[220px] flex-1 xl:max-w-sm">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/70" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            aria-label={t('market.assets.searchLabel')}
                            placeholder={t('market.assets.searchPlaceholder')}
                            className="h-10 w-full rounded-full border border-input bg-muted/35 pl-9 pr-4 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:bg-background focus:ring-2 focus:ring-ring/30"
                        />
                    </div>
                </div>
            </header>

            <main className="min-h-0 flex-1 px-4 py-5 sm:px-6 lg:px-8">
                {loading ? (
                    <LoadingGrid />
                ) : error && items.length === 0 ? (
                    <StateBlock
                        icon={<AlertCircle className="h-6 w-6" />}
                        title={t('market.assets.errorTitle')}
                        description={t('market.assets.errorDescription', { message: error })}
                        action={<Button onClick={retry}>重试</Button>}
                    />
                ) : items.length === 0 ? (
                    <StateBlock
                        icon={<LayoutGrid className="h-6 w-6" />}
                        title={t(hasFilters ? 'market.assets.emptyFilteredTitle' : 'market.assets.emptyTitle')}
                        description={t(hasFilters ? 'market.assets.emptyFilteredDescription' : 'market.assets.emptyDescription')}
                    />
                ) : (
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                            <span>{t('market.assets.showing', { count: String(items.length), total: String(total) })}</span>
                            {error ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-destructive/20 bg-destructive/5 px-2.5 py-1 text-xs text-destructive">
                                    <AlertCircle className="h-3.5 w-3.5" />
                                    {error}
                                </span>
                            ) : null}
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                            {items.map((asset) => (
                                <MarketAssetCard
                                    key={`${asset.kind}-${asset.id}`}
                                    asset={asset}
                                    onOpen={() => openAsset(asset)}
                                    onFork={(e) => handleFork(asset, e)}
                                    onBorrow={(e) => handleBorrow(asset, e)}
                                    isForking={forkingId === asset.id}
                                    t={t}
                                />
                            ))}
                        </div>

                        {hasMore ? (
                            <div className="flex justify-center pt-2">
                                <Button variant="outline" onClick={loadMore} isLoading={loadingMore}>
                                    {loadingMore
                                        ? t('market.assets.loadingMore')
                                        : t('market.assets.loadMore')}
                                </Button>
                            </div>
                        ) : null}
                    </div>
                )}
            </main>

            <BorrowParadigmDialog
                open={borrowTarget !== null}
                onOpenChange={(v) => {
                    if (!v) setBorrowTarget(null)
                }}
                paradigm={
                    borrowTarget
                        ? {
                              id: borrowTarget.id,
                              title: borrowTarget.title.trim() || t('market.assets.untitled'),
                              engine: borrowTarget.engine ?? '',
                          }
                        : null
                }
            />
        </div>
    )
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function kindIcon(kind: MarketAssetKind) {
    switch (kind) {
        case 'codeset':
            return <FolderGit2 className="h-5 w-5" />
        case 'diagram':
            return <Network className="h-5 w-5" />
        case 'doc':
            return <BookOpen className="h-5 w-5" />
        case 'skill':
            return <ClipboardList className="h-5 w-5" />
        case 'diagram_paradigm':
            return <Palette className="h-5 w-5" />
    }
}

function kindColorClass(kind: MarketAssetKind) {
    switch (kind) {
        case 'codeset':
            return 'border-emerald-100 bg-emerald-50 text-emerald-700'
        case 'diagram':
            return 'border-sky-100 bg-sky-50 text-sky-700'
        case 'doc':
            return 'border-violet-100 bg-violet-50 text-violet-700'
        case 'skill':
            return 'border-amber-100 bg-amber-50 text-amber-700'
        case 'diagram_paradigm':
            return 'border-indigo-100 bg-indigo-50 text-indigo-700'
    }
}

function MarketAssetCard({
    asset,
    onOpen,
    onFork,
    onBorrow,
    isForking,
    t,
}: {
    asset: MarketAsset
    onOpen: () => void
    onFork: (e: React.MouseEvent) => void
    onBorrow: (e: React.MouseEvent) => void
    isForking: boolean
    t: (key: string, vars?: Record<string, string>) => string
}) {
    const title = asset.title.trim() || t('market.assets.untitled')
    // diagram / doc / diagram_paradigm 支持 fork（拷贝）；codeset / skill 留 TODO。
    const canFork = asset.kind === 'diagram' || asset.kind === 'doc' || asset.kind === 'diagram_paradigm'
    // 图范式额外支持 Reference 借用（指针 + 跟随上游，task 202606021800）。
    const canBorrow = asset.kind === 'diagram_paradigm'

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onOpen()
                }
            }}
            aria-label={t('market.assets.openAsset', { title })}
            className="group relative flex min-h-[140px] cursor-pointer flex-col rounded-xl border border-border/60 bg-card p-4 text-left shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.10)] focus:outline-none focus:ring-2 focus:ring-ring/40"
        >
            <div className="flex items-start justify-between gap-3">
                <div
                    className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border',
                        kindColorClass(asset.kind),
                    )}
                >
                    {kindIcon(asset.kind)}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {canBorrow ? (
                        <button
                            type="button"
                            aria-label={t('reference.borrow')}
                            title={t('reference.borrowTooltip')}
                            onClick={onBorrow}
                            className="flex items-center gap-1 rounded-md border border-border/60 bg-background px-2 py-1 text-xs font-medium text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-muted hover:text-foreground focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring/40"
                        >
                            <Link2 className="h-3 w-3" />
                            {t('reference.borrow')}
                        </button>
                    ) : null}
                    {canFork ? (
                        <button
                            type="button"
                            aria-label={t('market.fork')}
                            title={canBorrow ? t('reference.forkTooltip') : undefined}
                            disabled={isForking}
                            onClick={onFork}
                            className={cn(
                                'flex items-center gap-1 rounded-md border border-border/60 bg-background px-2 py-1 text-xs font-medium text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-muted hover:text-foreground focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring/40',
                                isForking && 'cursor-not-allowed opacity-60',
                            )}
                        >
                            <GitFork className="h-3 w-3" />
                            {isForking ? t('market.forking') : t('market.fork')}
                        </button>
                    ) : null}
                    <Badge variant="outline" className="shrink-0 text-xs">
                        {t(`market.assets.kind.${asset.kind}`)}
                    </Badge>
                </div>
            </div>

            <div className="mt-4 min-w-0 flex-1">
                <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">
                    {title}
                </h2>
                {asset.engine ? (
                    <p className="mt-1 text-xs text-muted-foreground">{asset.engine}</p>
                ) : null}
            </div>

            <p className="mt-3 text-[11px] text-muted-foreground/70">
                {formatRelativeTime(asset.updated_at)}
            </p>
        </div>
    )
}

function SegmentedFilter<T extends string>({
    label,
    options,
    value,
    onChange,
    t,
}: {
    label: string
    options: Array<{ value: T; labelKey: string }>
    value: T
    onChange: (value: T) => void
    t: (key: string) => string
}) {
    return (
        <div aria-label={label} role="group" className="inline-flex flex-wrap rounded-lg border border-border/70 bg-card p-1">
            {options.map((option) => {
                const active = option.value === value
                return (
                    <button
                        key={option.value}
                        type="button"
                        onClick={() => onChange(option.value)}
                        className={cn(
                            'h-8 rounded-md px-3 text-sm font-medium transition-colors',
                            active
                                ? 'bg-foreground text-background shadow-sm'
                                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                        )}
                    >
                        {t(option.labelKey)}
                    </button>
                )
            })}
        </div>
    )
}

function StateBlock({
    icon,
    title,
    description,
    action,
}: {
    icon: React.ReactNode
    title: string
    description: string
    action?: React.ReactNode
}) {
    return (
        <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
                {icon}
            </div>
            <h2 className="mb-1 text-base font-semibold text-foreground">{title}</h2>
            <p className="mb-5 max-w-xs text-sm text-muted-foreground">{description}</p>
            {action}
        </div>
    )
}

function LoadingGrid() {
    return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-[140px] rounded-xl" />
            ))}
        </div>
    )
}

function formatRelativeTime(iso: string): string {
    const date = new Date(iso)
    if (isNaN(date.getTime())) return ''
    const diff = Date.now() - date.getTime()
    const mins = Math.floor(diff / 60_000)
    if (mins < 1) return 'just now'
    if (mins < 60) return `${mins}m ago`
    const hrs = Math.floor(mins / 60)
    if (hrs < 24) return `${hrs}h ago`
    const days = Math.floor(hrs / 24)
    if (days < 30) return `${days}d ago`
    return date.toLocaleDateString()
}
