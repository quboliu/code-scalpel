import { Check, ChevronDown, Search, SlidersHorizontal } from 'lucide-react'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { SORT_OPTIONS } from './market-icons'
import type { MarketAssetsState } from './use-market-assets'

export function MarketToolbar({ market }: { market: MarketAssetsState }) {
    const { t, zh, search, setSearch, filtersOpen, setFiltersOpen, activeFilterCount, sort, setSort, currentSort } = market

    return (
        <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    aria-label={t('market.assets.searchLabel')}
                    placeholder={t('market.assets.searchPlaceholder')}
                    className="h-9 w-full rounded-full border border-black/[0.08] bg-neutral-50/70 pl-9 pr-4 text-[13px] text-foreground outline-none transition-colors placeholder:text-neutral-400 focus:border-black/20 focus:bg-white focus:ring-2 focus:ring-black/[0.05]"
                />
            </div>

            <button
                type="button"
                onClick={() => setFiltersOpen((value) => !value)}
                className={cn(
                    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors lg:hidden',
                    filtersOpen || activeFilterCount > 0
                        ? 'border-neutral-900 text-neutral-950'
                        : 'border-black/[0.08] text-neutral-500 hover:text-neutral-950',
                )}
            >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {zh ? '筛选' : 'Filters'}
                {activeFilterCount > 0 && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                        {activeFilterCount}
                    </span>
                )}
            </button>

            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-black/[0.08] px-3 text-[13px] text-neutral-500 transition-colors hover:text-neutral-950"
                        aria-label={t('market.assets.sortLabel')}
                    >
                        {currentSort.icon}
                        <span className="hidden sm:inline">{t(currentSort.labelKey)}</span>
                        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                    {SORT_OPTIONS.map((option) => (
                        <DropdownMenuItem
                            key={option.value}
                            onClick={() => setSort(option.value)}
                            className="gap-2"
                        >
                            {option.icon}
                            {t(option.labelKey)}
                            {sort === option.value && <Check className="ml-auto h-3.5 w-3.5" />}
                        </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    )
}
