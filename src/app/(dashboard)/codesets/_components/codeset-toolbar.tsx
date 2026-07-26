import type { ReactNode } from 'react'
import { ParadigmViewTitle } from '@/components/paradigms'
import { SearchInput } from '@/components/hf/SearchInput'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'
import type { SortKey } from './codeset-model'
import type { CodesetFiltersState } from './use-codeset-filters'

export function CodesetToolbar({ filters, projectsTotal, newProjectButton }: {
    filters: CodesetFiltersState
    projectsTotal: number
    newProjectButton: ReactNode
}) {
    const { t } = useI18n()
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
                    <div className="min-w-0 flex-1 sm:max-w-xs">
                        <SearchInput
                            value={query}
                            onChange={setQuery}
                            placeholder={picker('filterByName')}
                            aria-label={t('projects.searchAriaLabel')}
                            clearLabel={t('projects.clearSearch')}
                        />
                    </div>

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setFiltersOpen((v) => !v)}
                        className="rounded-full lg:hidden"
                    >
                        {picker('filters')}
                        {activeFilterCount > 0 && (
                            <span className="rounded-full bg-black px-1.5 text-xs text-white dark:bg-white dark:text-black">
                                {activeFilterCount}
                            </span>
                        )}
                    </Button>

                    <label className="flex items-center gap-1.5 text-sm text-gray-500">
                        <span className="hidden sm:inline">{picker('sort')}</span>
                        <select
                            value={sort}
                            onChange={(e) => setSort(e.target.value as SortKey)}
                            className="h-9 cursor-pointer rounded-full border border-input bg-background pl-3 pr-2 text-sm text-foreground transition hover:border-foreground/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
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
