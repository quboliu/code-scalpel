'use client'

import { useCallback, useEffect, useState } from 'react'
import { resolveApiBase } from '@/lib/api'

/** 项目通用约定：JWT 存在 localStorage 'token'，按 Bearer 注入 Authorization header。
 *  与 lib/api.ts::fetchRaw 一致。SSR 没有 localStorage，返回空对象。 */
function authHeaders(): Record<string, string> {
    if (typeof window === 'undefined') return {}
    const token = window.localStorage.getItem('token')
    return token ? { Authorization: `Bearer ${token}` } : {}
}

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
                // 与 lib/api.ts::fetchRaw 一致：仅用 Bearer token，不使用 cookie credentials。
                // 之前 `credentials: 'include'` + server CORS 默认 AllowCredentials=false →
                // 浏览器丢弃响应抛 "Failed to fetch"（CORS spec 强制要求）。
                const res = await fetch(`${resolveApiBase()}/diagrams?${params.toString()}`, {
                    headers: { ...authHeaders() },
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
        filter.scope,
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
        headers: { ...authHeaders() },
    })
    if (!res.ok && res.status !== 204) {
        throw new Error(`delete failed: HTTP ${res.status}`)
    }
}

export async function reindexDiagramSet(id: string): Promise<{ job_id: string; status: string }> {
    const res = await fetch(`${resolveApiBase()}/diagrams/${id}/reindex`, {
        method: 'POST',
        headers: { ...authHeaders() },
    })
    if (!res.ok && res.status !== 202) {
        throw new Error(`reindex failed: HTTP ${res.status}`)
    }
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
    const res = await fetch(`${resolveApiBase()}/diagrams`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(payload),
    })
    if (!res.ok) {
        throw new Error(`create failed: HTTP ${res.status}`)
    }
    return res.json()
}

export async function updateDiagramSet(id: string, payload: UpdateDiagramPayload): Promise<DiagramSetRow> {
    const res = await fetch(`${resolveApiBase()}/diagrams/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(payload),
    })
    if (!res.ok) {
        throw new Error(`update failed: HTTP ${res.status}`)
    }
    return res.json()
}
