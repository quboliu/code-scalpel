'use client'

import { useCallback, useEffect, useState } from 'react'
import { resolveApiBase } from '@/lib/api'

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
    tags: { namespace: 'auto' | 'user'; tag: string; weight: number; locked: boolean }[]
    created_at: string
    updated_at: string
}

export type DiagramListFilter = {
    q?: string
    engine?: string
    sourceKind?: 'builtin' | 'user' | 'ai_generated'
    tags?: string[]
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
                if (filter.page) params.set('page', String(filter.page))
                if (filter.pageSize) params.set('page_size', String(filter.pageSize))
                const res = await fetch(`${resolveApiBase()}/diagrams?${params.toString()}`, {
                    credentials: 'include',
                })
                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`)
                }
                const data = await res.json()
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
        filter.page,
        filter.pageSize,
        revision,
    ])

    return { items, total, loading, error, refetch }
}

// --- one-off mutation helpers (no caching layer, callers refetch if needed) ---

export async function deleteDiagramSet(id: string): Promise<void> {
    const res = await fetch(`${resolveApiBase()}/diagrams/${id}`, {
        method: 'DELETE',
        credentials: 'include',
    })
    if (!res.ok && res.status !== 204) {
        throw new Error(`delete failed: HTTP ${res.status}`)
    }
}

export async function reindexDiagramSet(id: string): Promise<{ job_id: string; status: string }> {
    const res = await fetch(`${resolveApiBase()}/diagrams/${id}/reindex`, {
        method: 'POST',
        credentials: 'include',
    })
    if (!res.ok && res.status !== 202) {
        throw new Error(`reindex failed: HTTP ${res.status}`)
    }
    return res.json()
}

export type UpdateDiagramPayload = {
    name?: string
    description?: string
    source?: string
    thumbnail?: string
    tags?: { tag: string; weight?: number }[]
}

export async function updateDiagramSet(id: string, payload: UpdateDiagramPayload): Promise<DiagramSetRow> {
    const res = await fetch(`${resolveApiBase()}/diagrams/${id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    })
    if (!res.ok) {
        throw new Error(`update failed: HTTP ${res.status}`)
    }
    return res.json()
}
