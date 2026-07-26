'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { AlertCircle, ArrowRight, GitCompareArrows, LibraryBig } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'

import {
    ParadigmGlyph,
    ParadigmOriginFilter,
    type ParadigmOriginFilterValue,
    ParadigmShelfCard,
    PARADIGM_KIND_ICONS,
} from '@/components/paradigms'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { SearchInput } from '@/components/hf/SearchInput'
import { SelectionActionBar } from '@/components/hf/SelectionActionBar'
import {
    api,
    type ParadigmListFilters,
    type ParadigmTargetKind,
} from '@/lib/api'
import { useI18n } from '@/lib/i18n'

import {
    DEFAULT_SHELF_SORT,
    baseShelfListItem,
    filterShelfItemsByQuery,
    hydrateShelfListItems,
    parseShelfSortParam,
    sortShelfItems,
    type ParadigmShelfListItem,
    type ParadigmShelfSort,
} from '../model'
import { buildFusionHref } from '../fusion-navigation'

/* T8-I / P19（仅桌面）：
   #1 列表响应即渲染基础卡，版本/绑定元数据有界并发渐进水合，单卡失败局部诚实；
   #2 页头压缩，统计区恒定最小高度；#3 SelectionActionBar 文档流内复用；
   #4 标题/摘要客户端搜索（300ms 防抖，后端无 q——B4 已登记）；
   #5 ?sort= 为排序唯一 URL 真源（updated 默认不落 URL，无关 query 保留）；
   #6 统计诚实区分服务端 total 与客户端筛选结果。 */

type TargetKindFilter = 'all' | ParadigmTargetKind

const TARGET_KINDS: ParadigmTargetKind[] = ['codeset', 'document', 'diagram', 'table']
const STAT_KINDS: ParadigmTargetKind[] = ['codeset', 'document', 'diagram']

export default function ParadigmShelfPage() {
    const { locale, t } = useI18n()
    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()

    const [targetKind, setTargetKind] = useState<TargetKindFilter>('all')
    const [origin, setOrigin] = useState<ParadigmOriginFilterValue>('all')
    const [search, setSearch] = useState('')
    const [debouncedSearch, setDebouncedSearch] = useState('')
    const [selectionMode, setSelectionMode] = useState(false)
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

    // ---- #5 sort：URL 唯一真源，派生时校验；无效/显式默认幂等清理。
    const { sort, dirty: sortDirty } = parseShelfSortParam(searchParams.get('sort'))

    useEffect(() => {
        if (!sortDirty) return
        const params = new URLSearchParams(searchParams.toString())
        params.delete('sort')
        const query = params.toString()
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    }, [sortDirty, searchParams, router, pathname])

    const setSort = (value: ParadigmShelfSort) => {
        const params = new URLSearchParams(searchParams.toString())
        if (value === DEFAULT_SHELF_SORT) params.delete('sort')
        else params.set('sort', value)
        const query = params.toString()
        if (query === searchParams.toString()) return
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    }

    // ---- #4 搜索：本地即时值 + 300ms 防抖稳定值；仅稳定值参与筛选。
    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300)
        return () => window.clearTimeout(timer)
    }, [search])

    const filters: ParadigmListFilters = {
        target_kind: targetKind === 'all' ? undefined : targetKind,
        origin: origin === 'all' ? undefined : origin,
    }

    // ---- #1 列表查询只拉基础列表，不再在 queryFn 内阻塞水合（消除 N+1 首屏阻塞）。
    const shelfQuery = useQuery({
        queryKey: ['paradigms', 'shelf', filters.target_kind ?? 'all', filters.origin ?? 'all'],
        queryFn: () => api.paradigms.list(filters),
    })

    const paradigms = shelfQuery.data?.paradigms
    const [items, setItems] = useState<ParadigmShelfListItem[]>([])
    // 水合批次号：筛选变化/刷新/卸载后，旧批次回调一律丢弃，不得覆盖新列表。
    const hydrationRunRef = useRef(0)

    useEffect(() => {
        const run = ++hydrationRunRef.current
        if (!paradigms || paradigms.length === 0) {
            setItems([])
            return () => {
                if (hydrationRunRef.current === run) hydrationRunRef.current += 1
            }
        }
        setItems(paradigms.map(baseShelfListItem))
        hydrateShelfListItems(paradigms, (paradigmId, patch) => {
            if (hydrationRunRef.current !== run) return
            setItems((current) =>
                current.map((item) => (item.paradigm.id === paradigmId ? { ...item, ...patch } : item)),
            )
        })
        return () => {
            if (hydrationRunRef.current === run) hydrationRunRef.current += 1
        }
    }, [paradigms])

    // 局部失败诚实重试：只重拉失败卡的元数据，不动已成功的列表。
    const retryFailedMeta = () => {
        const failed = items.filter((item) => item.metaState === 'failed').map((item) => item.paradigm)
        if (failed.length === 0) return
        const run = ++hydrationRunRef.current
        const failedIds = new Set(failed.map((paradigm) => paradigm.id))
        setItems((current) =>
            current.map((item) => (failedIds.has(item.paradigm.id) ? { ...item, metaState: 'pending' as const } : item)),
        )
        hydrateShelfListItems(failed, (paradigmId, patch) => {
            if (hydrationRunRef.current !== run) return
            setItems((current) =>
                current.map((item) => (item.paradigm.id === paradigmId ? { ...item, ...patch } : item)),
            )
        })
    }

    const visibleItems = useMemo(
        () => sortShelfItems(filterShelfItemsByQuery(items, debouncedSearch), sort, locale),
        [items, debouncedSearch, sort, locale],
    )
    const visibleIdSet = useMemo(() => new Set(visibleItems.map((item) => item.paradigm.id)), [visibleItems])

    // 搜索/筛选/排序改变后，选择集合只保留当前可见 id；清空则操作条隐藏。
    useEffect(() => {
        setSelectedIds((current) => {
            if (current.size === 0) return current
            let changed = false
            const next = new Set<string>()
            for (const id of current) {
                if (visibleIdSet.has(id)) next.add(id)
                else changed = true
            }
            return changed ? next : current
        })
    }, [visibleIdSet])

    const kindStats = useMemo(() => {
        const byKind = Object.fromEntries(STAT_KINDS.map((kind) => [kind, 0])) as Record<ParadigmTargetKind, number>
        for (const item of items) {
            if (item.paradigm.target_kind in byKind) byKind[item.paradigm.target_kind] += 1
        }
        return byKind
    }, [items])

    const pendingMetaCount = useMemo(() => items.filter((item) => item.metaState === 'pending').length, [items])
    const failedMetaCount = useMemo(() => items.filter((item) => item.metaState === 'failed').length, [items])

    const toggleSelected = (id: string) => {
        setSelectedIds((current) => {
            const next = new Set(current)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    // 融合导航语义与既有错误路径保持不变（至少两项；storage 失败 toast，不导航不清空）。
    const handleFuseSelected = () => {
        const result = buildFusionHref(Array.from(selectedIds), '/paradigms')
        if (result.ok) {
            router.push(result.href)
        } else if (result.error !== 'empty-selection') {
            toast.error(t('paradigms.fusion.selectionHandoffError'))
        }
    }

    return (
        <main className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-gray-950">
            {/* hero 顶光：极淡蓝紫 radial，白底之上（亮基调铁律） */}
            <div className="bg-[radial-gradient(90%_320px_at_18%_0%,rgb(37_99_235/0.055),transparent_70%)] dark:bg-none">
                <div className="mx-auto w-full max-w-6xl px-4 pb-6 pt-6 sm:px-6 lg:px-8">
                    <div className="text-[12px] text-gray-400">
                        <span>{t('paradigms.shelf.myAssets')}</span>
                        <span className="px-1.5">/</span>
                        <strong className="font-semibold text-gray-700 dark:text-gray-200">
                            {t('paradigms.moduleLabel')}
                        </strong>
                    </div>

                    <h1 className="mt-3 flex items-baseline gap-2.5 text-[26px] font-semibold leading-8 tracking-tight text-gray-950 dark:text-gray-100">
                        <ParadigmGlyph className="text-[24px]" />
                        {t('paradigms.moduleLabel')}
                    </h1>
                    <p className="mt-1 max-w-xl text-[13px] leading-5 text-gray-500 dark:text-gray-400">
                        {t('paradigms.shelf.subtitle')}
                    </p>

                    {/* #6 统计区：恒定最小高度，loading/error/empty/部分水合/完成都不跳动。 */}
                    <div className="mt-3 flex min-h-5 flex-wrap items-center gap-x-3 gap-y-1 text-[12px] leading-5 text-gray-500 dark:text-gray-400">
                        {shelfQuery.isLoading ? (
                            <span>{t('paradigms.shelf.statsLoading')}</span>
                        ) : shelfQuery.isError ? null : (
                            <>
                                <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                                    {t('paradigms.space.statParadigms', { count: shelfQuery.data?.total ?? items.length })}
                                </span>
                                {items.length > 0 ? (
                                    <>
                                        <span aria-hidden className="text-gray-300 dark:text-gray-700">·</span>
                                        <span className="inline-flex items-center gap-2.5">
                                            {STAT_KINDS.map((kind) => {
                                                const KindIcon = PARADIGM_KIND_ICONS[kind]
                                                return (
                                                    <span key={kind} className="inline-flex items-center gap-1 tabular-nums">
                                                        <KindIcon className="h-3 w-3 text-gray-400" />
                                                        {t(`paradigms.targetKind.${kind}`)} {kindStats[kind]}
                                                    </span>
                                                )
                                            })}
                                        </span>
                                    </>
                                ) : null}
                                {debouncedSearch ? (
                                    <>
                                        <span aria-hidden className="text-gray-300 dark:text-gray-700">·</span>
                                        <span className="tabular-nums">
                                            {t('paradigms.shelf.filteredOfLoaded', { count: visibleItems.length, loaded: items.length })}
                                        </span>
                                    </>
                                ) : null}
                                {pendingMetaCount > 0 ? (
                                    <>
                                        <span aria-hidden className="text-gray-300 dark:text-gray-700">·</span>
                                        <span>{t('paradigms.shelf.metaPending')}</span>
                                    </>
                                ) : null}
                                {failedMetaCount > 0 ? (
                                    <>
                                        <span aria-hidden className="text-gray-300 dark:text-gray-700">·</span>
                                        <span className="text-amber-600 dark:text-amber-400">
                                            {t('paradigms.shelf.metaFailed', { count: failedMetaCount })}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={retryFailedMeta}
                                            className="font-medium text-[var(--cs-accent-text)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cs-accent)]/30"
                                        >
                                            {t('paradigms.shelf.metaRetry')}
                                        </button>
                                    </>
                                ) : null}
                            </>
                        )}
                    </div>
                </div>
            </div>

            <div className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6 lg:px-8">
                <nav
                    aria-label={t('paradigms.shelf.assetCategories')}
                    className="flex min-w-0 overflow-x-auto border-b border-gray-100 dark:border-gray-800"
                >
                    <CategoryLink href="/doc-collections" label={t('paradigms.shelf.categoryDocuments')} />
                    <CategoryLink href="/diagram-sets" label={t('paradigms.shelf.categoryDiagrams')} />
                    <CategoryLink
                        href="/paradigms"
                        label={t('paradigms.moduleLabel')}
                        glyph
                        count={shelfQuery.data?.total}
                        active
                    />
                    <CategoryLink href="/tack/skills" label={t('paradigms.shelf.categorySkills')} />
                </nav>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                    <div className="w-56 max-w-full">
                        <SearchInput
                            value={search}
                            onChange={setSearch}
                            aria-label={t('paradigms.shelf.searchLabel')}
                            clearLabel={t('paradigms.shelf.clearSearch')}
                            placeholder={t('paradigms.shelf.searchPlaceholder')}
                            className="h-8 rounded-full border-gray-200 bg-white py-1 text-[12px] font-medium shadow-sm"
                        />
                    </div>
                    <div className="w-40 max-w-full">
                        <Select
                            aria-label={t('paradigms.shelf.typeFilterLabel')}
                            value={targetKind}
                            onChange={(event) => setTargetKind(event.target.value as TargetKindFilter)}
                            className="h-8 rounded-full border-gray-200 bg-white py-1 pl-3.5 text-[12px] font-medium shadow-sm"
                        >
                            <option value="all">{t('paradigms.targetKind.all')}</option>
                            {TARGET_KINDS.map((kind) => (
                                <option key={kind} value={kind}>{t(`paradigms.targetKind.${kind}`)}</option>
                            ))}
                        </Select>
                    </div>
                    <ParadigmOriginFilter value={origin} onChange={setOrigin} />
                    <div className="w-40 max-w-full">
                        <Select
                            aria-label={t('paradigms.shelf.sortLabel')}
                            value={sort}
                            onChange={(event) => setSort(event.target.value as ParadigmShelfSort)}
                            className="h-8 rounded-full border-gray-200 bg-white py-1 pl-3.5 text-[12px] font-medium shadow-sm"
                        >
                            <option value="updated">{t('paradigms.shelf.sortUpdated')}</option>
                            <option value="title">{t('paradigms.shelf.sortTitle')}</option>
                            <option value="links">{t('paradigms.shelf.sortLinks')}</option>
                        </Select>
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-full px-3.5"
                            aria-pressed={selectionMode}
                            onClick={() => { setSelectionMode((value) => !value); setSelectedIds(new Set()) }}
                        >
                            <GitCompareArrows className="mr-1.5 h-3.5 w-3.5" />{selectionMode ? t('paradigms.actions.cancel') : t('paradigms.actions.fuse')}
                        </Button>
                    </div>
                </div>

                {/* #3 选择操作条：文档流内挂点（不做 fixed/sticky），有真实计数/清除/融合主操作。 */}
                {selectionMode && selectedIds.size > 0 ? (
                    <div className="mt-3">
                        <SelectionActionBar
                            count={selectedIds.size}
                            label={t('paradigms.shelf.selectionBarLabel')}
                            clearLabel={t('paradigms.shelf.clearSelection')}
                            formatCount={(count) => t('paradigms.shelf.selectedCount', { count })}
                            onClear={() => setSelectedIds(new Set())}
                            primaryAction={(
                                <Button size="sm" disabled={selectedIds.size < 2} onClick={handleFuseSelected}>
                                    {t('paradigms.shelf.fuseSelected', { count: selectedIds.size })}
                                </Button>
                            )}
                        />
                    </div>
                ) : null}

                <div className="mt-5">
                    {shelfQuery.isLoading ? (
                        <AssetGrid>
                            {Array.from({ length: 6 }, (_, index) => <CardSkeleton key={index} />)}
                        </AssetGrid>
                    ) : shelfQuery.isError ? (
                        <EmptyState
                            icon={<AlertCircle className="h-9 w-9" />}
                            title={t('paradigms.shelf.errorTitle')}
                            description={shelfQuery.error instanceof Error ? shelfQuery.error.message : t('paradigms.shelf.errorDescription')}
                            action={<Button size="sm" onClick={() => shelfQuery.refetch()}>{t('paradigms.actions.retry')}</Button>}
                        />
                    ) : items.length === 0 ? (
                        <EmptyState
                            icon={<LibraryBig className="h-10 w-10" />}
                            title={t('paradigms.shelf.emptyTitle')}
                            description={t('paradigms.shelf.emptyDescription')}
                            action={(
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <span className="inline-flex" tabIndex={0}>
                                            <Button size="sm" disabled className="gap-1.5">
                                                {t('paradigms.shelf.emptyAction')}
                                                <ArrowRight className="h-3.5 w-3.5" />
                                            </Button>
                                        </span>
                                    </TooltipTrigger>
                                    <TooltipContent>{t('paradigms.shelf.s5Tooltip')}</TooltipContent>
                                </Tooltip>
                            )}
                        />
                    ) : visibleItems.length === 0 ? (
                        <EmptyState
                            icon={<LibraryBig className="h-10 w-10" />}
                            title={t('paradigms.shelf.emptySearchTitle')}
                            action={(
                                <Button size="sm" variant="outline" onClick={() => setSearch('')}>
                                    {t('paradigms.shelf.clearSearch')}
                                </Button>
                            )}
                        />
                    ) : (
                        <AssetGrid>
                            {visibleItems.map((item) => {
                                const selected = selectedIds.has(item.paradigm.id)
                                return (
                                    <ParadigmShelfCard
                                        key={item.paradigm.id}
                                        item={item}
                                        locale={locale}
                                        t={t}
                                        selected={selected}
                                        onSelect={selectionMode ? () => toggleSelected(item.paradigm.id) : undefined}
                                        selectAriaLabel={selected
                                            ? t('paradigms.shelf.deselectForFusion', { title: item.paradigm.title })
                                            : t('paradigms.shelf.selectForFusion', { title: item.paradigm.title })}
                                    />
                                )
                            })}
                        </AssetGrid>
                    )}
                </div>
            </div>
        </main>
    )
}

function CategoryLink({
    href,
    label,
    active = false,
    glyph = false,
    count,
}: {
    href: string
    label: string
    active?: boolean
    glyph?: boolean
    count?: number
}) {
    return (
        <Link
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-[13px] font-medium transition-colors ${
                active
                    ? 'border-[var(--cs-accent)] text-[var(--cs-accent-text)]'
                    : 'border-transparent text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100'
            }`}
        >
            {glyph ? <ParadigmGlyph /> : null}
            {label}
            {count != null ? (
                <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                    {count}
                </span>
            ) : null}
        </Link>
    )
}
