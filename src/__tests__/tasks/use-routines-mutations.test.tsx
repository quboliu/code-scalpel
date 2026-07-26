import type { PropsWithChildren } from 'react'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Routine } from '@/lib/api'
import { useRoutines } from '@/app/(dashboard)/tasks/routines/_components/use-routines'

const mocks = vi.hoisted(() => ({
    list: vi.fn(),
    recentRuns: vi.fn(),
    update: vi.fn(),
    trigger: vi.fn(),
    remove: vi.fn(),
    fork: vi.fn(),
    push: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
    api: {
        routines: {
            list: mocks.list,
            recentRuns: mocks.recentRuns,
            update: mocks.update,
            trigger: mocks.trigger,
            remove: mocks.remove,
            fork: mocks.fork,
        },
    },
}))

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mocks.push }),
}))

vi.mock('sonner', () => ({
    toast: {
        success: mocks.toastSuccess,
        error: mocks.toastError,
    },
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        t: (key: string) => key,
    }),
}))

const copiedRoutine: Routine = {
    id: 'routine-copy',
    owner_id: 'current-user',
    name: 'Copied routine',
    origin: 'user',
    visibility: 'private',
    kind: 'agentic',
    side_effect_level: 'A',
    schedule_kind: 'interval',
    schedule_expr: '1h',
    timezone: 'UTC',
    repeat_done: 0,
    state: 'enabled',
    consecutive_failures: 0,
    created_at: '2026-07-20T00:00:00Z',
    updated_at: '2026-07-20T00:00:00Z',
}

function renderUseRoutines() {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    })
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries')
    const wrapper = ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const rendered = renderHook(() => useRoutines(), { wrapper })
    return { ...rendered, invalidateQueries }
}

async function settleRejectedMutation(run: () => Promise<unknown>) {
    await act(async () => {
        try {
            await run()
        } catch {
            // mutateAsync intentionally rethrows after the hook has emitted its user-facing toast.
        }
    })
}

describe('useRoutines mutation feedback', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.list.mockResolvedValue({ routines: [] })
        mocks.recentRuns.mockResolvedValue({ runs: [] })
        mocks.update.mockResolvedValue(copiedRoutine)
        mocks.trigger.mockResolvedValue({})
        mocks.remove.mockResolvedValue(undefined)
        mocks.fork.mockResolvedValue(copiedRoutine)
    })

    afterEach(() => cleanup())

    it('refreshes recent runs and reports success after a manual trigger', async () => {
        const { result, invalidateQueries } = renderUseRoutines()

        await act(async () => {
            await result.current.trigger.mutateAsync('routine-a')
        })

        expect(mocks.trigger).toHaveBeenCalledWith('routine-a')
        expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['routine-recent-runs'] })
        expect(mocks.toastSuccess).toHaveBeenCalledWith('tasks.routines.triggerSuccess')
    })

    it('adds a detail action to the fork success toast', async () => {
        const { result } = renderUseRoutines()

        await act(async () => {
            await result.current.fork.mutateAsync(copiedRoutine)
        })

        expect(mocks.fork).toHaveBeenCalledWith(copiedRoutine.id)
        expect(mocks.toastSuccess).toHaveBeenCalledTimes(1)
        const [message, options] = mocks.toastSuccess.mock.calls[0] as [
            string,
            { action: { label: string; onClick: () => void } },
        ]
        expect(message).toBe('tasks.routines.forkSuccess')
        expect(options.action.label).toBe('tasks.routines.forkView')

        act(() => options.action.onClick())
        expect(mocks.push).toHaveBeenCalledWith('/tasks/routines/routine-copy')
    })

    it('surfaces server messages and localized fallbacks for all mutation failures', async () => {
        mocks.update.mockRejectedValueOnce(new Error('State API rejected the update'))
        mocks.trigger.mockRejectedValueOnce({ code: 'trigger_failed' })
        mocks.remove.mockRejectedValueOnce(null)
        mocks.fork.mockRejectedValueOnce({ code: 'fork_failed' })
        const { result } = renderUseRoutines()

        await settleRejectedMutation(() => result.current.setState.mutateAsync({ id: 'routine-a', state: 'paused' }))
        await settleRejectedMutation(() => result.current.trigger.mutateAsync('routine-a'))
        await settleRejectedMutation(() => result.current.remove.mutateAsync('routine-a'))
        await settleRejectedMutation(() => result.current.fork.mutateAsync(copiedRoutine))

        expect(mocks.toastError).toHaveBeenNthCalledWith(1, 'State API rejected the update')
        expect(mocks.toastError).toHaveBeenNthCalledWith(2, 'tasks.routines.triggerFailed')
        expect(mocks.toastError).toHaveBeenNthCalledWith(3, 'tasks.routines.deleteFailed')
        expect(mocks.toastError).toHaveBeenNthCalledWith(4, 'tasks.routines.forkFailed')
    })

    it('groups the single recent-runs query by routine without per-routine fetches', async () => {
        mocks.recentRuns.mockResolvedValue({
            runs: [
                { id: 'run-1', routine_id: 'routine-a', status: 'success', duration_ms: 2000, created_at: '2026-07-20T00:00:00Z' },
                { id: 'run-2', routine_id: 'routine-a', status: 'timeout', duration_ms: null, created_at: '2026-07-20T00:05:00Z' },
                { id: 'run-3', routine_id: 'routine-b', status: 'running', duration_ms: null, created_at: '2026-07-20T00:06:00Z' },
            ],
        })
        const { result } = renderUseRoutines()

        await waitFor(() => expect(result.current.runCellsByRoutine.size).toBe(2))

        expect(mocks.recentRuns).toHaveBeenCalledTimes(1)
        expect(mocks.recentRuns).toHaveBeenCalledWith(50)
        expect(result.current.runCellsByRoutine.get('routine-a')?.map((cell) => cell.status)).toEqual(['success', 'failed'])
        expect(result.current.runCellsByRoutine.get('routine-b')?.map((cell) => cell.status)).toEqual(['running'])
    })

    it('exposes recent-runs failure and refetches on demand', async () => {
        mocks.recentRuns.mockRejectedValueOnce(new Error('recent runs down'))
        const { result } = renderUseRoutines()

        await waitFor(() => expect(result.current.recentRunsError).toBe(true))

        mocks.recentRuns.mockResolvedValue({ runs: [] })
        act(() => result.current.retryRecentRuns())
        await waitFor(() => expect(result.current.recentRunsError).toBe(false))
        expect(mocks.recentRuns).toHaveBeenCalledTimes(2)
    })
})
