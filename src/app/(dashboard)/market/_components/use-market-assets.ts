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
import type { FilterRailSection } from '@/components/hf/FilterRail'
import { getMarketAssetRuntime } from '@/platform/modules/runtime-registry'
import type { MarketBorrowTarget } from '@/platform/modules/runtime-types'
import { MARKET_ASSET_TYPES, PAGE_SIZE, TYPE_OPTIONS, VALID_TYPE_FILTERS, marketAssetTypeContribution, uniqueOptions } from './market-model'
import { SORT_OPTIONS } from './market-icons'

export interface MarketAssetsState {
    zh: boolean
    locale: Locale
    t: (key: string, vars?: Record<string, string>) => string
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
    filterSections: FilterRailSection[]
    currentSort: (typeof SORT_OPTIONS)[number]
    clearFacetFilters: () => void
    retry: () => void
    openAsset: (asset: MarketAsset) => void
    handleFork: (asset: MarketAsset) => Promise<void>
    handleBorrow: (asset: MarketAsset) => void
    forkingId: string | null
    quickLook: MarketAsset | null
    setQuickLook: Dispatch<SetStateAction<MarketAsset | null>>
    borrowTarget: MarketBorrowTarget | null
    setBorrowTarget: Dispatch<SetStateAction<MarketBorrowTarget | null>>
    filtersOpen: boolean
    setFiltersOpen: Dispatch<SetStateAction<boolean>>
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
    const [filtersOpen, setFiltersOpen] = useState(false)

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
        engineOptions,
        engineFilter,
        setEngineFilter,
    })

    return {
        zh,
        locale,
        t,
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
        filterSections,
        currentSort,
        clearFacetFilters,
        retry,
        openAsset,
        handleFork,
        handleBorrow,
        forkingId,
        quickLook,
        setQuickLook,
        borrowTarget,
        setBorrowTarget,
        filtersOpen,
        setFiltersOpen,
    }
}

function buildFilterSections({
    t,
    typeFilter,
    setTypeFilter,
    showEngineFilter,
    engineOptions,
    engineFilter,
    setEngineFilter,
}: {
    t: (key: string, vars?: Record<string, string>) => string
    typeFilter: MarketAssetTypeFilter
    setTypeFilter: (value: MarketAssetTypeFilter) => void
    showEngineFilter: boolean
    engineOptions: string[]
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
                          ...engineOptions.map((engine) => ({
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
