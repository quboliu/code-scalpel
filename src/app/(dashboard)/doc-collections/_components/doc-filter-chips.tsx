import type { Locale } from '@/lib/i18n'
import type { DocLibraryState } from './use-doc-library'

const chipClass =
    'inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-700 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300'
const chipX = (
    <svg width="9" height="9" viewBox="0 0 10 10" className="text-gray-400" aria-hidden="true">
        <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
)

export function DocFilterChips({ library, locale }: { library: DocLibraryState; locale: Locale }) {
    if (!library.hasDocuments || library.activeFilterCount === 0) return null
    const { source, setSource, sourceLabel, activeTags, toggleTag, activeVis, toggleVisibility, visibilityLabel, search, setSearch, clearAllFilters } = library

    return (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {source !== 'all' ? (
                <button onClick={() => setSource('all')} className={chipClass}>
                    <span className="text-gray-400">{locale === 'zh' ? '来源' : 'Source'}:</span>
                    {sourceLabel}
                    {chipX}
                </button>
            ) : null}
            {Array.from(activeTags).map((tag) => (
                <button key={tag} onClick={() => toggleTag(tag)} className={chipClass}>
                    {tag}
                    {chipX}
                </button>
            ))}
            {Array.from(activeVis).map((visibility) => (
                <button key={visibility} onClick={() => toggleVisibility(visibility)} className={chipClass}>
                    <span className="text-gray-400">{locale === 'zh' ? '可见性' : 'Visibility'}:</span>
                    {visibilityLabel(visibility)}
                    {chipX}
                </button>
            ))}
            {search.trim() ? (
                <button onClick={() => setSearch('')} className={chipClass}>
                    “{search.trim()}”
                    {chipX}
                </button>
            ) : null}
            <button onClick={clearAllFilters} className="px-1 text-xs text-blue-600 hover:underline dark:text-blue-400">
                {locale === 'zh' ? '清除全部' : 'Clear all'}
            </button>
        </div>
    )
}
