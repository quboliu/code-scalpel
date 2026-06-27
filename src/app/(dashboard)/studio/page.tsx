'use client'

import { useCallback, useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
    AlertCircle,
    Check,
    ChevronDown,
    Clock,
    LayoutGrid,
    Plus,
    Search,
    Settings2,
    SlidersHorizontal,
    Tag as TagIcon,
    Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
    api,
    type StudioAsset,
    type StudioAssetKind,
    type StudioAssetStatusFilter,
    type StudioAssetTypeFilter,
    type StudioLabel,
} from '@/lib/api'
import { useI18n, type Locale } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { AssetCard, type AssetCardTag } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { PageHeader } from '@/components/hf/PageHeader'
import { cn } from '@/lib/utils'
import { getLucideIcon } from '@/platform/modules/lucide-icon'
import { getStudioAssetRuntime, getStudioAssetRuntimes } from '@/platform/modules/runtime-registry'
import type { StudioAssetRuntimeContribution } from '@/platform/modules/runtime-types'

const PAGE_SIZE = 24
const STUDIO_ASSET_RUNTIMES = getStudioAssetRuntimes()

const TYPE_OPTIONS: Array<{ value: StudioAssetTypeFilter; labelKey: string }> = [
    { value: 'all', labelKey: 'studio.assets.type.all' },
    ...STUDIO_ASSET_RUNTIMES.map((runtime) => ({
        value: runtime.kind,
        labelKey: runtime.labelKey,
    })),
]

const STATUS_OPTIONS: Array<{ value: StudioAssetStatusFilter; labelKey: string }> = [
    { value: 'all', labelKey: 'studio.assets.status.all' },
    { value: 'draft', labelKey: 'studio.assets.status.draft' },
    { value: 'published', labelKey: 'studio.assets.status.published' },
]

export default function StudioPage() {
    const router = useRouter()
    const { locale, t } = useI18n()
    const zh = locale === 'zh'
    const [typeFilter, setTypeFilter] = useState<StudioAssetTypeFilter>('all')
    const [statusFilter, setStatusFilter] = useState<StudioAssetStatusFilter>('draft')
    const [search, setSearch] = useState('')
    const [debouncedSearch, setDebouncedSearch] = useState('')
    const [items, setItems] = useState<StudioAsset[]>([])
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [revision, setRevision] = useState(0)
    const [labels, setLabels] = useState<StudioLabel[]>([])
    const [labelFilter, setLabelFilter] = useState<string | null>(null)
    const [labelsRev, setLabelsRev] = useState(0)
    const [filtersOpen, setFiltersOpen] = useState(false)

    const refreshLabels = useCallback(() => setLabelsRev((value) => value + 1), [])

    useEffect(() => {
        let cancelled = false
        api.studio.labels
            .list()
            .then((res) => {
                if (cancelled) return
                const next = Array.isArray(res.labels) ? res.labels : []
                setLabels(next)
                setLabelFilter((current) => (current && !next.some((label) => label.id === current) ? null : current))
            })
            .catch(() => {
                if (!cancelled) setLabels([])
            })
        return () => {
            cancelled = true
        }
    }, [labelsRev])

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
                label: labelFilter || undefined,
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
    }, [typeFilter, statusFilter, debouncedSearch, labelFilter, revision])

    const hasFilters =
        typeFilter !== 'all' || statusFilter !== 'all' || search.trim().length > 0 || labelFilter !== null
    const activeFilterCount = (typeFilter !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0) + (labelFilter ? 1 : 0)
    const hasMore = items.length < total

    const openAsset = useCallback(
        (asset: StudioAsset) => {
            getStudioAssetRuntime(asset.kind)?.openAsset(asset, { router })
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
                label: labelFilter || undefined,
                page: nextPage,
                page_size: PAGE_SIZE,
            })

            setItems((previous) => [...previous, ...(Array.isArray(res.items) ? res.items : [])])
            setTotal(typeof res.total === 'number' ? res.total : total)
            setPage(typeof res.page === 'number' ? res.page : nextPage)
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
        } finally {
            setLoadingMore(false)
        }
    }, [debouncedSearch, hasMore, labelFilter, loadingMore, page, statusFilter, total, typeFilter])

    const retry = useCallback(() => setRevision((value) => value + 1), [])

    const createLabel = useCallback(
        async (name: string) => {
            try {
                await api.studio.labels.create({ name })
                refreshLabels()
            } catch (err) {
                const msg = err instanceof Error ? err.message : String(err)
                toast.error(/409|exist/i.test(msg) ? t('studio.labels.conflict') : msg)
            }
        },
        [refreshLabels, t],
    )

    const deleteLabel = useCallback(
        async (label: StudioLabel) => {
            if (!window.confirm(t('studio.labels.deleteConfirm', { name: label.name }))) return
            try {
                await api.studio.labels.delete(label.id)
                if (labelFilter === label.id) setLabelFilter(null)
                setItems((previous) =>
                    previous.map((asset) => ({ ...asset, label_ids: asset.label_ids.filter((id) => id !== label.id) })),
                )
                refreshLabels()
            } catch (err) {
                toast.error(err instanceof Error ? err.message : String(err))
            }
        },
        [labelFilter, refreshLabels, t],
    )

    const toggleAssetLabel = useCallback(
        async (asset: StudioAsset, labelId: string, attached: boolean) => {
            try {
                const payload = { asset_type: asset.kind as StudioAssetKind, asset_id: asset.id }
                if (attached) {
                    await api.studio.labels.detach(labelId, payload)
                } else {
                    await api.studio.labels.attach(labelId, payload)
                }
                setItems((previous) =>
                    previous.flatMap((current) => {
                        if (current.id !== asset.id || current.kind !== asset.kind) return [current]
                        const nextIDs = attached
                            ? current.label_ids.filter((id) => id !== labelId)
                            : [...current.label_ids, labelId]
                        if (attached && labelFilter === labelId) return []
                        return [{ ...current, label_ids: nextIDs }]
                    }),
                )
                refreshLabels()
            } catch (err) {
                toast.error(err instanceof Error ? err.message : String(err))
            }
        },
        [labelFilter, refreshLabels],
    )

    const clearFilters = () => {
        setTypeFilter('all')
        setStatusFilter('all')
        setLabelFilter(null)
    }

    const filterSections: FilterRailSection[] = [
        {
            id: 'type',
            title: t('studio.assets.typeFilterLabel'),
            items: TYPE_OPTIONS.map((option) => ({
                id: option.value,
                label: t(option.labelKey),
                selected: typeFilter === option.value,
                onToggle: () => setTypeFilter(option.value),
                icon: studioFilterIcon(option.value),
            })),
        },
        {
            id: 'status',
            title: t('studio.assets.statusFilterLabel'),
            items: STATUS_OPTIONS.map((option) => ({
                id: option.value,
                label: t(option.labelKey),
                selected: statusFilter === option.value,
                onToggle: () => setStatusFilter(option.value),
            })),
        },
        ...(labels.length > 0
            ? [
                  {
                      id: 'labels',
                      title: t('studio.labels.filterLabel'),
                      items: labels.map((label) => ({
                          id: label.id,
                          label: label.name,
                          selected: labelFilter === label.id,
                          onToggle: () => setLabelFilter(labelFilter === label.id ? null : label.id),
                          count: label.count,
                          color: label.color,
                      })),
                  },
              ]
            : []),
    ]

    return (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="space-y-5">
                <PageHeader
                    title={t('studio.assets.title')}
                    count={`${items.length}${items.length !== total ? ` / ${total}` : ''} ${
                        zh ? '个创作' : total === 1 ? 'creation' : 'creations'
                    }`}
                    description={t('studio.assets.subtitle')}
                    action={<CreateMenu />}
                />

                <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
                    <aside className="sticky top-4 hidden self-start lg:block">
                        <FilterRail
                            title={zh ? '筛选' : 'Filters'}
                            activeCount={activeFilterCount}
                            sections={filterSections}
                            clearLabel={zh ? '清除' : 'Clear'}
                            onClear={clearFilters}
                        />
                        <LabelManagerMenu labels={labels} onCreate={createLabel} onDelete={deleteLabel} t={t} />
                    </aside>

                    <main className="min-w-0 space-y-4">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <div className="relative min-w-[180px] flex-1">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    aria-label={t('studio.assets.searchLabel')}
                                    placeholder={t('studio.assets.searchPlaceholder')}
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
                        </div>

                        {filtersOpen && (
                            <div className="space-y-4 rounded-xl border border-black/[0.08] bg-white p-3 lg:hidden">
                                <FilterRail
                                    title={zh ? '筛选' : 'Filters'}
                                    activeCount={activeFilterCount}
                                    sections={filterSections}
                                    clearLabel={zh ? '清除' : 'Clear'}
                                    onClear={clearFilters}
                                />
                                <LabelManagerMenu labels={labels} onCreate={createLabel} onDelete={deleteLabel} t={t} />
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
                                title={t('studio.assets.errorTitle')}
                                description={t('studio.assets.errorDescription', { message: error })}
                                action={<Button size="sm" onClick={retry}>{t('common.retry')}</Button>}
                            />
                        ) : items.length === 0 ? (
                            <EmptyState
                                icon={<LayoutGrid className="h-10 w-10" />}
                                title={t(hasFilters ? 'studio.assets.emptyFilteredTitle' : 'studio.assets.emptyTitle')}
                                description={t(hasFilters ? 'studio.assets.emptyFilteredDescription' : 'studio.assets.emptyDescription')}
                                action={!hasFilters ? <CreateMenu /> : undefined}
                            />
                        ) : (
                            <div className="space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-500">
                                    <span>{t('studio.assets.showing', { count: items.length, total })}</span>
                                    {error ? (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-destructive/20 bg-destructive/5 px-2.5 py-1 text-xs text-destructive">
                                            <AlertCircle className="h-3.5 w-3.5" />
                                            {error}
                                        </span>
                                    ) : null}
                                </div>

                                <AssetGrid className="2xl:grid-cols-4">
                                    {items.map((asset) => (
                                        <StudioAssetCard
                                            key={`${asset.kind}-${asset.id}`}
                                            asset={asset}
                                            locale={locale}
                                            labels={labels}
                                            onOpen={() => openAsset(asset)}
                                            onToggleLabel={(labelId, attached) => toggleAssetLabel(asset, labelId, attached)}
                                        />
                                    ))}
                                </AssetGrid>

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
            </div>
        </div>
    )
}

function CreateMenu() {
    const router = useRouter()
    const { t } = useI18n()
    const createOptions = STUDIO_ASSET_RUNTIMES
        .filter((runtime) => runtime.create)
        .sort((a, b) => (a.create?.order ?? a.order) - (b.create?.order ?? b.order))

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                    <Plus className="h-3.5 w-3.5" />
                    {t('studio.assets.new')}
                    <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuLabel>{t('studio.assets.newMenuLabel')}</DropdownMenuLabel>
                {createOptions.map((runtime) => {
                    const create = runtime.create
                    if (!create) return null
                    const Icon = getLucideIcon(create.iconName ?? runtime.iconName, LayoutGrid)

                    return (
                        <DropdownMenuItem key={runtime.kind} onSelect={() => router.push(create.href)}>
                            <Icon className="mr-2 h-4 w-4" />
                            {t(create.labelKey)}
                        </DropdownMenuItem>
                    )
                })}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

function StudioAssetCard({
    asset,
    locale,
    labels,
    onOpen,
    onToggleLabel,
}: {
    asset: StudioAsset
    locale: Locale
    labels: StudioLabel[]
    onOpen: () => void
    onToggleLabel: (labelId: string, attached: boolean) => void
}) {
    const { t } = useI18n()
    const title = asset.title.trim() || t('studio.assets.untitled')
    const runtime = getStudioAssetRuntime(asset.kind)
    const Icon = getLucideIcon(runtime?.iconName, LayoutGrid)
    const relative = formatRelativeTime(asset.updated_at, locale)
    const attached = new Set(asset.label_ids)
    const cardLabels = labels.filter((label) => attached.has(label.id))
    const tags = studioTags(asset, cardLabels, t, runtime)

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
            aria-label={t('studio.assets.openAsset', { title })}
            className="h-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-black/[0.12]"
        >
            <AssetCard
                title={title}
                titleText={title}
                description={asset.has_unpublished_changes ? t('studio.assets.hasUnpublishedChanges') : undefined}
                emptyDescription={runtime?.emptyDescription?.(asset, t) ?? t(`studio.assets.kind.${asset.kind}`)}
                typeLabel={runtime ? t(runtime.kindLabelKey) : t(`studio.assets.kind.${asset.kind}`)}
                typeIcon={<Icon className="h-3.5 w-3.5" />}
                typeIconClassName={runtime?.iconClassName ?? 'border-neutral-100 bg-neutral-50 text-neutral-700'}
                updatedLabel={relative ? t('studio.assets.updatedRelative', { time: relative }) : t('studio.assets.updatedUnknown')}
                updatedTitle={asset.updated_at}
                tags={tags}
                footer={
                    <>
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                            <Clock className="h-3 w-3" />
                            {relative ? t('studio.assets.updatedRelative', { time: relative }) : t('studio.assets.updatedUnknown')}
                        </span>
                        <span className="ml-auto" onClick={(event) => event.stopPropagation()}>
                            <LabelAssignMenu
                                labels={labels}
                                attached={attached}
                                onToggle={onToggleLabel}
                                t={t}
                            />
                        </span>
                    </>
                }
            />
        </div>
    )
}

function studioTags(
    asset: StudioAsset,
    labels: StudioLabel[],
    t: (key: string, vars?: Record<string, string | number>) => string,
    runtime?: StudioAssetRuntimeContribution,
): AssetCardTag[] {
    const tags: AssetCardTag[] =
        runtime?.tags?.(asset, t).map((tag) => ({
            ...tag,
            style: tag.style as CSSProperties | undefined,
        })) ?? []
    tags.push({
        key: 'status',
        label: t(`studio.assets.status.${asset.status}`),
        variant: 'neutral',
        className:
            asset.status === 'published'
                ? 'border-emerald-100 bg-emerald-50 text-emerald-700'
                : 'border-black/[0.06] bg-neutral-50 text-neutral-600',
    })
    if (asset.has_unpublished_changes) {
        tags.push({
            key: 'changes',
            label: t('studio.assets.hasUnpublishedChanges'),
            variant: 'neutral',
            className: 'border-rose-100 bg-rose-50 text-rose-700',
        })
    }
    for (const label of labels) {
        tags.push({
            key: label.id,
            label: label.name,
            variant: 'neutral',
            style: labelChipStyle(label.color),
        })
    }
    return tags
}

function studioFilterIcon(value: StudioAssetTypeFilter) {
    if (value === 'all') return undefined
    const runtime = getStudioAssetRuntime(value)
    if (!runtime) return undefined
    const Icon = getLucideIcon(runtime.iconName, LayoutGrid)
    return <Icon className="h-3.5 w-3.5" />
}

function labelChipStyle(color?: string): CSSProperties {
    if (color) return { backgroundColor: color, borderColor: 'transparent', color: '#fff' }
    return {}
}

function LabelAssignMenu({
    labels,
    attached,
    onToggle,
    t,
}: {
    labels: StudioLabel[]
    attached: Set<string>
    onToggle: (labelId: string, attached: boolean) => void
    t: (key: string, vars?: Record<string, string | number>) => string
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-label={t('studio.labels.assign')}
                    className="inline-flex items-center gap-1 rounded-md border border-black/[0.08] px-1.5 py-0.5 text-[11px] text-neutral-500 transition-colors hover:bg-neutral-50 hover:text-neutral-950"
                >
                    <TagIcon className="h-3 w-3" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>{t('studio.labels.assignTitle')}</DropdownMenuLabel>
                {labels.length === 0 ? (
                    <div className="px-2 py-2 text-xs text-neutral-500">{t('studio.labels.noneToAssign')}</div>
                ) : (
                    labels.map((label) => {
                        const isOn = attached.has(label.id)
                        return (
                            <DropdownMenuItem
                                key={label.id}
                                onSelect={(event) => {
                                    event.preventDefault()
                                    onToggle(label.id, isOn)
                                }}
                                className="flex items-center gap-2"
                            >
                                <span
                                    className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm border"
                                    style={isOn ? labelChipStyle(label.color) : undefined}
                                >
                                    {isOn ? <Check className="h-3 w-3" /> : null}
                                </span>
                                <span className="truncate">{label.name}</span>
                            </DropdownMenuItem>
                        )
                    })
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

function LabelManagerMenu({
    labels,
    onCreate,
    onDelete,
    t,
}: {
    labels: StudioLabel[]
    onCreate: (name: string) => void
    onDelete: (label: StudioLabel) => void
    t: (key: string, vars?: Record<string, string | number>) => string
}) {
    const [draft, setDraft] = useState('')

    const submit = () => {
        const name = draft.trim()
        if (!name) return
        onCreate(name)
        setDraft('')
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className="mt-4 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-full border border-black/[0.08] text-[12px] font-medium text-neutral-600 transition-colors hover:border-black/15 hover:bg-neutral-50 hover:text-neutral-950"
                >
                    <Settings2 className="h-3.5 w-3.5" />
                    {t('studio.labels.manage')}
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60">
                <DropdownMenuLabel>{t('studio.labels.manageTitle')}</DropdownMenuLabel>
                <div className="flex items-center gap-1.5 px-2 py-1.5" onClick={(event) => event.stopPropagation()}>
                    <input
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                                event.preventDefault()
                                submit()
                            }
                        }}
                        placeholder={t('studio.labels.namePlaceholder')}
                        className="h-8 flex-1 rounded-md border border-black/[0.08] bg-white px-2 text-xs outline-none focus:border-black/20 focus:ring-1 focus:ring-black/[0.08]"
                    />
                    <button
                        type="button"
                        onClick={submit}
                        className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-2 text-xs font-medium text-primary-foreground"
                    >
                        <Plus className="h-3 w-3" />
                        {t('studio.labels.add')}
                    </button>
                </div>
                {labels.length === 0 ? (
                    <div className="px-2 py-2 text-xs text-neutral-500">{t('studio.labels.empty')}</div>
                ) : (
                    <div className="max-h-56 overflow-y-auto py-1">
                        {labels.map((label) => (
                            <div
                                key={label.id}
                                className="flex items-center gap-2 px-2 py-1 text-xs"
                                onClick={(event) => event.stopPropagation()}
                            >
                                <span className="flex-1 truncate">{label.name}</span>
                                <span className="text-neutral-500">{t('studio.labels.count', { count: label.count })}</span>
                                <button
                                    type="button"
                                    onClick={() => onDelete(label)}
                                    aria-label="delete"
                                    className="rounded p-1 text-neutral-500 hover:text-destructive"
                                >
                                    <Trash2 className="h-3 w-3" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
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
