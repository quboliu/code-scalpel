'use client'

import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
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
import { MARKET_ASSET_TYPES, PAGE_SIZE, VALID_TYPE_FILTERS, marketAssetTypeContribution, uniqueOptions } from './market-model'
import { SORT_OPTIONS } from './market-icons'

/* T8-H/P17（仅桌面）：URL（?type/?q/?page/?sort）是筛选状态唯一真源，派生时校验、
   无效值确定回退并幂等清参；browse 分节用 allSettled 容忍部分失败；
   筛选模式桌面替换式分页。 */

/** 分节浏览时每节最多展示的资产数（3/4 列 grid 下正好两行）。 */
const SECTION_SIZE = 8

const DEFAULT_SORT: MarketAssetSort = 'updated_at'
const VALID_SORTS = SORT_OPTIONS.map((option) => option.value) as string[]

/** 市场首页（无筛选）按类型分节浏览的一节。 */
export interface MarketSection {
    kind: MarketAssetTypeFilter
    labelKey: string
    total: number
    items: MarketAsset[]
}

/** browse 模式加载失败的分区（部分失败胶囊行按此渲染逐项重试）。 */
export interface MarketFailedSection {
    kind: MarketAssetTypeFilter
    labelKey: string
    message: string
}

export interface MarketAssetsState {
    zh: boolean
    locale: Locale
    t: (key: string, vars?: Record<string, string>) => string
    /** 市场首页模式：type=all 且无搜索/引擎/标签筛选 → 按类型分节浏览。 */
    browseMode: boolean
    sections: MarketSection[]
    failedSections: MarketFailedSection[]
    retryingKind: MarketAssetTypeFilter | null
    retrySection: (kind: MarketAssetTypeFilter) => void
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
    clearFilters: () => void
    showEngineFilter: boolean
    engineOptions: string[]
    tagLabelKey: string
    currentSort: (typeof SORT_OPTIONS)[number]
    retry: () => void
    openAsset: (asset: MarketAsset) => void
    handleFork: (asset: MarketAsset) => Promise<void>
    forkingId: string | null
    quickLook: MarketAsset | null
    setQuickLook: Dispatch<SetStateAction<MarketAsset | null>>
}

function errorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err)
}

export function useMarketAssets(): MarketAssetsState {
    const searchParams = useSearchParams()
    const router = useRouter()
    const pathname = usePathname()
    const { t, locale } = useI18n()
    const zh = locale === 'zh'

    // ---- URL 派生（唯一真源）：无效值只在内存回退显示，由清参 effect 幂等纠正 URL。
    const url = useMemo(() => {
        const rawType = searchParams.get('type')
        const typeValid = rawType !== null && (VALID_TYPE_FILTERS as string[]).includes(rawType) && rawType !== 'all'
        const type: MarketAssetTypeFilter = typeValid ? (rawType as MarketAssetTypeFilter) : 'all'

        const rawSort = searchParams.get('sort')
        const sortValid = rawSort !== null && VALID_SORTS.includes(rawSort) && rawSort !== DEFAULT_SORT
        const sort: MarketAssetSort = rawSort !== null && VALID_SORTS.includes(rawSort) ? (rawSort as MarketAssetSort) : DEFAULT_SORT

        const rawPage = searchParams.get('page')
        const parsedPage = rawPage !== null ? Number.parseInt(rawPage, 10) : 1
        const pageValid = rawPage !== null && String(parsedPage) === rawPage && parsedPage >= 1
        const page = pageValid ? parsedPage : 1

        const rawQ = searchParams.get('q')
        const q = rawQ ?? ''

        // 需要清参的确定条件：非法值、默认值显式落 URL、空/未裁剪 q。
        const dirty =
            (rawType !== null && !typeValid) ||
            (rawSort !== null && !sortValid) ||
            (rawPage !== null && (!pageValid || parsedPage === 1)) ||
            (rawQ !== null && (q.trim() === '' || q !== q.trim()))

        return { type, sort, page, q, dirty }
    }, [searchParams])

    const typeFilter = url.type
    const sort = url.sort
    const page = url.page

    // 搜索框本地即时值 + 300ms 防抖稳定值；URL 只写防抖后的稳定值。
    const [search, setSearch] = useState(url.q)
    const [debouncedSearch, setDebouncedSearch] = useState(url.q.trim())
    const [engineFilter, setEngineFilterState] = useState('')
    const [tagFilter, setTagFilterState] = useState('')

    const [sections, setSections] = useState<MarketSection[]>([])
    const [failedSections, setFailedSections] = useState<MarketFailedSection[]>([])
    const [retryingKind, setRetryingKind] = useState<MarketAssetTypeFilter | null>(null)
    const [items, setItems] = useState<MarketAsset[]>([])
    const [total, setTotal] = useState(0)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [revision, setRevision] = useState(0)
    const [forkingId, setForkingId] = useState<string | null>(null)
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

    // ---- URL 写入：全部 router.replace + scroll:false，保留无关 query，未变化时跳过避免循环。
    const replaceQuery = useCallback(
        (next: { type: MarketAssetTypeFilter; q: string; sort: MarketAssetSort; page: number }) => {
            const params = new URLSearchParams(searchParams.toString())
            if (next.type !== 'all') params.set('type', next.type)
            else params.delete('type')
            if (next.q.trim()) params.set('q', next.q.trim())
            else params.delete('q')
            if (next.sort !== DEFAULT_SORT) params.set('sort', next.sort)
            else params.delete('sort')
            if (next.page > 1) params.set('page', String(next.page))
            else params.delete('page')
            const query = params.toString()
            if (query === searchParams.toString()) return
            router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
        },
        [pathname, router, searchParams],
    )

    // 无效/冗余参数清理：确定性回退（type→all、sort→默认、page→1、空 q 删除），
    // 清理后条件不再成立，幂等收敛。browse 模式 page 无意义一并清掉。
    const browseMode =
        typeFilter === 'all' && !debouncedSearch && !engineFilter && !tagFilter.trim()
    useEffect(() => {
        if (!url.dirty && !(browseMode && searchParams.get('page') !== null)) return
        replaceQuery({ type: typeFilter, q: url.q, sort, page })
    }, [url.dirty, browseMode, searchParams, replaceQuery, typeFilter, url.q, sort, page])

    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300)
        return () => window.clearTimeout(timer)
    }, [search])

    // 防抖稳定值写 URL（并重置 page）；与 URL 当前值一致时 replaceQuery 自身跳过。
    useEffect(() => {
        if (debouncedSearch === url.q.trim()) return
        replaceQuery({ type: typeFilter, q: debouncedSearch, sort, page: 1 })
    }, [debouncedSearch, url.q, replaceQuery, typeFilter, sort])

    // 外部导航（回退/前进、深链）改变 ?q 时回同步输入框。
    useEffect(() => {
        if (url.q === search && url.q.trim() === debouncedSearch) return
        setSearch(url.q)
        setDebouncedSearch(url.q.trim())
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url.q])

    useEffect(() => {
        if (!showEngineFilter && engineFilter) setEngineFilterState('')
    }, [showEngineFilter, engineFilter])

    // ---- 筛选写入：搜索/type/engine/tag/sort 改动均重置 page。
    const setTypeFilter = useCallback(
        (value: MarketAssetTypeFilter) => replaceQuery({ type: value, q: url.q, sort, page: 1 }),
        [replaceQuery, url.q, sort],
    )
    const setSort = useCallback(
        (value: MarketAssetSort) => replaceQuery({ type: typeFilter, q: url.q, sort: value, page: 1 }),
        [replaceQuery, typeFilter, url.q],
    )
    const setPage = useCallback(
        (value: number) => replaceQuery({ type: typeFilter, q: url.q, sort, page: value }),
        [replaceQuery, typeFilter, url.q, sort],
    )
    const resetPageParam = useCallback(() => {
        if (searchParams.get('page') === null) return
        replaceQuery({ type: typeFilter, q: url.q, sort, page: 1 })
    }, [searchParams, replaceQuery, typeFilter, url.q, sort])
    const setEngineFilter = useCallback(
        (value: string) => {
            setEngineFilterState(value)
            resetPageParam()
        },
        [resetPageParam],
    )
    const setTagFilter = useCallback(
        (value: string) => {
            setTagFilterState(value)
            resetPageParam()
        },
        [resetPageParam],
    )
    const clearFilters = useCallback(() => {
        setSearch('')
        setDebouncedSearch('')
        setEngineFilterState('')
        setTagFilterState('')
        replaceQuery({ type: 'all', q: '', sort, page: 1 })
    }, [replaceQuery, sort])

    // ---- 数据加载。browse：allSettled 部分失败；筛选：桌面单页替换。
    useEffect(() => {
        let cancelled = false
        setLoading(true)
        setError(null)

        if (browseMode) {
            // 部分失败容忍：成功分区照常展示，失败分区进胶囊行逐项重试；全失败才走全页错误。
            Promise.allSettled(
                MARKET_ASSET_TYPES.map((assetType) =>
                    api.market.listAssets({ type: assetType.assetType, sort, page: 1, page_size: SECTION_SIZE }),
                ),
            )
                .then((results) => {
                    if (cancelled) return
                    const nextSections: MarketSection[] = []
                    const nextFailed: MarketFailedSection[] = []
                    results.forEach((result, index) => {
                        const assetType = MARKET_ASSET_TYPES[index]
                        if (result.status === 'fulfilled') {
                            const res = result.value
                            nextSections.push({
                                kind: assetType.assetType as MarketAssetTypeFilter,
                                labelKey: assetType.labelKey,
                                total: typeof res.total === 'number' ? res.total : 0,
                                items: Array.isArray(res.items) ? res.items : [],
                            })
                        } else {
                            nextFailed.push({
                                kind: assetType.assetType as MarketAssetTypeFilter,
                                labelKey: assetType.labelKey,
                                message: errorMessage(result.reason),
                            })
                        }
                    })
                    const nonEmpty = nextSections.filter((section) => section.items.length > 0)
                    setSections(nonEmpty)
                    setFailedSections(nextFailed)
                    setItems(nonEmpty.flatMap((section) => section.items))
                    const nextTotal = nextSections.reduce((sum, section) => sum + section.total, 0)
                    setTotal(nextTotal)
                    if (nextSections.length === 0 && nextFailed.length > 0) {
                        setError(nextFailed[0].message)
                    }
                })
                .finally(() => {
                    if (!cancelled) setLoading(false)
                })
            return () => {
                cancelled = true
            }
        }

        const baseParams = {
            type: typeFilter,
            q: debouncedSearch || undefined,
            engine: engineFilter || undefined,
            tag: tagFilter.trim() || undefined,
            sort,
            page_size: PAGE_SIZE,
        }

        api.market
            .listAssets({ ...baseParams, page })
            .then((res) => {
                if (cancelled) return
                const nextItems = Array.isArray(res.items) ? res.items : []
                const nextTotal = typeof res.total === 'number' ? res.total : 0
                setItems(nextItems)
                setTotal(nextTotal)
            })
            .catch((err) => {
                if (cancelled) return
                // 保留旧数据：错误以胶囊 + 重试呈现；首次加载（无数据）才走全页错误。
                setError(errorMessage(err))
            })
            .finally(() => {
                if (!cancelled) setLoading(false)
            })

        return () => {
            cancelled = true
        }
    }, [browseMode, typeFilter, debouncedSearch, engineFilter, tagFilter, sort, page, revision])

    // page 超出已知总页数时确定回退到末页（加载完成后才 clamp，避免用旧 total 误判）。
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
    useEffect(() => {
        if (loading || browseMode || page <= totalPages) return
        setPage(totalPages)
    }, [loading, browseMode, page, totalPages, setPage])

    /** browse 模式单个失败分区的重试：成功则并回分区列表（保持注册顺序），失败更新胶囊消息。 */
    const retrySection = useCallback(
        (kind: MarketAssetTypeFilter) => {
            if (retryingKind) return
            const assetType = MARKET_ASSET_TYPES.find((candidate) => candidate.assetType === kind)
            if (!assetType) return
            setRetryingKind(kind)
            api.market
                .listAssets({ type: assetType.assetType, sort, page: 1, page_size: SECTION_SIZE })
                .then((res) => {
                    const section: MarketSection = {
                        kind,
                        labelKey: assetType.labelKey,
                        total: typeof res.total === 'number' ? res.total : 0,
                        items: Array.isArray(res.items) ? res.items : [],
                    }
                    setFailedSections((prev) => prev.filter((failed) => failed.kind !== kind))
                    setSections((prev) => {
                        const next = [...prev.filter((existing) => existing.kind !== kind)]
                        if (section.items.length > 0) next.push(section)
                        next.sort(
                            (a, b) =>
                                MARKET_ASSET_TYPES.findIndex((candidate) => candidate.assetType === a.kind) -
                                MARKET_ASSET_TYPES.findIndex((candidate) => candidate.assetType === b.kind),
                        )
                        return next
                    })
                    setItems((prev) => {
                        const others = prev.filter((item) => item.kind !== kind)
                        return [...others, ...section.items]
                    })
                    setTotal((prev) => prev + section.total)
                    setError(null)
                })
                .catch((err) => {
                    const message = errorMessage(err)
                    setFailedSections((prev) => prev.map((failed) => (failed.kind === kind ? { ...failed, message } : failed)))
                })
                .finally(() => setRetryingKind(null))
        },
        [retryingKind, sort],
    )

    const hasFilters =
        typeFilter !== 'all' ||
        search.trim().length > 0 ||
        engineFilter.length > 0 ||
        tagFilter.trim().length > 0
    const activeFilterCount =
        (typeFilter !== 'all' ? 1 : 0) +
        (search.trim() ? 1 : 0) +
        (engineFilter ? 1 : 0) +
        (tagFilter.trim() ? 1 : 0)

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
                const result = await runtime.fork(asset)
                const forkedId = result && typeof result.id === 'string' && result.id ? result.id : null
                if (forkedId && runtime.fullPageHref) {
                    const href = runtime.fullPageHref({ ...asset, id: forkedId })
                    toast.success(t('market.forkSuccess'), {
                        action: { label: t('market.forkView'), onClick: () => router.push(href) },
                    })
                    setQuickLook(null)
                } else {
                    // runtime 未返回新 id（旧 void 契约）：只报成功，不捏造导航目标，保留弹窗上下文。
                    toast.success(t('market.forkSuccess'))
                }
            } catch (err) {
                // 失败保留弹窗：错误不吞，toast 后可直接重试。
                toast.error(err instanceof Error && err.message ? err.message : t('market.forkError'))
            } finally {
                setForkingId(null)
            }
        },
        [forkingId, router, t],
    )


    const currentSort = SORT_OPTIONS.find((option) => option.value === sort) || SORT_OPTIONS[0]

    return {
        zh,
        locale,
        t,
        browseMode,
        sections,
        failedSections,
        retryingKind,
        retrySection,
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
        clearFilters,
        showEngineFilter,
        engineOptions,
        tagLabelKey,
        currentSort,
        retry,
        openAsset,
        handleFork,
        forkingId,
        quickLook,
        setQuickLook,
    }
}
