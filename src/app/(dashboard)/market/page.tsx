'use client'

import Link from 'next/link'
import { AlertCircle, LayoutGrid, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BorrowParadigmDialog } from '@/components/diagram-paradigm/BorrowParadigmDialog'
import { MarketQuickLook } from '@/components/market/MarketQuickLook'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { MarketAssetCard } from './_components/market-asset-card'
import { MarketFilterChips } from './_components/market-filter-chips'
import { MarketFilterPanel } from './_components/market-filter-panel'
import { Pagination } from './_components/market-pagination'
import { MarketToolbar } from './_components/market-toolbar'
import { useMarketAssets } from './_components/use-market-assets'

export default function MarketPage() {
    const market = useMarketAssets()
    const { t, zh, items, total, error, loading, hasFilters, totalPages, page, setPage } = market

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
                        <MarketFilterPanel market={market} />
                    </aside>

                    <main className="min-w-0 space-y-4">
                        <MarketToolbar market={market} />

                        {market.filtersOpen && (
                            <div className="space-y-4 rounded-xl border border-black/[0.08] bg-white p-3 lg:hidden">
                                <MarketFilterPanel market={market} />
                            </div>
                        )}

                        <MarketFilterChips market={market} />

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
                </div>
            </div>

            <MarketQuickLook
                asset={market.quickLook}
                open={market.quickLook !== null}
                onOpenChange={(value) => {
                    if (!value) market.setQuickLook(null)
                }}
                onFork={market.handleFork}
                onBorrow={market.handleBorrow}
                isForking={market.quickLook ? market.forkingId === market.quickLook.id : false}
                t={t}
            />

            <BorrowParadigmDialog
                open={market.borrowTarget !== null}
                onOpenChange={(value) => {
                    if (!value) market.setBorrowTarget(null)
                }}
                paradigm={
                    market.borrowTarget?.kind === 'diagram-paradigm'
                        ? market.borrowTarget.paradigm
                        : null
                }
            />
        </div>
    )
}
