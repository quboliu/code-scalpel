import { FilterRail } from '@/components/hf/FilterRail'
import type { MarketAssetsState } from './use-market-assets'

export function MarketFilterPanel({ market }: { market: MarketAssetsState }) {
    return (
        <>
            <FilterRail
                title={market.zh ? '筛选' : 'Filters'}
                activeCount={market.activeFilterCount}
                sections={market.filterSections}
                clearLabel={market.zh ? '清除' : 'Clear'}
                onClear={market.clearFacetFilters}
            />
            <TagFilterBox
                label={market.t(market.tagLabelKey)}
                value={market.tagFilter}
                onChange={market.setTagFilter}
                placeholder={market.t(market.tagLabelKey)}
            />
        </>
    )
}

function TagFilterBox({
    label,
    value,
    onChange,
    placeholder,
}: {
    label: string
    value: string
    onChange: (value: string) => void
    placeholder: string
}) {
    return (
        <div className="mt-4 border-t border-black/[0.06] pt-4">
            <label className="mb-1.5 block px-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                {label}
            </label>
            <input
                type="text"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                aria-label={label}
                placeholder={placeholder}
                className="h-9 w-full rounded-full border border-black/[0.08] bg-neutral-50/70 px-3 text-[13px] text-foreground outline-none transition-colors placeholder:text-neutral-400 focus:border-black/20 focus:bg-white focus:ring-2 focus:ring-black/[0.05]"
            />
        </div>
    )
}
