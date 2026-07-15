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
    sectionKey?: string
    sectionLabel?: string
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

export type CandidateFetchGroup = {
    section?: ReferenceKindConfig['section']
    items: GroupedCandidate[]
}

/**
 * Opt-in sections 按 registry 顺序连续排列；旧的无 section kind 仍交给
 * `mergeCandidatesByKind` round-robin，从而保留原有防饥饿顺序。
 */
export function mergeCandidatesWithSections(
    groups: CandidateFetchGroup[],
    maxTotal = MAX_TOTAL,
): GroupedCandidate[] {
    if (!groups.some((group) => group.section)) {
        return mergeCandidatesByKind(groups.map((group) => group.items), maxTotal)
    }

    const sectionOrder: string[] = []
    const sectionItems = new Map<string, GroupedCandidate[]>()
    for (const group of groups) {
        if (!group.section) continue
        if (!sectionItems.has(group.section.key)) {
            sectionOrder.push(group.section.key)
            sectionItems.set(group.section.key, [])
        }
        sectionItems.get(group.section.key)?.push(...group.items)
    }

    const sectioned = sectionOrder
        .flatMap((key) => sectionItems.get(key) ?? [])
        .slice(0, maxTotal)
    // S4b sections 是加法式配额；不拿走旧 kind 原有的 round-robin 上限。
    // 因此 opt-in surface 最多返回 sectioned + legacy 各 maxTotal 条。
    const legacy = mergeCandidatesByKind(
        groups.filter((group) => !group.section).map((group) => group.items),
        maxTotal,
    )
    return [...sectioned, ...legacy]
}

export function useCandidates(
    referenceKinds: ReferenceKindConfig[],
    query: string,
    extra: Pick<CandidateQuery, 'engine' | 'pageSize'> & {
        enabled?: boolean
        isolateKinds?: boolean
    } = {},
): UseCandidatesResult {
    const [candidates, setCandidates] = useState<GroupedCandidate[]>([])
    const [loading, setLoading] = useState(false)

    // engine is the only `extra` that changes meaningfully across keystrokes;
    // pull primitives out so the effect dep array stays stable.
    const engine = extra.engine
    const pageSize = extra.pageSize
    const enabled = extra.enabled ?? true

    useEffect(() => {
        if (!enabled) {
            setCandidates((current) => (current.length === 0 ? current : []))
            setLoading(false)
            return
        }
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
                            return {
                                section: cfg.section,
                                items: res.items.map((item) => ({
                                    kind: cfg.kind,
                                    item,
                                    sectionKey: cfg.section?.key,
                                    sectionLabel: cfg.section?.label,
                                })),
                            } satisfies CandidateFetchGroup
                        } catch {
                            return { section: cfg.section, items: [] } satisfies CandidateFetchGroup
                        }
                    }),
                )
                if (cancelled) return
                const hasSections = perKind.some((group) => group.section)
                const mergeLimit = hasSections ? Math.max(MAX_TOTAL, pageSize ?? 0) : MAX_TOTAL
                setCandidates(mergeCandidatesWithSections(perKind, mergeLimit))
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
    }, [referenceKinds, query, engine, pageSize, enabled])

    // registry/tab 切换的首个 render 不能暴露上一组已缓存的候选，
    // 否则新请求返回前可能把旧 kind 误选进当前 tab。
    const visibleCandidates = extra.isolateKinds
        ? candidates.filter((candidate) =>
              referenceKinds.some((config) => config.kind === candidate.kind),
          )
        : candidates
    return { candidates: visibleCandidates, loading }
}
