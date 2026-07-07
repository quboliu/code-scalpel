'use client'

import type { ReactNode } from 'react'
import { GitFork, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { DiagramSetsFiltersState } from './use-diagram-sets-filters'

export function DiagramSetsToolbar({
    zh,
    countText,
    filters,
    onShowParadigms,
    headerAction,
}: {
    zh: boolean
    countText: string
    filters: DiagramSetsFiltersState
    onShowParadigms: () => void
    headerAction: ReactNode
}) {
    const {
        q, setQ,
        filtersOpen, setFiltersOpen,
        activeFilterCount,
        sort, setSort,
        sortOptions,
    } = filters

    return (
        <div className="mb-3 flex flex-wrap items-center gap-3">
            <div className="flex items-baseline gap-2 text-lg">
                <h1 className="font-semibold leading-7">{zh ? '图谱集' : 'Diagram sets'}</h1>
                <span className="text-sm font-normal text-gray-400">{countText}</span>
            </div>
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                    type="search"
                    value={q}
                    onChange={(event) => setQ(event.target.value)}
                    placeholder={zh ? '搜索图谱...' : 'Search diagrams...'}
                    className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                />
            </div>
            <button
                type="button"
                onClick={() => setFiltersOpen((value) => !value)}
                className={cn(
                    'btn rounded-full lg:hidden',
                    filtersOpen || activeFilterCount > 0
                        ? 'border-gray-900 text-gray-950 dark:border-gray-100 dark:text-gray-100'
                        : '',
                )}
            >
                {zh ? '筛选' : 'Filters'}
                {activeFilterCount > 0 && (
                    <span className="rounded-full bg-black px-1.5 text-xs text-white dark:bg-white dark:text-black">
                        {activeFilterCount}
                    </span>
                )}
            </button>
            <label className="flex items-center gap-1.5 text-sm text-gray-500">
                <span className="hidden sm:inline">{zh ? '排序' : 'Sort'}</span>
                <select
                    value={sort}
                    onChange={(event) => setSort(event.target.value as DiagramSetsFiltersState['sort'])}
                    className="h-9 cursor-pointer rounded-full border border-gray-200 bg-white px-3 text-sm outline-none dark:border-gray-700 dark:bg-gray-950"
                >
                    {sortOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            </label>
            <button type="button" onClick={onShowParadigms} className="btn rounded-full">
                <GitFork className="h-3.5 w-3.5" />
                {zh ? '图范式' : 'Paradigms'}
            </button>
            {headerAction}
        </div>
    )
}
