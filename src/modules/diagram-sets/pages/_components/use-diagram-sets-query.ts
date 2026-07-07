'use client'

import { useState } from 'react'

export interface DiagramSetsQueryState {
    q: string
    setQ: (value: string) => void
    engine: string
    setEngine: (value: string | ((current: string) => string)) => void
    sourceKind: string
    setSourceKind: (value: string | ((current: string) => string)) => void
    selectedTags: string[]
    setSelectedTags: (value: string[] | ((current: string[]) => string[])) => void
    toggleTag: (tag: string) => void
}

/**
 * Owns the query params that drive the server-side `useDiagramSets(...)` fetch
 * (q / engine / sourceKind / tags). Split out from `useDiagramSetsFacets` because
 * this state must exist *before* the fetch runs, while facets are derived *after*
 * `items` comes back.
 */
export function useDiagramSetsQuery(): DiagramSetsQueryState {
    const [q, setQ] = useState('')
    const [engine, setEngine] = useState<string>('')
    const [sourceKind, setSourceKind] = useState<string>('')
    const [selectedTags, setSelectedTags] = useState<string[]>([])

    const toggleTag = (tag: string) => {
        setSelectedTags((prev) =>
            prev.includes(tag) ? prev.filter((value) => value !== tag) : [...prev, tag],
        )
    }

    return { q, setQ, engine, setEngine, sourceKind, setSourceKind, selectedTags, setSelectedTags, toggleTag }
}
