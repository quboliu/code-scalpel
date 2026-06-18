import { useCallback, useState } from 'react'

import type { SearchMode } from '../../lib/cardsViewTypes'

export function useCardsSearch() {
    const [query, setQuery] = useState('')
    const [searchMode, setSearchMode] = useState<SearchMode>('fuzzy')
    const [searchOpen, setSearchOpen] = useState(false)
    const closeSearch = useCallback(() => setSearchOpen(false), [])

    return {
        query,
        setQuery,
        searchMode,
        setSearchMode,
        searchOpen,
        setSearchOpen,
        closeSearch,
    }
}
