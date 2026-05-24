'use client'

import { useEffect, useState } from 'react'
import { resolveApiBase } from '@/lib/api'
import type { MentionCandidate } from '../lib/types'

/**
 * useMentionCandidates supplies the @ popover with up-to-date candidates
 * filtered by the user's current query.
 *
 * Sources by kind:
 *   - @diagram → calls `${resolveApiBase()}/diagrams?q=...` (P1-β endpoint)
 *   - @project → calls `${resolveApiBase()}/projects?q=...` (existing project list)
 *   - @symbol  → P6 hookup; for now returns a single hint candidate
 *   - @file    → P6 hookup; same hint behaviour
 *
 * Debounces by 200ms — the popover would feel laggy below that on remote APIs.
 */
export function useMentionCandidates(query: string, activeProjectId: string | null) {
    const [candidates, setCandidates] = useState<MentionCandidate[]>([])
    const [loading, setLoading] = useState(false)

    useEffect(() => {
        const trimmed = query.trim()
        if (trimmed.length === 0) {
            setCandidates([])
            return
        }
        let cancelled = false
        const timer = setTimeout(async () => {
            setLoading(true)
            try {
                const all = await Promise.all([
                    fetchDiagrams(trimmed),
                    fetchProjects(trimmed),
                    Promise.resolve(stubSymbols(trimmed, activeProjectId)),
                    Promise.resolve(stubFiles(trimmed, activeProjectId)),
                ])
                if (cancelled) return
                setCandidates(all.flat().slice(0, 16))
            } finally {
                if (!cancelled) setLoading(false)
            }
        }, 200)
        return () => {
            cancelled = true
            clearTimeout(timer)
        }
    }, [query, activeProjectId])

    return { candidates, loading }
}

async function fetchDiagrams(q: string): Promise<MentionCandidate[]> {
    try {
        const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null
        const res = await fetch(`${resolveApiBase()}/diagrams?q=${encodeURIComponent(q)}&page_size=8`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!res.ok) return []
        const data = await res.json()
        const items = Array.isArray(data?.items) ? data.items : []
        return items.map((d: { id: string; name: string; engine: string }) => ({
            kind: 'diagram' as const,
            value: d.id,
            label: d.name,
            sub: d.engine,
        }))
    } catch {
        return []
    }
}

async function fetchProjects(q: string): Promise<MentionCandidate[]> {
    try {
        const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null
        const res = await fetch(`${resolveApiBase()}/projects?q=${encodeURIComponent(q)}&page_size=8`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!res.ok) return []
        const data = await res.json()
        const items = Array.isArray(data?.items)
            ? data.items
            : Array.isArray(data)
              ? data
              : Array.isArray(data?.projects)
                ? data.projects
                : []
        return items.map((p: { id: string; name: string; language?: string }) => ({
            kind: 'project' as const,
            value: p.id,
            label: p.name,
            sub: p.language ?? '',
        }))
    } catch {
        return []
    }
}

function stubSymbols(q: string, projectId: string | null): MentionCandidate[] {
    // P6 will wire this to /api/v1/projects/:id/entities?q=... — until then we
    // surface a single helpful candidate so the popover doesn't look broken
    // when users type "@sym...".
    if (!q) return []
    return [
        {
            kind: 'symbol',
            value: q,
            label: `@symbol:${q}`,
            sub: projectId ? '需选中项目；P6 将接入实体搜索' : 'P6 将接入实体搜索',
        },
    ]
}

function stubFiles(q: string, projectId: string | null): MentionCandidate[] {
    if (!q) return []
    return [
        {
            kind: 'file',
            value: q,
            label: `@file:${q}`,
            sub: projectId ? '需选中项目；P6 将接入文件搜索' : 'P6 将接入文件搜索',
        },
    ]
}
