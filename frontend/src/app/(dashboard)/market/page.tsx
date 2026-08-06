'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowRight, LayoutGrid, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MarketQuickLook } from '@/components/market/MarketQuickLook'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { cn } from '@/lib/utils'
import type { MarketAssetKind, MarketAssetTypeFilter } from '@/lib/api'
import { MarketAssetCard } from './_components/market-asset-card'
import { Pagination } from './_components/market-pagination'
import { MarketToolbar } from './_components/market-toolbar'
import { marketKindIcon } from './_components/market-icons'
import { TYPE_OPTIONS, marketKindIconClass } from './_components/market-model'
import { useMarketAssets, type MarketAssetsState, type MarketSection } from './_components/use-market-assets'

/* 市场（重设计）：居中 hero（大搜索＋类型 pills）＋全宽内容区。
   无筛选时按资产类型分节浏览（市场首页形态），筛选/搜索时回平铺 grid＋分页。 */

function MarketPageContent() {
    const market = useMarketAssets()
    const { t, zh, items, total, error, loading, hasFilters, totalPages, page, setPage, browseMode, sections } = market

    return (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            {/* Hero：标题＋副标题＋大搜索＋类型 pills */}
            <div className="relative border-b border-gray-100 pb-8 pt-10 text-center dark:border-gray-800">
                <div className="absolute right-0 top-6 hidden sm:block">
                    <Link href="/studio">
                        <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                            <Plus className="h-3.5 w-3.5" />
                            {zh ? '去 Studio 创作' : 'Create in Studio'}
                        </Button>
                    </Link>
                </div>

                <h1 className="text-3xl font-bold tracking-tight text-gray-950 dark:text-gray-100">
                    {t('market.assets.title')}
                    <span className="ml-3 align-middle text-sm font-normal text-gray-400">
                        {total} {zh ? '个资产' : total === 1 ? 'asset' : 'assets'}
                    </span>
                </h1>
                <p className="mt-2 text-[15px] text-gray-500 dark:text-gray-400">{t('market.assets.subtitle')}</p>

                <div className="relative mx-auto mt-6 max-w-xl">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <input
                        type="search"
                        value={market.search}
                        onChange={(event) => market.setSearch(event.target.value)}
                        aria-label={t('market.assets.searchLabel')}
                        placeholder={t('market.assets.searchPlaceholder')}
                        className="h-11 w-full rounded-full border border-gray-200 bg-gray-50/70 pl-11 pr-4 text-sm text-foreground outline-none transition-all placeholder:text-gray-400 focus:border-gray-300 focus:bg-white focus:shadow-lg focus:shadow-gray-950/5 focus:ring-2 focus:ring-gray-950/5 dark:border-gray-800 dark:bg-gray-900"
                    />
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                    {TYPE_OPTIONS.map((option) => (
                        <TypePill
                            key={option.value}
                            value={option.value}
                            label={t(option.labelKey)}
                            selected={market.typeFilter === option.value}
                            onClick={() => market.setTypeFilter(option.value)}
                        />
                    ))}
                </div>
            </div>

            <main className="min-w-0 space-y-5 py-6">
                <MarketToolbar market={market} />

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
                        action={<Button size="sm" onClick={market.retry}>{t('market.assets.retry')}</Button>}
                    />
                ) : items.length === 0 ? (
                    <EmptyState
                        icon={<LayoutGrid className="h-10 w-10" />}
                        title={t(hasFilters ? 'market.assets.emptyFilteredTitle' : 'market.assets.emptyTitle')}
                        description={t(hasFilters ? 'market.assets.emptyFilteredDescription' : 'market.assets.emptyDescription')}
                        action={
                            hasFilters ? (
                                <Button size="sm" variant="outline" onClick={market.clearFilters}>
                                    {t('market.assets.clearFilters')}
                                </Button>
                            ) : undefined
                        }
                    />
                ) : browseMode ? (
                    <div className="space-y-10 pb-4">
                        {/* 部分失败胶囊行：成功分区照常展示，失败分区逐项重试，不清空成功数据。 */}
                        {market.failedSections.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-2" role="alert">
                                {market.failedSections.map((failed) => (
                                    <span
                                        key={failed.kind}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-destructive/20 bg-destructive/5 px-2.5 py-1 text-xs text-destructive"
                                    >
                                        <AlertCircle className="h-3.5 w-3.5" />
                                        {t('market.assets.sectionFailed', { label: t(failed.labelKey) })}
                                        <button
                                            type="button"
                                            disabled={market.retryingKind !== null}
                                            onClick={() => market.retrySection(failed.kind)}
                                            className="font-medium underline underline-offset-2 transition-colors hover:text-destructive/80 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            {t('market.assets.retry')}
                                        </button>
                                    </span>
                                ))}
                            </div>
                        ) : null}
                        {sections.map((section) => (
                            <MarketSectionBlock key={section.kind} section={section} market={market} />
                        ))}
                    </div>
                ) : (
                    <div className="space-y-4 pb-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-500">
                            <span className="inline-flex flex-wrap items-center gap-2">
                                <span>{t('market.assets.showing', { count: String(items.length), total: String(total) })}</span>
                                {hasFilters ? (
                                    <>
                                        <span className="inline-flex items-center rounded-full border border-gray-200 px-2.5 py-0.5 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
                                            {t('market.assets.filtersActive', { count: String(market.activeFilterCount) })}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={market.clearFilters}
                                            className="text-xs font-medium text-gray-500 underline underline-offset-2 transition-colors hover:text-gray-950 dark:hover:text-gray-100"
                                        >
                                            {t('market.assets.clearFilters')}
                                        </button>
                                    </>
                                ) : null}
                            </span>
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
                                    locale={market.locale}
                                    onOpen={() => market.openAsset(asset)}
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

            <MarketQuickLook
                asset={market.quickLook}
                open={market.quickLook !== null}
                onOpenChange={(value) => {
                    if (!value) market.setQuickLook(null)
                }}
                onFork={market.handleFork}
                isForking={market.quickLook ? market.forkingId === market.quickLook.id : false}
                t={t}
            />

        </div>
    )
}

function TypePill({
    value,
    label,
    selected,
    onClick,
}: {
    value: MarketAssetTypeFilter
    label: string
    selected: boolean
    onClick: () => void
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={selected}
            className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors',
                selected
                    ? 'border-gray-950 bg-gray-950 text-white dark:border-gray-100 dark:bg-gray-100 dark:text-gray-950'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:text-gray-950 dark:border-gray-800 dark:text-gray-400 dark:hover:text-gray-100',
            )}
        >
            {value !== 'all' && marketKindIcon(value as MarketAssetKind)}
            {label}
        </button>
    )
}

function MarketSectionBlock({ section, market }: { section: MarketSection; market: MarketAssetsState }) {
    const { t } = market
    const kind = section.kind as MarketAssetKind
    return (
        <section>
            <div className="mb-4 flex items-center gap-2.5">
                <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg border', marketKindIconClass(kind))}>
                    {marketKindIcon(kind)}
                </span>
                <h2 className="text-[15px] font-semibold text-gray-950 dark:text-gray-100">{t(section.labelKey)}</h2>
                <span className="text-xs tabular-nums text-gray-400">{section.total}</span>
                {section.total > section.items.length && (
                    <button
                        type="button"
                        onClick={() => market.setTypeFilter(section.kind)}
                        className="ml-auto inline-flex items-center gap-1 text-[13px] text-gray-500 transition-colors hover:text-gray-950 dark:hover:text-gray-100"
                    >
                        {t('market.assets.viewAll')}
                        <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                )}
            </div>
            <AssetGrid className="2xl:grid-cols-4">
                {section.items.map((asset) => (
                    <MarketAssetCard
                        key={`${asset.kind}-${asset.id}`}
                        asset={asset}
                        locale={market.locale}
                        onOpen={() => market.openAsset(asset)}
                        t={t}
                    />
                ))}
            </AssetGrid>
        </section>
    )
}

export default function MarketPage() {
    // useSearchParams（deep-link ?type=）需要 Suspense 边界，与 tasks/all、codesets 同惯例。
    return (
        <Suspense>
            <MarketPageContent />
        </Suspense>
    )
}
