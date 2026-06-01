'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import {
    AlertCircle,
    ChevronDown,
    Clock,
    FileText,
    LayoutGrid,
    Network,
    Plus,
    Search,
} from 'lucide-react'
import {
    api,
    type StudioAsset,
    type StudioAssetStatusFilter,
    type StudioAssetTypeFilter,
} from '@/lib/api'
import { useI18n, type Locale } from '@/lib/i18n'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 24

const TYPE_OPTIONS: Array<{ value: StudioAssetTypeFilter; labelKey: string }> = [
    { value: 'all', labelKey: 'studio.assets.type.all' },
    { value: 'diagram', labelKey: 'studio.assets.type.diagram' },
    { value: 'doc', labelKey: 'studio.assets.type.doc' },
]

const STATUS_OPTIONS: Array<{ value: StudioAssetStatusFilter; labelKey: string }> = [
    { value: 'all', labelKey: 'studio.assets.status.all' },
    { value: 'draft', labelKey: 'studio.assets.status.draft' },
    { value: 'published', labelKey: 'studio.assets.status.published' },
]

export default function StudioPage() {
    const router = useRouter()
    const { locale, t } = useI18n()
    const [typeFilter, setTypeFilter] = useState<StudioAssetTypeFilter>('all')
    const [statusFilter, setStatusFilter] = useState<StudioAssetStatusFilter>('all')
    const [search, setSearch] = useState('')
    const [debouncedSearch, setDebouncedSearch] = useState('')
    const [items, setItems] = useState<StudioAsset[]>([])
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [revision, setRevision] = useState(0)

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedSearch(search.trim())
        }, 300)

        return () => window.clearTimeout(timer)
    }, [search])

    useEffect(() => {
        let cancelled = false

        setLoading(true)
        setError(null)
        setItems([])
        setPage(1)

        api.studio
            .listAssets({
                type: typeFilter,
                status: statusFilter,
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
    }, [typeFilter, statusFilter, debouncedSearch, revision])

    const hasFilters = typeFilter !== 'all' || statusFilter !== 'all' || search.trim().length > 0
    const hasMore = items.length < total

    const openAsset = useCallback(
        (asset: StudioAsset) => {
            if (asset.kind === 'diagram') {
                router.push(`/workbench/draw#load-diagram=${encodeURIComponent(asset.id)}`)
                return
            }

            // TODO: 待 S5 接 ?doc=<id> 深链；Doc workbench 当前先跳编辑器入口。
            router.push('/workbench/doc')
        },
        [router],
    )

    const loadMore = useCallback(async () => {
        if (loadingMore || !hasMore) return

        const nextPage = page + 1
        setLoadingMore(true)
        setError(null)

        try {
            const res = await api.studio.listAssets({
                type: typeFilter,
                status: statusFilter,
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
    }, [debouncedSearch, hasMore, loadingMore, page, statusFilter, total, typeFilter])

    const retry = useCallback(() => setRevision((value) => value + 1), [])

    return (
        <div className="flex min-h-[calc(100vh-4rem)] flex-col bg-background text-foreground">
            <header className="border-b border-border bg-background px-4 py-4 sm:px-6 lg:px-8">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                        <h1 className="text-xl font-semibold tracking-normal text-foreground">
                            {t('studio.assets.title')}
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            {t('studio.assets.subtitle')}
                        </p>
                    </div>
                    <CreateMenu />
                </div>

                <div className="mt-4 flex flex-col gap-3 xl:flex-row xl:items-center">
                    <div className="flex flex-wrap gap-2">
                        <SegmentedFilter
                            label={t('studio.assets.typeFilterLabel')}
                            options={TYPE_OPTIONS}
                            value={typeFilter}
                            onChange={setTypeFilter}
                            t={t}
                        />
                        <SegmentedFilter
                            label={t('studio.assets.statusFilterLabel')}
                            options={STATUS_OPTIONS}
                            value={statusFilter}
                            onChange={setStatusFilter}
                            t={t}
                        />
                    </div>

                    <div className="relative min-w-[220px] flex-1 xl:max-w-sm">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/70" />
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            aria-label={t('studio.assets.searchLabel')}
                            placeholder={t('studio.assets.searchPlaceholder')}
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
                        title={t('studio.assets.errorTitle')}
                        description={t('studio.assets.errorDescription', { message: error })}
                        action={<Button onClick={retry}>{t('common.retry')}</Button>}
                    />
                ) : items.length === 0 ? (
                    <StateBlock
                        icon={<LayoutGrid className="h-6 w-6" />}
                        title={t(hasFilters ? 'studio.assets.emptyFilteredTitle' : 'studio.assets.emptyTitle')}
                        description={t(hasFilters ? 'studio.assets.emptyFilteredDescription' : 'studio.assets.emptyDescription')}
                        action={!hasFilters ? <CreateMenu /> : undefined}
                    />
                ) : (
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                            <span>{t('studio.assets.showing', { count: items.length, total })}</span>
                            {error ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-destructive/20 bg-destructive/5 px-2.5 py-1 text-xs text-destructive">
                                    <AlertCircle className="h-3.5 w-3.5" />
                                    {error}
                                </span>
                            ) : null}
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                            {items.map((asset) => (
                                <StudioAssetCard
                                    key={`${asset.kind}-${asset.id}`}
                                    asset={asset}
                                    locale={locale}
                                    onOpen={() => openAsset(asset)}
                                />
                            ))}
                        </div>

                        {hasMore ? (
                            <div className="flex justify-center pt-2">
                                <Button variant="outline" onClick={loadMore} isLoading={loadingMore}>
                                    {loadingMore ? t('studio.assets.loadingMore') : t('studio.assets.loadMore')}
                                </Button>
                            </div>
                        ) : null}
                    </div>
                )}
            </main>
        </div>
    )
}

function CreateMenu() {
    const router = useRouter()
    const { t } = useI18n()

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button size="sm" className="gap-1.5">
                    <Plus className="h-3.5 w-3.5" />
                    {t('studio.assets.new')}
                    <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuLabel>{t('studio.assets.newMenuLabel')}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => router.push('/workbench/draw')}>
                    <Network className="mr-2 h-4 w-4" />
                    {t('studio.assets.newDiagram')}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push('/workbench/doc')}>
                    <FileText className="mr-2 h-4 w-4" />
                    {t('studio.assets.newDoc')}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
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
        <div aria-label={label} role="group" className="inline-flex rounded-lg border border-border/70 bg-card p-1">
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

function StudioAssetCard({
    asset,
    locale,
    onOpen,
}: {
    asset: StudioAsset
    locale: Locale
    onOpen: () => void
}) {
    const { t } = useI18n()
    const title = asset.title.trim() || t('studio.assets.untitled')
    const isDiagram = asset.kind === 'diagram'
    const relative = formatRelativeTime(asset.updated_at, locale)
    const statusVariant = asset.status === 'published' ? 'success' : 'secondary'

    return (
        <button
            type="button"
            onClick={onOpen}
            aria-label={t('studio.assets.openAsset', { title })}
            className="group flex min-h-[176px] flex-col rounded-xl border border-border/60 bg-card p-4 text-left shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.10)] focus:outline-none focus:ring-2 focus:ring-ring/40"
        >
            <div className="flex items-start justify-between gap-3">
                <div
                    className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border',
                        isDiagram
                            ? 'border-sky-100 bg-sky-50 text-sky-700'
                            : 'border-violet-100 bg-violet-50 text-violet-700',
                    )}
                >
                    {isDiagram ? <Network className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                </div>
                <div className="flex min-w-0 flex-wrap justify-end gap-1.5">
                    <Badge variant="outline" className="max-w-[120px] truncate">
                        {isDiagram ? asset.engine || t('studio.assets.kind.diagram') : t('studio.assets.kind.doc')}
                    </Badge>
                    <Badge variant={statusVariant}>
                        {t(`studio.assets.status.${asset.status}`)}
                    </Badge>
                </div>
            </div>

            <div className="mt-4 min-w-0 flex-1">
                <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">
                    {title}
                </h2>
                {asset.has_unpublished_changes ? (
                    <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        {t('studio.assets.hasUnpublishedChanges')}
                    </div>
                ) : null}
            </div>

            <div className="mt-4 flex items-center gap-1.5 border-t border-border/40 pt-3 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                <span>{relative ? t('studio.assets.updatedRelative', { time: relative }) : t('studio.assets.updatedUnknown')}</span>
            </div>
        </button>
    )
}

function LoadingGrid() {
    return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
                <div
                    key={index}
                    className="min-h-[176px] rounded-xl border border-border/60 bg-card p-4 shadow-[0_1px_3px_rgba(0,0,0,0.05)]"
                >
                    <div className="flex items-start justify-between gap-3">
                        <Skeleton className="h-10 w-10 rounded-lg" />
                        <div className="flex gap-1.5">
                            <Skeleton className="h-6 w-16 rounded-full" />
                            <Skeleton className="h-6 w-20 rounded-full" />
                        </div>
                    </div>
                    <Skeleton className="mt-5 h-5 w-3/4" />
                    <Skeleton className="mt-2 h-5 w-1/2" />
                    <Skeleton className="mt-8 h-4 w-32" />
                </div>
            ))}
        </div>
    )
}

function StateBlock({
    icon,
    title,
    description,
    action,
}: {
    icon: ReactNode
    title: string
    description: string
    action?: ReactNode
}) {
    return (
        <div className="flex min-h-[420px] items-center justify-center">
            <div className="flex max-w-sm flex-col items-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
                    {icon}
                </div>
                <h2 className="mt-4 text-base font-semibold text-foreground">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
                {action ? <div className="mt-5">{action}</div> : null}
            </div>
        </div>
    )
}

function formatRelativeTime(value: string, locale: Locale) {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ''

    const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000)
    const absSeconds = Math.abs(diffSeconds)
    const rtf = new Intl.RelativeTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-US', { numeric: 'auto' })

    if (absSeconds < 60) return rtf.format(diffSeconds, 'second')
    if (absSeconds < 3600) return rtf.format(Math.round(diffSeconds / 60), 'minute')
    if (absSeconds < 86400) return rtf.format(Math.round(diffSeconds / 3600), 'hour')
    if (absSeconds < 2592000) return rtf.format(Math.round(diffSeconds / 86400), 'day')
    if (absSeconds < 31536000) return rtf.format(Math.round(diffSeconds / 2592000), 'month')
    return rtf.format(Math.round(diffSeconds / 31536000), 'year')
}
