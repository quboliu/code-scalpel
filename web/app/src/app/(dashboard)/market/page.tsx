'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
    AlertCircle,
    ChevronLeft,
    ChevronRight,
    LayoutGrid,
    Search,
} from 'lucide-react'
import { toast } from 'sonner'
import {
    api,
    type MarketAsset,
    type MarketAssetSort,
    type MarketAssetTypeFilter,
} from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { BorrowParadigmDialog } from '@/components/diagram-paradigm/BorrowParadigmDialog'
import { DiagramCard } from '@/app/(dashboard)/workbench/draw/components/library/DiagramCard'
import {
    MarketCodesetCard,
    MarketDocCard,
    MarketParadigmCard,
    MarketSkillCard,
    toDiagramSetRow,
} from '@/components/market/MarketTypeCards'
import { MarketQuickLook } from '@/components/market/MarketQuickLook'

const PAGE_SIZE = 24

const TYPE_OPTIONS: Array<{ value: MarketAssetTypeFilter; labelKey: string }> = [
    { value: 'all', labelKey: 'market.assets.type.all' },
    { value: 'codeset', labelKey: 'market.assets.type.codeset' },
    { value: 'diagram', labelKey: 'market.assets.type.diagram' },
    { value: 'doc', labelKey: 'market.assets.type.doc' },
    { value: 'skill', labelKey: 'market.assets.type.skill' },
    { value: 'diagram_paradigm', labelKey: 'market.assets.type.diagram_paradigm' },
]

const VALID_TYPE_FILTERS: MarketAssetTypeFilter[] = [
    'all',
    'codeset',
    'diagram',
    'doc',
    'skill',
    'diagram_paradigm',
]

// engine 下拉复用 /diagram-sets 的引擎集合（diagram / diagram_paradigm 适用）。
const ENGINE_OPTIONS = ['mermaid', 'plantuml', 'graphviz', 'd2', 'markmap', 'excalidraw', 'drawio']

const SORT_OPTIONS: Array<{ value: MarketAssetSort; labelKey: string }> = [
    { value: 'updated_at', labelKey: 'market.assets.sort.updated' },
    { value: 'created_at', labelKey: 'market.assets.sort.created' },
    { value: 'name', labelKey: 'market.assets.sort.name' },
]

export default function MarketPage() {
    const searchParams = useSearchParams()
    const { t } = useI18n()
    // 支持从 /diagram-sets 等页面带 ?type=diagram 深链直达对应分类。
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

    // engine 下拉仅对 diagram / diagram_paradigm（或全部）有意义。
    const showEngineFilter =
        typeFilter === 'all' || typeFilter === 'diagram' || typeFilter === 'diagram_paradigm'

    // tag/category 输入的语义标签随类型变化（diagram/doc=tag、skill=category、codeset=语言）。
    const tagLabelKey = useMemo(() => {
        switch (typeFilter) {
            case 'skill':
                return 'market.assets.facet.category'
            case 'codeset':
                return 'market.assets.facet.language'
            default:
                return 'market.assets.facet.tag'
        }
    }, [typeFilter])

    // Debounce search input
    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300)
        return () => window.clearTimeout(timer)
    }, [search])

    // 切换类型时清掉不再适用的 engine 过滤，避免「doc + engine=mermaid」空结果误导。
    useEffect(() => {
        if (!showEngineFilter && engineFilter) setEngineFilter('')
    }, [showEngineFilter, engineFilter])

    // Fetch whenever filters / page change.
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

    // 任一筛选条件变化都回到第 1 页（避免停留在越界页码空结果）。
    useEffect(() => {
        setPage(1)
    }, [typeFilter, debouncedSearch, engineFilter, tagFilter, sort])

    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
    const hasFilters =
        typeFilter !== 'all' ||
        search.trim().length > 0 ||
        engineFilter.length > 0 ||
        tagFilter.trim().length > 0

    const openAsset = useCallback((asset: MarketAsset) => setQuickLook(asset), [])
    const retry = useCallback(() => setRevision((v) => v + 1), [])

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

    return (
        <div className="flex min-h-[calc(100vh-4rem)] flex-col bg-background text-foreground">
            <header className="border-b border-border bg-background px-4 py-4 sm:px-6 lg:px-8">
                <div className="min-w-0">
                    <h1 className="text-xl font-semibold tracking-normal text-foreground">
                        {t('market.assets.title')}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">{t('market.assets.subtitle')}</p>
                </div>

                <div className="mt-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:flex-wrap">
                    <SegmentedFilter
                        label={t('market.assets.typeFilterLabel')}
                        options={TYPE_OPTIONS}
                        value={typeFilter}
                        onChange={setTypeFilter}
                        t={t}
                    />

                    <div className="relative min-w-[200px] flex-1 xl:max-w-xs">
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

                    {showEngineFilter ? (
                        <Select
                            aria-label={t('market.assets.engineFilterLabel')}
                            value={engineFilter}
                            onChange={(e) => setEngineFilter(e.target.value)}
                            className="h-10 w-auto min-w-[140px]"
                        >
                            <option value="">{t('market.assets.engineAll')}</option>
                            {ENGINE_OPTIONS.map((e) => (
                                <option key={e} value={e}>
                                    {e}
                                </option>
                            ))}
                        </Select>
                    ) : null}

                    <input
                        type="text"
                        value={tagFilter}
                        onChange={(e) => setTagFilter(e.target.value)}
                        aria-label={t(tagLabelKey)}
                        placeholder={t(tagLabelKey)}
                        className="h-10 min-w-[140px] rounded-md border border-input bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:ring-2 focus:ring-ring/30"
                    />

                    <Select
                        aria-label={t('market.assets.sortLabel')}
                        value={sort}
                        onChange={(e) => setSort(e.target.value as MarketAssetSort)}
                        className="h-10 w-auto min-w-[120px]"
                    >
                        {SORT_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                                {t(o.labelKey)}
                            </option>
                        ))}
                    </Select>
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
                        action={<Button onClick={retry}>{t('market.assets.retry')}</Button>}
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
                                <AssetCard key={`${asset.kind}-${asset.id}`} asset={asset} onOpen={() => openAsset(asset)} t={t} />
                            ))}
                        </div>

                        {totalPages > 1 ? (
                            <Pagination page={page} totalPages={totalPages} onChange={setPage} t={t} />
                        ) : null}
                    </div>
                )}
            </main>

            <MarketQuickLook
                asset={quickLook}
                open={quickLook !== null}
                onOpenChange={(v) => {
                    if (!v) setQuickLook(null)
                }}
                onFork={handleFork}
                onBorrow={handleBorrow}
                isForking={quickLook ? forkingId === quickLook.id : false}
                t={t}
            />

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

/** 按 kind 分发到对应类型卡。diagram 复用 DiagramCard（缩略图三级降级）。 */
function AssetCard({
    asset,
    onOpen,
    t,
}: {
    asset: MarketAsset
    onOpen: () => void
    t: (key: string, vars?: Record<string, string>) => string
}) {
    switch (asset.kind) {
        case 'diagram':
            return (
                <div className="cursor-pointer" onClick={onOpen}>
                    <DiagramCard diagram={toDiagramSetRow(asset)} onEdit={onOpen} />
                </div>
            )
        case 'doc':
            return <MarketDocCard asset={asset} onOpen={onOpen} t={t} />
        case 'skill':
            return <MarketSkillCard asset={asset} onOpen={onOpen} t={t} />
        case 'codeset':
            return <MarketCodesetCard asset={asset} onOpen={onOpen} t={t} />
        case 'diagram_paradigm':
            return <MarketParadigmCard asset={asset} onOpen={onOpen} t={t} />
        default:
            return null
    }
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
            <span className="px-2 text-sm text-muted-foreground">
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
                <Skeleton key={i} className="h-[148px] rounded-xl" />
            ))}
        </div>
    )
}
