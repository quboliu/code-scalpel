import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { MarketAssetsState } from './use-market-assets'

export function MarketFilterChips({ market }: { market: MarketAssetsState }) {
    if (market.activeFilterCount === 0) return null
    const { t, zh, typeFilter, setTypeFilter, engineFilter, setEngineFilter, tagFilter, setTagFilter, clearFacetFilters } = market
    const removeLabel = zh ? '移除筛选' : 'Remove filter'

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {typeFilter !== 'all' && (
                <FilterChip onRemove={() => setTypeFilter('all')} removeLabel={removeLabel}>
                    {t(`market.assets.type.${typeFilter}`)}
                </FilterChip>
            )}
            {engineFilter && (
                <FilterChip onRemove={() => setEngineFilter('')} removeLabel={removeLabel}>
                    {engineFilter}
                </FilterChip>
            )}
            {tagFilter.trim() && (
                <FilterChip onRemove={() => setTagFilter('')} removeLabel={removeLabel}>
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
