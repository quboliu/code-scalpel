'use client'

import * as Icons from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
    AlertCircle,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ClipboardList,
    Clock3,
    Globe,
    History,
    LayoutGrid,
    Lock,
    Plus,
    Search,
    SlidersHorizontal,
    Tag as TagIcon,
    X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
    api,
    type MarketAsset,
    type MarketAssetKind,
    type MarketAssetSort,
    type MarketAssetTypeFilter,
} from '@/lib/api'
import { useI18n, type Locale } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { BorrowParadigmDialog } from '@/components/diagram-paradigm/BorrowParadigmDialog'
import { MarketQuickLook } from '@/components/market/MarketQuickLook'
import { AssetCard, type AssetCardTag } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { PageHeader } from '@/components/hf/PageHeader'
import { getContributions } from '@/platform/modules/extensions'
import type { MarketAssetTone, MarketAssetTypeContribution } from '@/platform/modules/types'
import { formatDate, cn } from '@/lib/utils'

const PAGE_SIZE = 24

const MARKET_ASSET_TYPES = getContributions('market.assetType')

const TYPE_OPTIONS: Array<{ value: MarketAssetTypeFilter; labelKey: string }> = [
    { value: 'all', labelKey: 'market.assets.type.all' },
    ...MARKET_ASSET_TYPES.map((assetType) => ({
        value: assetType.assetType,
        labelKey: assetType.labelKey,
    })),
]

const VALID_TYPE_FILTERS: MarketAssetTypeFilter[] = [
    'all',
    ...MARKET_ASSET_TYPES.map((assetType) => assetType.assetType),
]

const ENGINE_OPTIONS = ['mermaid', 'plantuml', 'graphviz', 'd2', 'markmap', 'excalidraw', 'drawio']

const SORT_OPTIONS: Array<{ value: MarketAssetSort; labelKey: string; icon: ReactNode }> = [
    { value: 'updated_at', labelKey: 'market.assets.sort.updated', icon: <History className="h-3.5 w-3.5" /> },
    { value: 'created_at', labelKey: 'market.assets.sort.created', icon: <Clock3 className="h-3.5 w-3.5" /> },
    { value: 'name', labelKey: 'market.assets.sort.name', icon: <TagIcon className="h-3.5 w-3.5" /> },
]

export default function MarketPage() {
    const searchParams = useSearchParams()
    const { t, locale } = useI18n()
    const zh = locale === 'zh'

    const initialType = ((): MarketAssetTypeFilter => {
        const raw = searchParams.get('type')
        return raw && (VALID_TYPE_FILTERS as string[]).includes(raw)
            ? (raw as MarketAssetTypeFilter)
            : 'all'
    })()

    const [typeFilter, setTypeFilter] = useState<MarketAssetTypeFilter>(initialType)
    const [engineFilter, setEngineFilter] = useState('')
    const [tagFilter, setTagFilter] = useState('')
    const [sort, setSort] = useState<MarketAssetSort>('updated_at')
    const [search, setSearch] = useState('')
    const [debouncedSearch, setDebouncedSearch] = useState('')
    const [items, setItems] = useState<MarketAsset[]>([])
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [revision, setRevision] = useState(0)
    const [forkingId, setForkingId] = useState<string | null>(null)
    const [borrowTarget, setBorrowTarget] = useState<MarketAsset | null>(null)
    const [quickLook, setQuickLook] = useState<MarketAsset | null>(null)
    const [filtersOpen, setFiltersOpen] = useState(false)

    const selectedTypeContribution = marketAssetTypeContribution(typeFilter)
    const showEngineFilter = typeFilter === 'all'
        ? MARKET_ASSET_TYPES.some((assetType) => assetType.facets?.includes('engine'))
        : Boolean(selectedTypeContribution?.facets?.includes('engine'))

    const tagLabelKey = useMemo(() => {
        if (typeFilter === 'all') return 'market.assets.facet.tag'
        return selectedTypeContribution?.tagLabelKey ?? 'market.assets.facet.tag'
    }, [selectedTypeContribution?.tagLabelKey, typeFilter])

    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300)
        return () => window.clearTimeout(timer)
    }, [search])

    useEffect(() => {
        if (!showEngineFilter && engineFilter) setEngineFilter('')
    }, [showEngineFilter, engineFilter])

    useEffect(() => {
        let cancelled = false
        setLoading(true)
        setError(null)

        api.market
            .listAssets({
                type: typeFilter,
                q: debouncedSearch || undefined,
                engine: engineFilter || undefined,
                tag: tagFilter.trim() || undefined,
                sort,
                page,
                page_size: PAGE_SIZE,
            })
            .then((res) => {
                if (cancelled) return
                setItems(Array.isArray(res.items) ? res.items : [])
                setTotal(typeof res.total === 'number' ? res.total : 0)
            })
            .catch((err) => {
                if (cancelled) return
                setError(err instanceof Error ? err.message : String(err))
                setItems([])
                setTotal(0)
            })
            .finally(() => {
                if (!cancelled) setLoading(false)
            })

        return () => {
            cancelled = true
        }
    }, [typeFilter, debouncedSearch, engineFilter, tagFilter, sort, page, revision])

    useEffect(() => {
        setPage(1)
    }, [typeFilter, debouncedSearch, engineFilter, tagFilter, sort])

    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
    const hasFilters =
        typeFilter !== 'all' ||
        search.trim().length > 0 ||
        engineFilter.length > 0 ||
        tagFilter.trim().length > 0
    const activeFilterCount = (typeFilter !== 'all' ? 1 : 0) + (engineFilter ? 1 : 0) + (tagFilter.trim() ? 1 : 0)

    const openAsset = useCallback((asset: MarketAsset) => setQuickLook(asset), [])
    const retry = useCallback(() => setRevision((value) => value + 1), [])

    const handleFork = useCallback(
        async (asset: MarketAsset) => {
            if (forkingId) return
            setForkingId(asset.id)
            try {
                if (asset.kind === 'diagram') {
                    await api.diagramSets.fork(asset.id)
                } else if (asset.kind === 'doc') {
                    await api.documents.fork(asset.id)
                } else if (asset.kind === 'diagram_paradigm') {
                    await api.diagramParadigms.fork(asset.id)
                } else {
                    return
                }
                toast.success(t('market.forkSuccess'))
                setQuickLook(null)
            } catch (err) {
                toast.error(err instanceof Error && err.message ? err.message : t('market.forkError'))
            } finally {
                setForkingId(null)
            }
        },
        [forkingId, t],
    )

    const handleBorrow = useCallback((asset: MarketAsset) => {
        setQuickLook(null)
        setBorrowTarget(asset)
    }, [])

    const clearFacetFilters = () => {
        setTypeFilter('all')
        setEngineFilter('')
        setTagFilter('')
    }

    const currentSort = SORT_OPTIONS.find((option) => option.value === sort) || SORT_OPTIONS[0]
    const filterSections = buildFilterSections({
        t,
        typeFilter,
        setTypeFilter,
        showEngineFilter,
        engineFilter,
        setEngineFilter,
    })

    const headerAction = (
        <Link href="/studio">
            <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                <Plus className="h-3.5 w-3.5" />
                {zh ? '去 Studio 创作' : 'Create in Studio'}
            </Button>
        </Link>
    )

    return (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="space-y-5">
                <PageHeader
                    title={t('market.assets.title')}
                    count={`${total} ${zh ? '个资产' : total === 1 ? 'asset' : 'assets'}`}
                    description={t('market.assets.subtitle')}
                    action={headerAction}
                />

                <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
                    <aside className="sticky top-4 hidden self-start lg:block">
                        <FilterRail
                            title={zh ? '筛选' : 'Filters'}
                            activeCount={activeFilterCount}
                            sections={filterSections}
                            clearLabel={zh ? '清除' : 'Clear'}
                            onClear={clearFacetFilters}
                        />
                        <TagFilterBox
                            label={t(tagLabelKey)}
                            value={tagFilter}
                            onChange={setTagFilter}
                            placeholder={t(tagLabelKey)}
                        />
                    </aside>

                    <main className="min-w-0 space-y-4">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <div className="relative min-w-[180px] flex-1">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    aria-label={t('market.assets.searchLabel')}
                                    placeholder={t('market.assets.searchPlaceholder')}
                                    className="h-9 w-full rounded-full border border-black/[0.08] bg-neutral-50/70 pl-9 pr-4 text-[13px] text-foreground outline-none transition-colors placeholder:text-neutral-400 focus:border-black/20 focus:bg-white focus:ring-2 focus:ring-black/[0.05]"
                                />
                            </div>

                            <button
                                type="button"
                                onClick={() => setFiltersOpen((value) => !value)}
                                className={cn(
                                    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors lg:hidden',
                                    filtersOpen || activeFilterCount > 0
                                        ? 'border-neutral-900 text-neutral-950'
                                        : 'border-black/[0.08] text-neutral-500 hover:text-neutral-950',
                                )}
                            >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                {zh ? '筛选' : 'Filters'}
                                {activeFilterCount > 0 && (
                                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                                        {activeFilterCount}
                                    </span>
                                )}
                            </button>

                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-black/[0.08] px-3 text-[13px] text-neutral-500 transition-colors hover:text-neutral-950"
                                        aria-label={t('market.assets.sortLabel')}
                                    >
                                        {currentSort.icon}
                                        <span className="hidden sm:inline">{t(currentSort.labelKey)}</span>
                                        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-44">
                                    {SORT_OPTIONS.map((option) => (
                                        <DropdownMenuItem
                                            key={option.value}
                                            onClick={() => setSort(option.value)}
                                            className="gap-2"
                                        >
                                            {option.icon}
                                            {t(option.labelKey)}
                                            {sort === option.value && <Check className="ml-auto h-3.5 w-3.5" />}
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>

                        {filtersOpen && (
                            <div className="space-y-4 rounded-xl border border-black/[0.08] bg-white p-3 lg:hidden">
                                <FilterRail
                                    title={zh ? '筛选' : 'Filters'}
                                    activeCount={activeFilterCount}
                                    sections={filterSections}
                                    clearLabel={zh ? '清除' : 'Clear'}
                                    onClear={clearFacetFilters}
                                />
                                <TagFilterBox
                                    label={t(tagLabelKey)}
                                    value={tagFilter}
                                    onChange={setTagFilter}
                                    placeholder={t(tagLabelKey)}
                                />
                            </div>
                        )}

                        {activeFilterCount > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                                {typeFilter !== 'all' && (
                                    <FilterChip onRemove={() => setTypeFilter('all')} removeLabel={zh ? '移除筛选' : 'Remove filter'}>
                                        {t(`market.assets.type.${typeFilter}`)}
                                    </FilterChip>
                                )}
                                {engineFilter && (
                                    <FilterChip onRemove={() => setEngineFilter('')} removeLabel={zh ? '移除筛选' : 'Remove filter'}>
                                        {engineFilter}
                                    </FilterChip>
                                )}
                                {tagFilter.trim() && (
                                    <FilterChip onRemove={() => setTagFilter('')} removeLabel={zh ? '移除筛选' : 'Remove filter'}>
                                        {tagFilter.trim()}
                                    </FilterChip>
                                )}
                                <button
                                    type="button"
                                    onClick={clearFacetFilters}
                                    className="ml-1 text-[12px] text-neutral-500 underline-offset-2 hover:text-neutral-950 hover:underline"
                                >
                                    {zh ? '清除全部' : 'Clear all'}
                                </button>
                            </div>
                        )}

                        {loading ? (
                            <AssetGrid className="2xl:grid-cols-4">
                                {Array.from({ length: 8 }).map((_, index) => (
                                    <CardSkeleton key={index} />
                                ))}
                            </AssetGrid>
                        ) : error && items.length === 0 ? (
                            <EmptyState
                                icon={<AlertCircle className="h-10 w-10" />}
                                title={t('market.assets.errorTitle')}
                                description={t('market.assets.errorDescription', { message: error })}
                                action={<Button size="sm" onClick={retry}>{t('market.assets.retry')}</Button>}
                            />
                        ) : items.length === 0 ? (
                            <EmptyState
                                icon={<LayoutGrid className="h-10 w-10" />}
                                title={t(hasFilters ? 'market.assets.emptyFilteredTitle' : 'market.assets.emptyTitle')}
                                description={t(hasFilters ? 'market.assets.emptyFilteredDescription' : 'market.assets.emptyDescription')}
                            />
                        ) : (
                            <div className="space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-500">
                                    <span>{t('market.assets.showing', { count: String(items.length), total: String(total) })}</span>
                                    {error ? (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-destructive/20 bg-destructive/5 px-2.5 py-1 text-xs text-destructive">
                                            <AlertCircle className="h-3.5 w-3.5" />
                                            {error}
                                        </span>
                                    ) : null}
                                </div>

                                <AssetGrid className="2xl:grid-cols-4">
                                    {items.map((asset) => (
                                        <MarketAssetCard
                                            key={`${asset.kind}-${asset.id}`}
                                            asset={asset}
                                            locale={locale}
                                            onOpen={() => openAsset(asset)}
                                            t={t}
                                        />
                                    ))}
                                </AssetGrid>

                                {totalPages > 1 ? (
                                    <Pagination page={page} totalPages={totalPages} onChange={setPage} t={t} />
                                ) : null}
                            </div>
                        )}
                    </main>
                </div>
            </div>

            <MarketQuickLook
                asset={quickLook}
                open={quickLook !== null}
                onOpenChange={(value) => {
                    if (!value) setQuickLook(null)
                }}
                onFork={handleFork}
                onBorrow={handleBorrow}
                isForking={quickLook ? forkingId === quickLook.id : false}
                t={t}
            />

            <BorrowParadigmDialog
                open={borrowTarget !== null}
                onOpenChange={(value) => {
                    if (!value) setBorrowTarget(null)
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

function buildFilterSections({
    t,
    typeFilter,
    setTypeFilter,
    showEngineFilter,
    engineFilter,
    setEngineFilter,
}: {
    t: (key: string, vars?: Record<string, string>) => string
    typeFilter: MarketAssetTypeFilter
    setTypeFilter: (value: MarketAssetTypeFilter) => void
    showEngineFilter: boolean
    engineFilter: string
    setEngineFilter: (value: string) => void
}): FilterRailSection[] {
    return [
        {
            id: 'type',
            title: t('market.assets.typeFilterLabel'),
            items: TYPE_OPTIONS.map((option) => ({
                id: option.value,
                label: t(option.labelKey),
                selected: typeFilter === option.value,
                onToggle: () => setTypeFilter(option.value),
            })),
        },
        ...(showEngineFilter
            ? [
                  {
                      id: 'engine',
                      title: t('market.assets.engineFilterLabel'),
                      items: [
                          {
                              id: 'all',
                              label: t('market.assets.engineAll'),
                              selected: engineFilter === '',
                              onToggle: () => setEngineFilter(''),
                          },
                          ...ENGINE_OPTIONS.map((engine) => ({
                              id: engine,
                              label: engine,
                              selected: engineFilter === engine,
                              onToggle: () => setEngineFilter(engineFilter === engine ? '' : engine),
                          })),
                      ],
                  },
              ]
            : []),
    ]
}

function TagFilterBox({
    label,
    value,
    onChange,
    placeholder,
}: {
    label: string
    value: string
    onChange: (value: string) => void
    placeholder: string
}) {
    return (
        <div className="mt-4 border-t border-black/[0.06] pt-4">
            <label className="mb-1.5 block px-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                {label}
            </label>
            <input
                type="text"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                aria-label={label}
                placeholder={placeholder}
                className="h-9 w-full rounded-full border border-black/[0.08] bg-neutral-50/70 px-3 text-[13px] text-foreground outline-none transition-colors placeholder:text-neutral-400 focus:border-black/20 focus:bg-white focus:ring-2 focus:ring-black/[0.05]"
            />
        </div>
    )
}

function marketAssetTypeContribution(kind: MarketAssetTypeFilter): MarketAssetTypeContribution | undefined {
    if (kind === 'all') return undefined
    return MARKET_ASSET_TYPES.find((assetType) => assetType.assetType === kind)
}

function marketKindContribution(kind: MarketAssetKind): MarketAssetTypeContribution | undefined {
    return MARKET_ASSET_TYPES.find((assetType) => assetType.assetType === kind)
}

function marketKindIcon(kind: MarketAssetKind, iconName?: string) {
    const contribution = marketKindContribution(kind)
    const Icon = lucideIcon(iconName ?? contribution?.iconName)
    return <Icon className="h-3.5 w-3.5" />
}

const marketToneClasses: Record<MarketAssetTone, string> = {
    emerald: 'border-emerald-100 bg-emerald-50 text-emerald-700',
    sky: 'border-sky-100 bg-sky-50 text-sky-700',
    violet: 'border-violet-100 bg-violet-50 text-violet-700',
    indigo: 'border-indigo-100 bg-indigo-50 text-indigo-700',
    fuchsia: 'border-fuchsia-100 bg-fuchsia-50 text-fuchsia-700',
}

function marketKindIconClass(kind: MarketAssetKind) {
    const contribution = marketKindContribution(kind)
    if (contribution) return marketToneClasses[contribution.tone]
    return 'border-fuchsia-100 bg-fuchsia-50 text-fuchsia-700'
}

function lucideIcon(name?: string) {
    if (!name) return ClipboardList
    const pascal = name
        .split(/[-_ ]/)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join('')
    const Component = (Icons as Record<string, unknown>)[pascal] as
        | React.ComponentType<{ className?: string }>
        | undefined
    return Component ?? ClipboardList
}

function assetTags(asset: MarketAsset): AssetCardTag[] {
    const tags: AssetCardTag[] = []
    if (asset.engine) tags.push({ key: 'engine', label: asset.engine, variant: 'engine', value: asset.engine })
    if (asset.language) tags.push({ key: 'language', label: asset.language, variant: 'language', value: asset.language })
    if (asset.category) tags.push({ key: 'category', label: asset.category, variant: 'category', value: asset.category })
    if (asset.namespace) tags.push({ key: 'namespace', label: asset.namespace, variant: 'neutral' })
    for (const tag of (asset.tags ?? []).slice(0, 3)) {
        tags.push({ key: `tag:${tag}`, label: tag, variant: 'category', value: tag })
    }
    return tags
}

function MarketAssetCard({
    asset,
    locale,
    onOpen,
    t,
}: {
    asset: MarketAsset
    locale: Locale
    onOpen: () => void
    t: (key: string, vars?: Record<string, string>) => string
}) {
    const title = asset.title.trim() || t('market.assets.untitled')
    const description = asset.description || asset.summary
    const isPrivate = asset.visibility === 'private'
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpen()
        }
    }

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={handleKeyDown}
            className="h-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-black/[0.12]"
            aria-label={t('market.assets.openAsset', { title })}
        >
            <AssetCard
                title={title}
                titleText={title}
                description={description}
                emptyDescription={locale === 'zh' ? '暂无描述' : 'No description'}
                typeLabel={t(`market.assets.kind.${asset.kind}`)}
                typeIcon={marketKindIcon(asset.kind, asset.icon)}
                typeIconClassName={marketKindIconClass(asset.kind)}
                updatedLabel={formatDate(asset.updated_at, locale)}
                updatedTitle={formatDate(asset.updated_at, locale)}
                tags={assetTags(asset)}
                footerItems={[
                    ...(asset.visibility
                        ? [
                              {
                                  key: 'visibility',
                                  icon: isPrivate ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />,
                                  label: isPrivate ? t('newProject.private') : t('newProject.public'),
                              },
                          ]
                        : []),
                    ...(asset.source_kind
                        ? [
                              {
                                  key: 'source',
                                  label: asset.source_kind,
                                  title: asset.source_kind,
                              },
                          ]
                        : []),
                ]}
            />
        </div>
    )
}

function Pagination({
    page,
    totalPages,
    onChange,
    t,
}: {
    page: number
    totalPages: number
    onChange: (page: number) => void
    t: (key: string, vars?: Record<string, string>) => string
}) {
    return (
        <nav className="flex items-center justify-center gap-2 pt-2" aria-label={t('market.assets.pagination')}>
            <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => onChange(page - 1)}
                aria-label={t('market.assets.prevPage')}
            >
                <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2 text-sm text-neutral-500">
                {t('market.assets.pageOf', { page: String(page), total: String(totalPages) })}
            </span>
            <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => onChange(page + 1)}
                aria-label={t('market.assets.nextPage')}
            >
                <ChevronRight className="h-4 w-4" />
            </Button>
        </nav>
    )
}

function FilterChip({
    children,
    onRemove,
    removeLabel,
}: {
    children: ReactNode
    onRemove: () => void
    removeLabel: string
}) {
    return (
        <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-black/[0.08] bg-neutral-50 py-0.5 pl-2.5 pr-1 text-[12px] text-neutral-800">
            <span className="inline-flex min-w-0 items-center gap-1.5">{children}</span>
            <button
                type="button"
                onClick={onRemove}
                aria-label={removeLabel}
                className="rounded-full p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-950"
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    )
}
