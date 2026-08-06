'use client'

import { useCallback, useEffect, useState } from 'react'
import { fetchCsApi, fetchCsRaw } from '@/lib/api'

/** Response shape mirrors pkg/api/diagramset/dto.go::DiagramSetResponse. */
export type DiagramSetRow = {
    id: string
    name: string
    engine: string
    source: string
    description?: string
    thumbnail?: string
    author?: string
    source_kind: 'builtin' | 'user' | 'ai_generated'
    visibility: 'private' | 'public'
    owner_id?: string
    tags: { namespace: 'auto' | 'user'; tag: string; weight: number; locked: boolean }[]
    latest_version_no?: number
    published_version_id?: string | null
    has_unpublished_changes?: boolean
    forked_from_id?: string | null
    forked_from_version_id?: string | null
    can_edit?: boolean
    created_at: string
    updated_at: string
}

export type DiagramListFilter = {
    q?: string
    engine?: string
    sourceKind?: 'builtin' | 'user' | 'ai_generated'
    tags?: string[]
    // 'public' = Market scope (published + builtin only); 'mine' = my-asset scope
    // (my own non-builtin diagrams: private drafts + published).
    scope?: 'public' | 'mine'
    page?: number
    pageSize?: number
}

/**
 * useDiagramSets — list + filter Diagram Sets, with debounced refresh on filter change.
 *
 * For now: stateless GET; mutations (delete / patch / reindex) live as
 * callable helpers so call sites can mix-and-match without re-running the list.
 */
export function useDiagramSets(filter: DiagramListFilter) {
    const [items, setItems] = useState<DiagramSetRow[]>([])
    const [total, setTotal] = useState(0)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [revision, setRevision] = useState(0)

    const refetch = useCallback(() => setRevision((r) => r + 1), [])

    useEffect(() => {
        let cancelled = false
        const timer = setTimeout(async () => {
            setLoading(true)
            setError(null)
            try {
                const params = new URLSearchParams()
                if (filter.q) params.set('q', filter.q)
                if (filter.engine) params.set('engine', filter.engine)
                if (filter.sourceKind) params.set('source_kind', filter.sourceKind)
                if (filter.tags && filter.tags.length) params.set('tags', filter.tags.join(','))
                if (filter.scope) params.set('scope', filter.scope)
                if (filter.page) params.set('page', String(filter.page))
                if (filter.pageSize) params.set('page_size', String(filter.pageSize))
                const query = params.toString()
                const data = await fetchCsApi<{ items?: DiagramSetRow[]; total?: number }>(
                    `/diagrams${query ? `?${query}` : ''}`,
                )
                if (cancelled) return
                setItems(Array.isArray(data?.items) ? data.items : [])
                setTotal(typeof data?.total === 'number' ? data.total : 0)
            } catch (err) {
                if (!cancelled) setError(err instanceof Error ? err.message : String(err))
            } finally {
                if (!cancelled) setLoading(false)
            }
        }, 150)
        return () => {
            cancelled = true
            clearTimeout(timer)
        }
    }, [
        filter.q,
        filter.engine,
        filter.sourceKind,
        filter.tags?.join(','),
        filter.scope,
        filter.page,
        filter.pageSize,
        revision,
    ])

    return { items, total, loading, error, refetch }
}

// --- one-off mutation helpers (no caching layer, callers refetch if needed) ---

export async function deleteDiagramSet(id: string): Promise<void> {
    await fetchCsRaw(`/diagrams/${id}`, {
        method: 'DELETE',
    })
}

export async function reindexDiagramSet(id: string): Promise<{ job_id: string; status: string }> {
    const res = await fetchCsRaw(`/diagrams/${id}/reindex`, {
        method: 'POST',
    })
    return res.json()
}

export type UpdateDiagramPayload = {
    name?: string
    engine?: string
    description?: string
    source?: string
    thumbnail?: string
    tags?: { tag: string; weight?: number }[]
}

/** Mirror of pkg/api/diagramset/dto.go::CreateDiagramSetRequest.
 *  服务端会强制把 sourceKind 设为 user，前端无需传。
 *  tags 字段对齐 DiagramTagInput{tag, weight}，仅 user-namespace 写入。 */
export type CreateDiagramSetRequest = {
    name: string
    engine: string
    source: string
    description?: string
    thumbnail?: string
    tags?: { tag: string; weight?: number }[]
}

export async function createDiagramSet(payload: CreateDiagramSetRequest): Promise<DiagramSetRow> {
    return fetchCsApi<DiagramSetRow>(`/diagrams`, {
        method: 'POST',
        body: JSON.stringify(payload),
    })
}

export async function updateDiagramSet(id: string, payload: UpdateDiagramPayload): Promise<DiagramSetRow> {
    return fetchCsApi<DiagramSetRow>(`/diagrams/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
    })
}
