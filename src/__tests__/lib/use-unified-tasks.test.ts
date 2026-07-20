import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { UNIFIED_TASK_SOURCES, useUnifiedTasks } from '@/lib/tasks/useUnifiedTasks'

const queryMocks = vi.hoisted(() => ({
    results: [] as unknown[],
    useQueries: vi.fn(),
    invalidateQueries: vi.fn(),
}))

vi.mock('@tanstack/react-query', () => ({
    useQueries: (config: unknown) => queryMocks.useQueries(config),
    useQueryClient: () => ({ invalidateQueries: queryMocks.invalidateQueries }),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({ t: (key: string) => key }),
}))

vi.mock('@/lib/api', () => ({
    api: {
        agent: { cancel: vi.fn(), listActiveSessions: vi.fn() },
        observability: { get: vi.fn(), getAgent: vi.fn(), getProfileCards: vi.fn() },
        routines: { recentRuns: vi.fn() },
    },
}))

function queryResult(overrides: Record<string, unknown> = {}) {
    return {
        data: undefined,
        error: null,
        isLoading: false,
        isFetching: false,
        refetch: vi.fn().mockResolvedValue({}),
        ...overrides,
    }
}

describe('useUnifiedTasks source health', () => {
    beforeEach(() => {
        queryMocks.results = UNIFIED_TASK_SOURCES.map(() => queryResult())
        queryMocks.useQueries.mockReset().mockImplementation(() => queryMocks.results)
        queryMocks.invalidateQueries.mockReset()
    })

    it('classifies a failed source without data as unavailable while preserving healthy sources', () => {
        const failure = new Error('overview unavailable')
        queryMocks.results[0] = queryResult({ error: failure })
        queryMocks.results[1] = queryResult({ data: { recent: [] } })

        const { result } = renderHook(() => useUnifiedTasks())

        expect(result.current.errorsBySource).toEqual({ overview: failure })
        expect(result.current.unavailableSources).toEqual(['overview'])
        expect(result.current.staleSources).toEqual([])
        expect(result.current.error).toBeNull()
    })

    it('classifies a background failure with retained data as stale and keeps its tasks', () => {
        const failure = new Error('live refresh failed')
        queryMocks.results[3] = queryResult({
            error: failure,
            data: {
                sessions: [{
                    id: 'session-1',
                    project_id: 'project-1',
                    status: 'running',
                    task_type: 'analysis',
                    strategy: 'free',
                    step_count: 2,
                    created_at: '2026-07-20T00:00:00Z',
                }],
            },
        })

        const { result } = renderHook(() => useUnifiedTasks())

        expect(result.current.errorsBySource).toEqual({ activeSessions: failure })
        expect(result.current.unavailableSources).toEqual([])
        expect(result.current.staleSources).toEqual(['activeSessions'])
        expect(result.current.tasks.map((task) => task.id)).toEqual(['session-1'])
    })

    it('does not mark an initial loading source as unavailable before an error exists', () => {
        queryMocks.results[0] = queryResult({ isLoading: true, isFetching: true })

        const { result } = renderHook(() => useUnifiedTasks())

        expect(result.current.errorsBySource).toEqual({})
        expect(result.current.unavailableSources).toEqual([])
        expect(result.current.staleSources).toEqual([])
        expect(result.current.isLoading).toBe(true)
    })

    it('keeps the polling budget and resolves refresh only after all five sources finish', async () => {
        let releaseFirst: (() => void) | undefined
        const firstRefresh = new Promise<void>((resolve) => { releaseFirst = resolve })
        queryMocks.results = UNIFIED_TASK_SOURCES.map((_, index) => queryResult({
            refetch: index === 0
                ? vi.fn().mockReturnValue(firstRefresh)
                : vi.fn().mockResolvedValue({}),
        }))

        const { result } = renderHook(() => useUnifiedTasks())
        const config = queryMocks.useQueries.mock.calls[0]?.[0] as {
            queries: Array<{ refetchInterval: number }>
        }
        expect(config.queries.map((query) => query.refetchInterval)).toEqual([15000, 15000, 15000, 3000, 15000])

        let settled = false
        const refresh = result.current.refetch().then(() => { settled = true })
        await Promise.resolve()
        expect(settled).toBe(false)
        for (const source of queryMocks.results) {
            expect((source as { refetch: ReturnType<typeof vi.fn> }).refetch).toHaveBeenCalledTimes(1)
        }

        releaseFirst?.()
        await refresh
        expect(settled).toBe(true)
    })
})
