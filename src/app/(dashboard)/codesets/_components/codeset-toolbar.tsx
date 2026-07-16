import { Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { ParadigmViewTitle } from '@/components/paradigms'
import type { SortKey } from './codeset-model'
import type { CodesetFiltersState } from './use-codeset-filters'

export function CodesetToolbar({ filters, projectsTotal, newProjectButton }: {
    filters: CodesetFiltersState
    projectsTotal: number
    newProjectButton: ReactNode
}) {
    const { picker, hasProjects, filtered, query, setQuery, filtersOpen, setFiltersOpen, activeFilterCount, sort, setSort } = filters

    return (
        <div className="mb-3 flex flex-wrap items-center gap-3">
            <ParadigmViewTitle
                kind="codeset"
                active="instances"
                instanceLabel={picker('codesets')}
                instanceCount={(
                    <>
                        {filtered.length}
                        {projectsTotal !== filtered.length ? <span className="text-gray-300"> / {projectsTotal}</span> : null}
                    </>
                )}
            />

            {hasProjects ? (
                <>
                    <div className="relative min-w-0 flex-1 sm:max-w-xs">
                        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                            placeholder={picker('filterByName')}
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                    </div>

                    <button type="button" onClick={() => setFiltersOpen((v) => !v)} className="btn rounded-full lg:hidden">
                        {picker('filters')}
                        {activeFilterCount > 0 && (
                            <span className="rounded-full bg-black px-1.5 text-xs text-white dark:bg-white dark:text-black">
                                {activeFilterCount}
                            </span>
                        )}
                    </button>

                    <label className="flex items-center gap-1.5 text-sm text-gray-500">
                        <span className="hidden sm:inline">{picker('sort')}</span>
                        <select
                            value={sort}
                            onChange={(e) => setSort(e.target.value as SortKey)}
                            className="h-9 cursor-pointer rounded-full border border-gray-200 bg-white px-3 text-sm outline-none dark:border-gray-700 dark:bg-gray-950"
                        >
                            <option value="updated">{picker('sortRecent')}</option>
                            <option value="size">{picker('sizeEntities')}</option>
                            <option value="name">{picker('sortName')}</option>
                            <option value="language">{picker('sortLanguage')}</option>
                        </select>
                    </label>
                </>
            ) : (
                <div className="min-w-0 flex-1" />
            )}

            {newProjectButton}
        </div>
    )
}
