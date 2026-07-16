import { ParadigmViewTitle } from '@/components/paradigms'
import type { Locale } from '@/lib/i18n'
import type { DocSortKey } from './doc-collections-model'
import type { DocLibraryState } from './use-doc-library'

export function DocToolbar({ library, locale, isLoading }: { library: DocLibraryState; locale: Locale; isLoading: boolean }) {
    const { hasDocuments, feed, search, setSearch, setFiltersOpen, activeFilterCount, sort, setSort, sortOptions } = library

    return (
        <div className="mb-3 flex flex-wrap items-center gap-3">
            <ParadigmViewTitle
                kind="document"
                active="instances"
                instanceLabel={locale === 'zh' ? '文章' : 'Articles'}
                instanceCount={isLoading ? '…' : feed.length}
            />
            {hasDocuments ? (
                <>
                    <div className="relative min-w-0 flex-1 sm:max-w-xs">
                        <svg className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" viewBox="0 0 32 32" aria-hidden="true">
                            <path d="M30 28.59L22.45 21A11 11 0 1 0 21 22.45L28.59 30zM5 14a9 9 0 1 1 9 9a9 9 0 0 1-9-9z" fill="currentColor" />
                        </svg>
                        <input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder={locale === 'zh' ? '按标题筛选' : 'Filter by title'}
                            spellCheck={false}
                            className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                        />
                    </div>
                    <button type="button" onClick={() => setFiltersOpen((open) => !open)} className="btn rounded-full lg:hidden">
                        {locale === 'zh' ? '筛选' : 'Filters'}
                        {activeFilterCount > 0 ? <span className="rounded-full bg-black px-1.5 text-xs text-white dark:bg-white dark:text-black">{activeFilterCount}</span> : null}
                    </button>
                    <label className="flex items-center gap-1.5 text-sm text-gray-500">
                        <span className="hidden sm:inline">{locale === 'zh' ? '排序' : 'Sort'}</span>
                        <select
                            value={sort}
                            onChange={(event) => setSort(event.target.value as DocSortKey)}
                            className="h-9 cursor-pointer rounded-full border border-gray-200 bg-white px-3 text-sm outline-none dark:border-gray-700 dark:bg-gray-950"
                        >
                            {sortOptions.map((option) => (
                                <option key={option.key} value={option.key}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </label>
                </>
            ) : (
                <div className="min-w-0 flex-1" />
            )}
        </div>
    )
}
