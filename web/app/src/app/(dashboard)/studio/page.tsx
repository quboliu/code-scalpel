'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import {
    AlertCircle,
    Check,
    ChevronDown,
    Clock,
    FileText,
    LayoutGrid,
    Network,
    Plus,
    Search,
    Settings2,
    Tag,
    Trash2,
    X,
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
    // Bucket（草稿盘）默认聚焦未发布草稿；用户可切到 published/all。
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
    // S7 labels
    const [labels, setLabels] = useState<StudioLabel[]>([])
    const [labelFilter, setLabelFilter] = useState<string | null>(null)
    const [labelsRev, setLabelsRev] = useState(0)

    const refreshLabels = useCallback(() => setLabelsRev((v) => v + 1), [])

    useEffect(() => {
        let cancelled = false
        api.studio.labels
            .list()
            .then((res) => {
                if (cancelled) return
                const next = Array.isArray(res.labels) ? res.labels : []
                setLabels(next)
                // 若当前筛选的标签已被删除，复位筛选。
                setLabelFilter((cur) => (cur && !next.some((l) => l.id === cur) ? null : cur))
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
    const hasMore = items.length < total

    const openAsset = useCallback(
        (asset: StudioAsset) => {
            if (asset.kind === 'diagram') {
                router.push(`/workbench/draw#load-diagram=${encodeURIComponent(asset.id)}`)
                return
            }

            router.push(`/workbench/doc?doc=${encodeURIComponent(asset.id)}`)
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

            setItems((prev) => [...prev, ...(Array.isArray(res.items) ? res.items : [])])
            setTotal(typeof res.total === 'number' ? res.total : total)
            setPage(typeof res.page === 'number' ? res.page : nextPage)
        } catch (err) {
            setError(err instanceof Error ? err.message : String(err))
        } finally {
            setLoadingMore(false)
        }
    }, [debouncedSearch, hasMore, labelFilter, loadingMore, page, statusFilter, total, typeFilter])

    const retry = useCallback(() => setRevision((value) => value + 1), [])

    // S7 label CRUD + per-asset membership.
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
                // 卡片上的该标签随之失效。
                setItems((prev) =>
                    prev.map((a) => ({ ...a, label_ids: a.label_ids.filter((id) => id !== label.id) })),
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
                // 本地更新该卡片的 label_ids；若正按该标签筛选且卸载，则从列表移除。
                setItems((prev) =>
                    prev.flatMap((a) => {
                        if (a.id !== asset.id || a.kind !== asset.kind) return [a]
                        const nextIDs = attached
                            ? a.label_ids.filter((id) => id !== labelId)
                            : [...a.label_ids, labelId]
                        if (attached && labelFilter === labelId) return []
                        return [{ ...a, label_ids: nextIDs }]
                    }),
                )
                refreshLabels()
            } catch (err) {
                toast.error(err instanceof Error ? err.message : String(err))
            }
        },
        [labelFilter, refreshLabels],
    )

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

                <LabelBar
                    labels={labels}
                    active={labelFilter}
                    onSelect={setLabelFilter}
                    onCreate={createLabel}
                    onDelete={deleteLabel}
                    t={t}
                />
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
                                    labels={labels}
                                    onOpen={() => openAsset(asset)}
                                    onToggleLabel={(labelId, attached) => toggleAssetLabel(asset, labelId, attached)}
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
    const isDiagram = asset.kind === 'diagram'
    const relative = formatRelativeTime(asset.updated_at, locale)
    const statusVariant = asset.status === 'published' ? 'success' : 'secondary'
    const attached = new Set(asset.label_ids)
    const cardLabels = labels.filter((l) => attached.has(l.id))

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
            aria-label={t('studio.assets.openAsset', { title })}
            className="group relative flex min-h-[176px] cursor-pointer flex-col rounded-xl border border-border/60 bg-card p-4 text-left shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.10)] focus:outline-none focus:ring-2 focus:ring-ring/40"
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
                {cardLabels.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                        {cardLabels.map((l) => (
                            <span
                                key={l.id}
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                                style={labelChipStyle(l.color)}
                            >
                                <Tag className="h-2.5 w-2.5" />
                                {l.name}
                            </span>
                        ))}
                    </div>
                ) : null}
            </div>

            <div className="mt-4 flex items-center gap-1.5 border-t border-border/40 pt-3 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5" />
                <span>{relative ? t('studio.assets.updatedRelative', { time: relative }) : t('studio.assets.updatedUnknown')}</span>
                <div className="ml-auto" onClick={(e) => e.stopPropagation()}>
                    <LabelAssignMenu
                        labels={labels}
                        attached={attached}
                        onToggle={onToggleLabel}
                        t={t}
                    />
                </div>
            </div>
        </div>
    )
}

function labelChipStyle(color?: string): React.CSSProperties {
    if (color) return { backgroundColor: color, color: '#fff' }
    return { backgroundColor: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }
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
                    className="inline-flex items-center gap-1 rounded-md border border-border/60 px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
                >
                    <Tag className="h-3 w-3" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>{t('studio.labels.assignTitle')}</DropdownMenuLabel>
                {labels.length === 0 ? (
                    <div className="px-2 py-2 text-xs text-muted-foreground">{t('studio.labels.noneToAssign')}</div>
                ) : (
                    labels.map((l) => {
                        const isOn = attached.has(l.id)
                        return (
                            <DropdownMenuItem
                                key={l.id}
                                onSelect={(e) => {
                                    e.preventDefault()
                                    onToggle(l.id, isOn)
                                }}
                                className="flex items-center gap-2"
                            >
                                <span
                                    className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm border"
                                    style={isOn ? labelChipStyle(l.color) : undefined}
                                >
                                    {isOn ? <Check className="h-3 w-3" /> : null}
                                </span>
                                <span className="truncate">{l.name}</span>
                            </DropdownMenuItem>
                        )
                    })
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

function LabelBar({
    labels,
    active,
    onSelect,
    onCreate,
    onDelete,
    t,
}: {
    labels: StudioLabel[]
    active: string | null
    onSelect: (id: string | null) => void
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
        <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Tag className="h-3 w-3" />
                {t('studio.labels.filterLabel')}
            </span>
            <button
                type="button"
                onClick={() => onSelect(null)}
                className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                    active === null ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
                )}
            >
                {t('studio.labels.all')}
            </button>
            {labels.map((l) => (
                <button
                    key={l.id}
                    type="button"
                    onClick={() => onSelect(active === l.id ? null : l.id)}
                    className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                        active === l.id ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground',
                    )}
                >
                    {l.name}
                    <span className="opacity-60">{l.count}</span>
                </button>
            ))}

            {/* 管理标签：新建 + 删除 */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className="ml-1 inline-flex items-center gap-1 rounded-full border border-border/60 px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                    >
                        <Settings2 className="h-3 w-3" />
                        {t('studio.labels.manage')}
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-60">
                    <DropdownMenuLabel>{t('studio.labels.manageTitle')}</DropdownMenuLabel>
                    <div className="flex items-center gap-1.5 px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
                        <input
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault()
                                    submit()
                                }
                            }}
                            placeholder={t('studio.labels.namePlaceholder')}
                            className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-ring/40"
                        />
                        <button
                            type="button"
                            onClick={submit}
                            className="inline-flex h-8 items-center gap-1 rounded-md bg-foreground px-2 text-xs font-medium text-background"
                        >
                            <Plus className="h-3 w-3" />
                            {t('studio.labels.add')}
                        </button>
                    </div>
                    {labels.length === 0 ? (
                        <div className="px-2 py-2 text-xs text-muted-foreground">{t('studio.labels.empty')}</div>
                    ) : (
                        <div className="max-h-56 overflow-y-auto py-1">
                            {labels.map((l) => (
                                <div
                                    key={l.id}
                                    className="flex items-center gap-2 px-2 py-1 text-xs"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <span className="flex-1 truncate">{l.name}</span>
                                    <span className="text-muted-foreground">{t('studio.labels.count', { count: l.count })}</span>
                                    <button
                                        type="button"
                                        onClick={() => onDelete(l)}
                                        aria-label="delete"
                                        className="rounded p-1 text-muted-foreground hover:text-destructive"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>

            {active !== null ? (
                <button
                    type="button"
                    onClick={() => onSelect(null)}
                    className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                >
                    <X className="h-3 w-3" />
                </button>
            ) : null}
        </div>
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
