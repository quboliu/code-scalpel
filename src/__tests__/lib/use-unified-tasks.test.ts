import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { taskStopKey, UNIFIED_TASK_SOURCES, useUnifiedTasks } from '@/lib/tasks/useUnifiedTasks'
import { isActiveStatus, type UnifiedTask } from '@/lib/tasks/types'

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

describe('useUnifiedTasks stopTask (P38 #3)', () => {
    const cancelMock = vi.mocked(api.agent.cancel)

    function makeTask(overrides: Partial<UnifiedTask> = {}): UnifiedTask {
        return {
            kind: 'agent',
            id: 'session-1',
            status: 'running',
            rawStatus: 'running',
            meta: [],
            canStop: true,
            ...overrides,
        }
    }

    beforeEach(() => {
        queryMocks.results = UNIFIED_TASK_SOURCES.map(() => queryResult())
        queryMocks.useQueries.mockReset().mockImplementation(() => queryMocks.results)
        queryMocks.invalidateQueries.mockReset()
        cancelMock.mockReset()
    })

    it('resolves true, invalidates active sessions and records no error on success', async () => {
        cancelMock.mockResolvedValue({ status: 'cancelled' })
        const { result } = renderHook(() => useUnifiedTasks())

        let outcome: boolean | undefined
        await act(async () => {
            outcome = await result.current.stopTask(makeTask())
        })

        expect(outcome).toBe(true)
        expect(cancelMock).toHaveBeenCalledTimes(1)
        expect(cancelMock).toHaveBeenCalledWith('session-1')
        expect(queryMocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['active-sessions'] })
        expect(result.current.stopErrors).toEqual({})
        expect(result.current.stoppingTasks.size).toBe(0)
    })

    it('exposes the pending key while the mutation is in flight', async () => {
        let release: (() => void) | undefined
        cancelMock.mockReturnValue(new Promise<{ status: string }>((resolve) => {
            release = () => resolve({ status: 'cancelled' })
        }))
        const { result } = renderHook(() => useUnifiedTasks())

        let pending: Promise<boolean> | undefined
        act(() => {
            pending = result.current.stopTask(makeTask())
        })
        expect(result.current.stoppingTasks.has('agent:session-1')).toBe(true)

        await act(async () => {
            release?.()
            await pending
        })
        expect(result.current.stoppingTasks.size).toBe(0)
    })

    it('keeps the failure observable and clears it on a successful retry', async () => {
        const failure = new Error('cancel rejected')
        cancelMock.mockRejectedValueOnce(failure)
        const { result } = renderHook(() => useUnifiedTasks())
        const task = makeTask()

        let first: boolean | undefined
        await act(async () => {
            first = await result.current.stopTask(task)
        })
        // 失败绝不误报成功：resolve false + 错误按 key 保留 + 不做 invalidate
        expect(first).toBe(false)
        expect(result.current.stopErrors['agent:session-1']).toBe(failure)
        expect(result.current.stoppingTasks.size).toBe(0)
        expect(queryMocks.invalidateQueries).not.toHaveBeenCalled()

        cancelMock.mockResolvedValueOnce({ status: 'cancelled' })
        let second: boolean | undefined
        await act(async () => {
            second = await result.current.stopTask(task)
        })
        expect(second).toBe(true)
        expect(result.current.stopErrors).toEqual({})
        expect(queryMocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['active-sessions'] })
    })

    it('refuses tasks that cannot stop or have no cancel endpoint without calling the API', async () => {
        const { result } = renderHook(() => useUnifiedTasks())

        for (const task of [
            makeTask({ canStop: false }),
            makeTask({ kind: 'analysis' }),
            makeTask({ kind: 'profile-card' }),
            makeTask({ kind: 'routine' }),
        ]) {
            let outcome: boolean | undefined
            await act(async () => {
                outcome = await result.current.stopTask(task)
            })
            expect(outcome).toBe(false)
        }
        expect(cancelMock).not.toHaveBeenCalled()
        expect(result.current.stopErrors).toEqual({})
        expect(queryMocks.invalidateQueries).not.toHaveBeenCalled()
    })

    it('rejects a concurrent duplicate dispatch for the same key', async () => {
        let release: (() => void) | undefined
        cancelMock.mockReturnValue(new Promise<{ status: string }>((resolve) => {
            release = () => resolve({ status: 'cancelled' })
        }))
        const { result } = renderHook(() => useUnifiedTasks())
        const task = makeTask()

        let firstPending: Promise<boolean> | undefined
        let duplicate: boolean | undefined
        act(() => {
            firstPending = result.current.stopTask(task)
        })
        await act(async () => {
            duplicate = await result.current.stopTask(task)
        })
        expect(duplicate).toBe(false)
        expect(cancelMock).toHaveBeenCalledTimes(1)

        await act(async () => {
            release?.()
            await firstPending
        })
        expect(result.current.stoppingTasks.size).toBe(0)
    })

    it('derives the stop key as `${kind}:${id}`', () => {
        expect(taskStopKey({ kind: 'agent', id: 'abc' })).toBe('agent:abc')
        expect(taskStopKey(makeTask({ kind: 'routine', id: 'r-1' }))).toBe('routine:r-1')
    })
})

describe('useUnifiedTasks profile-card canStop root fix (T9-D)', () => {
    const cancelMock = vi.mocked(api.agent.cancel)

    function seedProfileCards(active: Array<Record<string, unknown>>) {
        queryMocks.results[2] = queryResult({
            data: { active, stale: [], recent: [] },
        })
    }

    function makeProfileCardJob(overrides: Record<string, unknown> = {}) {
        return {
            id: 'pc-1',
            project_id: 'project-1',
            project_name: 'alpha',
            status: 'running',
            is_stale: false,
            created_at: '2026-07-20T00:00:00Z',
            locale: 'zh',
            last_phase: 'render',
            attempts: 1,
            ...overrides,
        }
    }

    beforeEach(() => {
        queryMocks.results = UNIFIED_TASK_SOURCES.map(() => queryResult())
        queryMocks.useQueries.mockReset().mockImplementation(() => queryMocks.results)
        queryMocks.invalidateQueries.mockReset()
        cancelMock.mockReset()
    })

    it('normalizes active profile-card jobs as canStop=false at the single source of truth', () => {
        seedProfileCards([
            makeProfileCardJob(),
            makeProfileCardJob({ id: 'pc-2', status: 'pending' }),
        ])

        const { result } = renderHook(() => useUnifiedTasks())

        const cards = result.current.tasks.filter((task) => task.kind === 'profile-card')
        expect(cards).toHaveLength(2)
        for (const card of cards) {
            expect(isActiveStatus(card.status)).toBe(true)
            expect(card.canStop).toBe(false)
        }
    })

    it('keeps active agent sessions stoppable (real cancel endpoint preserved)', () => {
        queryMocks.results[3] = queryResult({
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

        const agentTask = result.current.tasks.find((task) => task.kind === 'agent')
        expect(agentTask?.canStop).toBe(true)
    })

    it('never dispatches agent cancel for a normalized active profile-card task', async () => {
        seedProfileCards([makeProfileCardJob()])

        const { result } = renderHook(() => useUnifiedTasks())
        const card = result.current.tasks.find((task) => task.kind === 'profile-card')
        expect(card).toBeDefined()

        let outcome: boolean | undefined
        await act(async () => {
            outcome = await result.current.stopTask(card as UnifiedTask)
        })

        expect(outcome).toBe(false)
        expect(cancelMock).not.toHaveBeenCalled()
        expect(result.current.stopErrors).toEqual({})
        expect(result.current.stoppingTasks.size).toBe(0)
        expect(queryMocks.invalidateQueries).not.toHaveBeenCalled()
    })
})
