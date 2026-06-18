import { Search, X } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsLocale } from '../lib/locales'
import type { CardsSearchResult, SearchMode } from '../lib/cardsViewTypes'

export function CardsSearchBar({
    locale,
    query,
    setQuery,
    open,
    setOpen,
    mode,
    setMode,
    results,
    onReveal,
}: {
    locale: CardsLocale
    query: string
    setQuery: (query: string) => void
    open: boolean
    setOpen: (open: boolean) => void
    mode: SearchMode
    setMode: (mode: SearchMode) => void
    results: CardsSearchResult[]
    onReveal: (result: CardsSearchResult) => void
}) {
    const showDropdown = open && query.trim().length > 0 && results.length > 0
    return (
        <div className={styles.searchRow}>
            <div className={styles.searchRowInner}>
                <Search className={styles.searchIcon} />
                <input
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value)
                        setOpen(true)
                    }}
                    onFocus={() => setOpen(true)}
                    placeholder={locale.common.searchPlaceholder}
                    data-testid="ua-cards-search-input"
                />
                <div className={styles.searchModeToggle}>
                    <button type="button" className={mode === 'fuzzy' ? styles.searchModeActive : ''} onClick={() => setMode('fuzzy')}>
                        {locale.common.fuzzy}
                    </button>
                    <button type="button" className={mode === 'semantic' ? styles.searchModeActive : ''} onClick={() => setMode('semantic')}>
                        {locale.common.semantic}
                    </button>
                </div>
                {query.trim() && (
                    <span className={styles.searchCount}>
                        {results.length} {results.length === 1 ? locale.common.result : locale.common.results} ({mode === 'fuzzy' ? locale.common.fuzzy : locale.common.semantic})
                    </span>
                )}
                {query && (
                    <button type="button" onClick={() => setQuery('')} className={styles.iconButton} aria-label="Clear search">
                        <X />
                    </button>
                )}
            </div>
            {showDropdown && (
                <div className={styles.searchDropdown}>
                    {results.map((result) => (
                        <button
                            key={result.nodeId}
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => onReveal(result)}
                        >
                            <span className={styles.resultBadge}>{result.type}</span>
                            <span className={styles.resultMain}>{result.label}</span>
                            <span className={styles.resultDetail}>{result.detail}</span>
                            <span className={styles.relevanceBar}>
                                <span style={{ width: `${result.relevance}%` }} />
                            </span>
                            <span className={styles.resultScore}>{result.relevance}%</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}
