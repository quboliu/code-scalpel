'use client'

import { useEffect, useState } from 'react'
import type { CandidateItem, CandidateQuery, ReferenceKindConfig } from './types'

/**
 * useCandidates — debounced (~200ms) candidate fetch across the registry's
 * `@` referenceKinds. Each kind's fetcher already normalises to the §A.3
 * `{items:[{id,name,meta}]}` shape (with scope=mine baked in); this hook fans
 * out, tags each item with its kind, and flattens for the popover.
 *
 * Mirrors draw's old useMentionCandidates debounce + cancel discipline, but is
 * registry-driven (no hard-coded kinds) and returns grouped results so the
 * popover can render kind sections.
 */

export interface GroupedCandidate {
    kind: ReferenceKindConfig['kind']
    item: CandidateItem
}

export interface UseCandidatesResult {
    /** Flattened, kind-tagged candidates (capped). */
    candidates: GroupedCandidate[]
    loading: boolean
}

const DEBOUNCE_MS = 200
const MAX_TOTAL = 24

export function useCandidates(
    referenceKinds: ReferenceKindConfig[],
    query: string,
    extra: Pick<CandidateQuery, 'engine' | 'pageSize'> = {},
): UseCandidatesResult {
    const [candidates, setCandidates] = useState<GroupedCandidate[]>([])
    const [loading, setLoading] = useState(false)

    // engine is the only `extra` that changes meaningfully across keystrokes;
    // pull primitives out so the effect dep array stays stable.
    const engine = extra.engine
    const pageSize = extra.pageSize

    useEffect(() => {
        const trimmed = query.trim()
        // Empty query → show nothing (popover still opens on bare `@`; the row
        // hint covers the "type to search" state).
        if (trimmed.length === 0) {
            setCandidates([])
            setLoading(false)
            return
        }
        let cancelled = false
        const timer = setTimeout(async () => {
            setLoading(true)
            try {
                const perKind = await Promise.all(
                    referenceKinds.map(async (cfg) => {
                        try {
                            const res = await cfg.fetch({ q: trimmed, engine, pageSize })
                            return res.items.map((item) => ({ kind: cfg.kind, item }))
                        } catch {
                            return [] as GroupedCandidate[]
                        }
                    }),
                )
                if (cancelled) return
                setCandidates(perKind.flat().slice(0, MAX_TOTAL))
            } finally {
                if (!cancelled) setLoading(false)
            }
        }, DEBOUNCE_MS)
        return () => {
            cancelled = true
            clearTimeout(timer)
        }
        // referenceKinds is expected stable (memoised in the registry); engine /
        // pageSize / query drive re-fetch.
    }, [referenceKinds, query, engine, pageSize])

    return { candidates, loading }
}
