'use client'

import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import {
    api,
    hasMarketAssetAction,
    type MarketAsset,
    type MarketAssetSort,
    type MarketAssetTypeFilter,
} from '@/lib/api'
import { useI18n, type Locale } from '@/lib/i18n'
import { getMarketAssetRuntime } from '@/platform/modules/runtime-registry'
import type { MarketBorrowTarget } from '@/platform/modules/runtime-types'
import { MARKET_ASSET_TYPES, PAGE_SIZE, TYPE_OPTIONS, VALID_TYPE_FILTERS, marketAssetTypeContribution, uniqueOptions } from './market-model'
import { SORT_OPTIONS } from './market-icons'

/** 分节浏览时每节最多展示的资产数（3/4 列 grid 下正好两行）。 */
const SECTION_SIZE = 8

/** 市场首页（无筛选）按类型分节浏览的一节。 */
export interface MarketSection {
    kind: MarketAssetTypeFilter
    labelKey: string
    total: number
    items: MarketAsset[]
}

export interface MarketAssetsState {
    zh: boolean
    locale: Locale
    t: (key: string, vars?: Record<string, string>) => string
    /** 市场首页模式：type=all 且无搜索/引擎/标签筛选 → 按类型分节浏览。 */
    browseMode: boolean
    sections: MarketSection[]
    typeFilter: MarketAssetTypeFilter
    setTypeFilter: (value: MarketAssetTypeFilter) => void
    engineFilter: string
    setEngineFilter: (value: string) => void
    tagFilter: string
    setTagFilter: (value: string) => void
    sort: MarketAssetSort
    setSort: (value: MarketAssetSort) => void
    search: string
    setSearch: (value: string) => void
    items: MarketAsset[]
    total: number
    page: number
    setPage: (value: number) => void
    loading: boolean
    error: string | null
    totalPages: number
    hasFilters: boolean
    activeFilterCount: number
    showEngineFilter: boolean
    engineOptions: string[]
    tagLabelKey: string
    currentSort: (typeof SORT_OPTIONS)[number]
    retry: () => void
    openAsset: (asset: MarketAsset) => void
    handleFork: (asset: MarketAsset) => Promise<void>
    handleBorrow: (asset: MarketAsset) => void
    forkingId: string | null
    quickLook: MarketAsset | null
    setQuickLook: Dispatch<SetStateAction<MarketAsset | null>>
    borrowTarget: MarketBorrowTarget | null
    setBorrowTarget: Dispatch<SetStateAction<MarketBorrowTarget | null>>
}

export function useMarketAssets(): MarketAssetsState {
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
    const [borrowTarget, setBorrowTarget] = useState<MarketBorrowTarget | null>(null)
    const [quickLook, setQuickLook] = useState<MarketAsset | null>(null)

    const selectedTypeContribution = marketAssetTypeContribution(typeFilter)
    const engineOptions = useMemo(
        () =>
            uniqueOptions(
                typeFilter === 'all'
                    ? MARKET_ASSET_TYPES.flatMap((assetType) => assetType.engineOptions ?? [])
                    : selectedTypeContribution?.engineOptions ?? [],
            ),
        [selectedTypeContribution?.engineOptions, typeFilter],
    )
    const showEngineFilter = engineOptions.length > 0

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

    // 市场首页模式：type=all 且无任何筛选 → 按类型分节浏览（每类并行拉一节，空类型隐藏）。
    const browseMode =
        typeFilter === 'all' && !debouncedSearch && !engineFilter && !tagFilter.trim()
    const [sections, setSections] = useState<MarketSection[]>([])

    useEffect(() => {
        let cancelled = false
        setLoading(true)
        setError(null)

        if (browseMode) {
            Promise.all(
                MARKET_ASSET_TYPES.map((assetType) =>
                    api.market
                        .listAssets({ type: assetType.assetType, sort, page: 1, page_size: SECTION_SIZE })
                        .then((res) => ({
                            kind: assetType.assetType as MarketAssetTypeFilter,
                            labelKey: assetType.labelKey,
                            total: typeof res.total === 'number' ? res.total : 0,
                            items: Array.isArray(res.items) ? res.items : [],
                        })),
                ),
            )
                .then((all) => {
                    if (cancelled) return
                    const nonEmpty = all.filter((section) => section.items.length > 0)
                    setSections(nonEmpty)
                    setItems(nonEmpty.flatMap((section) => section.items))
                    setTotal(all.reduce((sum, section) => sum + section.total, 0))
                })
                .catch((err) => {
                    if (cancelled) return
                    setError(err instanceof Error ? err.message : String(err))
                    setSections([])
                    setItems([])
                    setTotal(0)
                })
                .finally(() => {
                    if (!cancelled) setLoading(false)
                })
            return () => {
                cancelled = true
            }
        }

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
    }, [browseMode, typeFilter, debouncedSearch, engineFilter, tagFilter, sort, page, revision])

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
            if (!hasMarketAssetAction(asset, 'fork')) return
            const runtime = getMarketAssetRuntime(asset.kind)
            if (!runtime?.fork) return

            setForkingId(asset.id)
            try {
                await runtime.fork(asset)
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
        if (!hasMarketAssetAction(asset, 'borrow')) return
        const runtime = getMarketAssetRuntime(asset.kind)
        const target = runtime?.borrow?.(asset, { t }) ?? null
        if (!target) return

        setQuickLook(null)
        setBorrowTarget(target)
    }, [t])

    const currentSort = SORT_OPTIONS.find((option) => option.value === sort) || SORT_OPTIONS[0]

    return {
        zh,
        locale,
        t,
        browseMode,
        sections,
        typeFilter,
        setTypeFilter,
        engineFilter,
        setEngineFilter,
        tagFilter,
        setTagFilter,
        sort,
        setSort,
        search,
        setSearch,
        items,
        total,
        page,
        setPage,
        loading,
        error,
        totalPages,
        hasFilters,
        activeFilterCount,
        showEngineFilter,
        engineOptions,
        tagLabelKey,
        currentSort,
        retry,
        openAsset,
        handleFork,
        handleBorrow,
        forkingId,
        quickLook,
        setQuickLook,
        borrowTarget,
        setBorrowTarget,
    }
}
