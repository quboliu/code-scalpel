import { useI18n, type Locale } from '@/lib/i18n'
import type { DocLibraryState } from './use-doc-library'

const chipClass =
    'inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-700 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300'
const chipX = (
    <svg width="9" height="9" viewBox="0 0 10 10" className="text-gray-400" aria-hidden="true">
        <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
)

export function DocFilterChips({ library, locale }: { library: DocLibraryState; locale: Locale }) {
    const { t } = useI18n()
    if (!library.hasDocuments || library.activeFilterCount === 0) return null
    const { source, setSource, sourceLabel, activeTags, toggleTag, activeVis, toggleVisibility, visibilityLabel, search, setSearch, clearAllFilters } = library
    // T8-G：chip 的移除动作补本地化 aria-label（可视文本不足以表达「移除」语义）。
    const removeLabel = (label: string) => t('docCollections.removeFilter', { label })

    return (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {source !== 'all' ? (
                <button onClick={() => setSource('all')} className={chipClass} aria-label={removeLabel(`${locale === 'zh' ? '来源' : 'Source'}: ${sourceLabel}`)}>
                    <span className="text-gray-400">{locale === 'zh' ? '来源' : 'Source'}:</span>
                    {sourceLabel}
                    {chipX}
                </button>
            ) : null}
            {Array.from(activeTags).map((tag) => (
                <button key={tag} onClick={() => toggleTag(tag)} className={chipClass} aria-label={removeLabel(tag)}>
                    {tag}
                    {chipX}
                </button>
            ))}
            {Array.from(activeVis).map((visibility) => (
                <button key={visibility} onClick={() => toggleVisibility(visibility)} className={chipClass} aria-label={removeLabel(`${locale === 'zh' ? '可见性' : 'Visibility'}: ${visibilityLabel(visibility)}`)}>
                    <span className="text-gray-400">{locale === 'zh' ? '可见性' : 'Visibility'}:</span>
                    {visibilityLabel(visibility)}
                    {chipX}
                </button>
            ))}
            {search.trim() ? (
                <button onClick={() => setSearch('')} className={chipClass} aria-label={removeLabel(`“${search.trim()}”`)}>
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
