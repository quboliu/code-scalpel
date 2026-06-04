'use client'

import { useEffect, useState } from 'react'
import type { CandidateItem, CandidateQuery, ReferenceKindConfig } from './types'

/**
 * useCandidates — debounced (~200ms) candidate fetch across the registry's
 * `@` referenceKinds. Each kind's fetcher already normalises to the §A.3
 * `{items:[{id,name,meta}]}` shape; each surface registry owns its kind-specific
 * visibility rules. This hook fans out, tags each item with its kind, and
 * flattens for the popover.
 *
 * Mirrors draw's old useMentionCandidates debounce + cancel discipline, but is
 * registry-driven (no hard-coded kinds) and returns grouped results so the
 * popover can render kind sections.
 *
 * bare-`@`（trim 后空 query）也拉候选：传空 `q` + pageSize 给各 kind 的现有
 * fetcher，即开即见各 kind 前 N 个可见资产（scope 规则由 registry/API wrapper 固定）；
 * 键入后照旧按 query 过滤。后端零改动——`q` 本就可选（切片 5）。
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

export function mergeCandidatesByKind(groups: GroupedCandidate[][], maxTotal = MAX_TOTAL): GroupedCandidate[] {
    const merged: GroupedCandidate[] = []
    for (let offset = 0; merged.length < maxTotal; offset += 1) {
        let pushed = false
        for (const group of groups) {
            const item = group[offset]
            if (!item) continue
            merged.push(item)
            pushed = true
            if (merged.length >= maxTotal) break
        }
        if (!pushed) break
    }
    return merged
}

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
        // bare-`@`（trim 后空 query）也拉候选：传空 `q` 给各 fetcher，即开即见
        // 各 kind 前 N 个可见资产。空 query 时不必 debounce（无键入抖动），
        // 直接发；有 query 时照旧 ~200ms debounce 防抖。
        let cancelled = false
        const run = async () => {
            setLoading(true)
            try {
                const perKind = await Promise.all(
                    referenceKinds.map(async (cfg) => {
                        try {
                            // 空 query 传 undefined（api 层 `if (params.q)` 会跳过 q 参数）。
                            const res = await cfg.fetch({
                                q: trimmed.length === 0 ? '' : trimmed,
                                engine,
                                pageSize,
                            })
                            return res.items.map((item) => ({ kind: cfg.kind, item }))
                        } catch {
                            return [] as GroupedCandidate[]
                        }
                    }),
                )
                if (cancelled) return
                setCandidates(mergeCandidatesByKind(perKind, MAX_TOTAL))
            } finally {
                if (!cancelled) setLoading(false)
            }
        }
        const timer = setTimeout(run, trimmed.length === 0 ? 0 : DEBOUNCE_MS)
        return () => {
            cancelled = true
            clearTimeout(timer)
        }
        // referenceKinds is expected stable (memoised in the registry); engine /
        // pageSize / query drive re-fetch.
    }, [referenceKinds, query, engine, pageSize])

    return { candidates, loading }
}
