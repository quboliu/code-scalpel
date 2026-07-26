import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RoutineDetailPage from '@/app/(dashboard)/tasks/routines/[id]/page'

interface QueryConfig {
    queryKey: unknown[]
    queryFn: () => Promise<unknown>
    refetchInterval?: number
    placeholderData?: unknown
    initialData?: unknown
}

interface MutationConfig {
    mutationFn: (variables?: unknown) => Promise<unknown>
    onSuccess?: () => unknown
    onError?: (error: unknown) => unknown
}

const mocks = vi.hoisted(() => ({
    routeId: 'routine-a',
    queryResults: {} as Record<string, Record<string, unknown>>,
    queryConfigs: {} as Record<string, QueryConfig>,
    mutationConfigs: {} as Record<string, MutationConfig>,
    mutationCallIndex: 0,
    triggerMutation: { mutate: vi.fn(), isPending: false },
    stateMutation: { mutate: vi.fn(), isPending: false },
    invalidateQueries: vi.fn(),
    getRoutine: vi.fn(),
    getRuns: vi.fn(),
    triggerRoutine: vi.fn(),
    updateRoutine: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
}))

vi.mock('react', async () => {
    const actual = await vi.importActual<typeof import('react')>('react')
    return {
        ...actual,
        use: () => ({ id: mocks.routeId }),
    }
})

vi.mock('@tanstack/react-query', () => ({
    useQuery: (config: QueryConfig) => {
        const key = String(config.queryKey[0])
        mocks.queryConfigs[key] = config
        return mocks.queryResults[key]
    },
    useMutation: (config: MutationConfig) => {
        const key = mocks.mutationCallIndex++ % 2 === 0 ? 'trigger' : 'state'
        mocks.mutationConfigs[key] = config
        return key === 'trigger' ? mocks.triggerMutation : mocks.stateMutation
    },
    useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}))

vi.mock('next/link', () => ({
    default: ({ href, children, className, ...rest }: { href: string; children: ReactNode; className?: string; [key: string]: unknown }) => (
        <a href={href} className={className} {...rest}>{children}</a>
    ),
}))

vi.mock('@/lib/api', () => ({
    api: {
        routines: {
            get: mocks.getRoutine,
            runs: mocks.getRuns,
            trigger: mocks.triggerRoutine,
            update: mocks.updateRoutine,
        },
    },
}))

vi.mock('sonner', () => ({
    toast: {
        success: mocks.toastSuccess,
        error: mocks.toastError,
    },
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => (
            vars?.date ? `${key}: ${vars.date}` : key
        ),
    }),
}))

vi.mock('@/components/hf/PageHeader', () => ({
    PageHeader: ({ title, count, action }: { title: ReactNode; count?: ReactNode; action?: ReactNode }) => (
        <header><h1>{title}</h1><span>{count}</span>{action}</header>
    ),
}))

vi.mock('@/components/hf/AssetGrid', () => ({
    AssetGrid: ({ children }: { children: ReactNode }) => <div data-testid="routine-info-grid">{children}</div>,
}))

vi.mock('@/components/hf/CardSkeleton', () => ({ CardSkeleton: () => <div data-testid="routine-skeleton" /> }))

vi.mock('@/components/hf/EmptyState', () => ({
    EmptyState: ({ title, description, action }: { title: string; description?: string; action?: ReactNode }) => (
        <div data-testid={title}><p>{title}</p><p>{description}</p>{action}</div>
    ),
}))

const routineFixture = (state: 'enabled' | 'paused' | 'completed' = 'enabled', id = mocks.routeId) => ({
    id,
    owner_id: 'current-user',
    name: id === 'routine-a' ? 'Routine Alpha' : 'Routine Beta',
    description: 'Routine description',
    origin: 'user',
    visibility: 'private',
    kind: 'agentic',
    prompt: 'Review the repository',
    side_effect_level: 'A',
    schedule_kind: 'interval',
    schedule_expr: '1h',
    timezone: 'UTC',
    repeat_done: 0,
    state,
    next_run_at: '2026-07-20T10:00:00Z',
    last_run_at: '2026-07-20T09:00:00Z',
    consecutive_failures: 0,
    created_at: '2026-07-20T00:00:00Z',
    updated_at: '2026-07-20T09:00:00Z',
})

const runFixture = {
    id: 'run-a',
    routine_id: 'routine-a',
    user_id: 'current-user',
    trigger: 'manual',
    status: 'success',
    duration_ms: 1200,
    created_at: '2026-07-20T09:00:00Z',
    updated_at: '2026-07-20T09:00:01Z',
    output_summary: 'Completed review',
}

function queryResult(data: unknown, overrides: Record<string, unknown> = {}) {
    return {
        data,
        isLoading: false,
        isFetching: false,
        error: null,
        dataUpdatedAt: Date.parse('2026-07-20T09:00:00Z'),
        refetch: vi.fn().mockResolvedValue({}),
        ...overrides,
    }
}

function renderPage() {
    return render(<RoutineDetailPage params={Promise.resolve({ id: mocks.routeId })} />)
}

describe('/tasks/routines/[id] state and recovery', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.routeId = 'routine-a'
        mocks.queryConfigs = {}
        mocks.mutationConfigs = {}
        mocks.mutationCallIndex = 0
        mocks.triggerMutation.isPending = false
        mocks.stateMutation.isPending = false
        mocks.queryResults = {
            routine: queryResult(routineFixture()),
            'routine-runs': queryResult({ runs: [runFixture] }),
        }
        mocks.invalidateQueries.mockResolvedValue(undefined)
        mocks.getRoutine.mockResolvedValue(routineFixture())
        mocks.getRuns.mockResolvedValue({ runs: [runFixture] })
        mocks.triggerRoutine.mockResolvedValue(runFixture)
        mocks.updateRoutine.mockResolvedValue(routineFixture('paused'))
    })

    afterEach(() => cleanup())

    it('preserves both cached partitions on background failure and clears both stale notices after recovery', () => {
        mocks.queryResults.routine = queryResult(routineFixture(), { error: new Error('routine refresh failed') })
        mocks.queryResults['routine-runs'] = queryResult({ runs: [runFixture] }, { error: new Error('runs refresh failed') })
        const view = renderPage()

        expect(screen.getByRole('heading', { name: 'Routine Alpha' })).not.toBeNull()
        expect(screen.getByText('success')).not.toBeNull()
        expect(screen.queryByTestId('tasks.routines.detail.loadError')).toBeNull()
        expect(screen.queryByTestId('tasks.routines.detail.runsLoadError')).toBeNull()
        expect(screen.getByTestId('routine-detail-data-stale').getAttribute('role')).toBe('status')
        expect(screen.getByTestId('routine-runs-data-stale').getAttribute('role')).toBe('status')
        expect(screen.getAllByText((content) => content.includes('tasks.dataHealth.refreshFailedAt'))).toHaveLength(2)

        expect(mocks.queryConfigs.routine.queryKey).toEqual(['routine', 'routine-a'])
        expect(mocks.queryConfigs.routine.refetchInterval).toBe(15000)
        expect(mocks.queryConfigs['routine-runs'].queryKey).toEqual(['routine-runs', 'routine-a'])
        expect(mocks.queryConfigs['routine-runs'].refetchInterval).toBe(10000)
        expect('placeholderData' in mocks.queryConfigs.routine).toBe(false)
        expect('placeholderData' in mocks.queryConfigs['routine-runs']).toBe(false)
        expect('initialData' in mocks.queryConfigs.routine).toBe(false)
        expect('initialData' in mocks.queryConfigs['routine-runs']).toBe(false)

        mocks.queryResults.routine = queryResult(routineFixture())
        mocks.queryResults['routine-runs'] = queryResult({ runs: [runFixture] })
        view.rerender(<RoutineDetailPage params={Promise.resolve({ id: mocks.routeId })} />)

        expect(screen.queryByTestId('routine-detail-data-stale')).toBeNull()
        expect(screen.queryByTestId('routine-runs-data-stale')).toBeNull()
        expect(screen.getByRole('heading', { name: 'Routine Alpha' })).not.toBeNull()
        expect(screen.getByText('success')).not.toBeNull()
    })

    it('retries only the failed partition and scopes pending to its own retry button', () => {
        const refetchRoutine = vi.fn().mockResolvedValue({})
        const refetchRuns = vi.fn().mockResolvedValue({})
        mocks.queryResults.routine = queryResult(undefined, {
            error: new Error('initial routine failure'),
            isFetching: true,
            refetch: refetchRoutine,
        })
        mocks.queryResults['routine-runs'] = queryResult(undefined, {
            error: new Error('initial runs failure'),
            refetch: refetchRuns,
        })
        const view = renderPage()

        let routineError = screen.getByTestId('tasks.routines.detail.loadError')
        let runsError = screen.getByTestId('tasks.routines.detail.runsLoadError')
        expect((within(routineError).getByRole('button', { name: 'common.retry' }) as HTMLButtonElement).disabled).toBe(true)
        expect((within(runsError).getByRole('button', { name: 'common.retry' }) as HTMLButtonElement).disabled).toBe(false)

        fireEvent.click(within(runsError).getByRole('button', { name: 'common.retry' }))
        expect(refetchRuns).toHaveBeenCalledTimes(1)
        expect(refetchRoutine).not.toHaveBeenCalled()

        mocks.queryResults.routine = queryResult(undefined, {
            error: new Error('initial routine failure'),
            refetch: refetchRoutine,
        })
        view.rerender(<RoutineDetailPage params={Promise.resolve({ id: mocks.routeId })} />)
        routineError = screen.getByTestId('tasks.routines.detail.loadError')
        runsError = screen.getByTestId('tasks.routines.detail.runsLoadError')

        fireEvent.click(within(routineError).getByRole('button', { name: 'common.retry' }))
        expect(refetchRoutine).toHaveBeenCalledTimes(1)
        expect(refetchRuns).toHaveBeenCalledTimes(1)
        expect(screen.queryByTestId('routine-detail-data-stale')).toBeNull()
        expect(screen.queryByTestId('routine-runs-data-stale')).toBeNull()
    })

    it('keeps trigger and state pending independent and maps completed back to enabled', () => {
        mocks.triggerMutation.isPending = true
        const view = renderPage()

        expect((screen.getByRole('button', { name: 'tasks.routines.action.trigger' }) as HTMLButtonElement).disabled).toBe(true)
        expect((screen.getByRole('button', { name: 'tasks.routines.action.pause' }) as HTMLButtonElement).disabled).toBe(false)
        fireEvent.click(screen.getByRole('button', { name: 'tasks.routines.action.pause' }))
        expect(mocks.stateMutation.mutate).toHaveBeenCalledWith('paused')

        mocks.triggerMutation.isPending = false
        mocks.stateMutation.isPending = true
        mocks.queryResults.routine = queryResult(routineFixture('completed'))
        view.rerender(<RoutineDetailPage params={Promise.resolve({ id: mocks.routeId })} />)

        expect((screen.getByRole('button', { name: 'tasks.routines.action.trigger' }) as HTMLButtonElement).disabled).toBe(false)
        expect((screen.getByRole('button', { name: 'tasks.routines.action.enable' }) as HTMLButtonElement).disabled).toBe(true)
        fireEvent.click(screen.getByRole('button', { name: 'tasks.routines.action.trigger' }))
        expect(mocks.triggerMutation.mutate).toHaveBeenCalledTimes(1)

        mocks.stateMutation.isPending = false
        view.rerender(<RoutineDetailPage params={Promise.resolve({ id: mocks.routeId })} />)
        fireEvent.click(screen.getByRole('button', { name: 'tasks.routines.action.enable' }))
        expect(mocks.stateMutation.mutate).toHaveBeenLastCalledWith('enabled')
    })

    it('wires mutation APIs, invalidation, success feedback, and error fallbacks to the active id', async () => {
        renderPage()
        const trigger = mocks.mutationConfigs.trigger
        const state = mocks.mutationConfigs.state

        await act(async () => {
            await trigger.mutationFn()
        })
        expect(mocks.triggerRoutine).toHaveBeenCalledWith('routine-a')

        await act(async () => {
            await trigger.onSuccess?.()
        })
        expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['routine-runs', 'routine-a'] })
        expect(mocks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['routine', 'routine-a'] })
        expect(mocks.toastSuccess).toHaveBeenCalledWith('tasks.routines.triggerSuccess')

        await act(async () => {
            await state.mutationFn('paused')
            await state.onSuccess?.()
        })
        expect(mocks.updateRoutine).toHaveBeenCalledWith('routine-a', { state: 'paused' })
        expect(mocks.invalidateQueries).toHaveBeenLastCalledWith({ queryKey: ['routine', 'routine-a'] })

        trigger.onError?.(new Error('Trigger API failed'))
        state.onError?.({ code: 'state_failed' })
        expect(mocks.toastError).toHaveBeenNthCalledWith(1, 'Trigger API failed')
        expect(mocks.toastError).toHaveBeenNthCalledWith(2, 'tasks.routines.stateUpdateFailed')
    })

    it('rebinds queries and mutations to a new dynamic id without cross-id placeholder data', async () => {
        const view = renderPage()

        mocks.routeId = 'routine-b'
        mocks.queryResults.routine = queryResult(routineFixture('paused', 'routine-b'))
        mocks.queryResults['routine-runs'] = queryResult({ runs: [] })
        view.rerender(<RoutineDetailPage params={Promise.resolve({ id: mocks.routeId })} />)

        expect(screen.getByRole('heading', { name: 'Routine Beta' })).not.toBeNull()
        expect(screen.queryByRole('heading', { name: 'Routine Alpha' })).toBeNull()
        expect(mocks.queryConfigs.routine.queryKey).toEqual(['routine', 'routine-b'])
        expect(mocks.queryConfigs['routine-runs'].queryKey).toEqual(['routine-runs', 'routine-b'])
        expect('placeholderData' in mocks.queryConfigs.routine).toBe(false)
        expect('placeholderData' in mocks.queryConfigs['routine-runs']).toBe(false)

        await act(async () => {
            await mocks.mutationConfigs.trigger.mutationFn()
        })
        expect(mocks.triggerRoutine).toHaveBeenLastCalledWith('routine-b')
    })
})

describe('/tasks/routines/[id] detail polish (T9-F / P40 #1/#3/#4/#5)', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mocks.routeId = 'routine-a'
        mocks.queryConfigs = {}
        mocks.mutationConfigs = {}
        mocks.mutationCallIndex = 0
        mocks.triggerMutation.isPending = false
        mocks.stateMutation.isPending = false
        mocks.queryResults = {
            routine: queryResult(routineFixture()),
            'routine-runs': queryResult({ runs: [runFixture] }),
        }
        mocks.invalidateQueries.mockResolvedValue(undefined)
        mocks.getRoutine.mockResolvedValue(routineFixture())
        mocks.getRuns.mockResolvedValue({ runs: [runFixture] })
        mocks.triggerRoutine.mockResolvedValue(runFixture)
        mocks.updateRoutine.mockResolvedValue(routineFixture('paused'))
    })

    afterEach(() => cleanup())

    it('exposes a back link to the list and a labelled header action group (#1)', () => {
        renderPage()

        const back = screen.getByRole('link', { name: 'tasks.routines.detail.back' })
        expect(back.getAttribute('href')).toBe('/tasks/routines')

        const group = screen.getByRole('group', { name: 'tasks.routines.detail.actions' })
        expect(within(group).getByRole('button', { name: 'tasks.routines.action.trigger' })).not.toBeNull()
        expect(within(group).getByRole('button', { name: 'tasks.routines.action.pause' })).not.toBeNull()
    })

    it('hides the header actions when the routine itself is unavailable (#1)', () => {
        mocks.queryResults.routine = queryResult(undefined, { error: new Error('initial routine failure') })
        renderPage()

        expect(screen.getByTestId('tasks.routines.detail.loadError')).not.toBeNull()
        expect(screen.queryByRole('group')).toBeNull()
        expect(screen.queryByRole('button', { name: 'tasks.routines.action.trigger' })).toBeNull()
        expect(screen.queryByRole('button', { name: /tasks\.routines\.action\.(pause|enable)/ })).toBeNull()
    })

    it('renders routine metadata as dl/dt/dd term-definition pairs in the original order (#3)', () => {
        renderPage()

        const grid = screen.getByTestId('routine-info-grid')
        const terms = within(grid).getAllByRole('term')
        const definitions = within(grid).getAllByRole('definition')
        expect(terms).toHaveLength(8)
        expect(definitions).toHaveLength(8)

        expect(terms.map((node) => node.textContent)).toEqual([
            'tasks.routines.detail.state',
            'tasks.routines.detail.kind',
            'tasks.routines.detail.schedule',
            'tasks.routines.detail.timezone',
            'tasks.routines.detail.nextRun',
            'tasks.routines.detail.lastRun',
            'tasks.routines.detail.failures',
            'tasks.routines.detail.origin',
        ])
        // 值保持既有后端口径（state 走 i18n 状态文案，schedule 为 kind:expr 原值）
        expect(definitions[0].textContent).toBe('tasks.routines.state.enabled')
        expect(definitions[2].textContent).toBe('interval:1h')
    })

    it('discloses long metadata values via aria-expanded toggle and keeps short values control-free (#3)', () => {
        const longTimezone = 'America/Argentina/Buenos_Aires/Very/Long/Zone/Name'
        mocks.queryResults.routine = queryResult({ ...routineFixture(), timezone: longTimezone })
        renderPage()

        const grid = screen.getByTestId('routine-info-grid')
        const toggle = within(grid).getByRole('button', { name: 'tasks.routines.detail.expand' })
        expect(toggle.getAttribute('aria-expanded')).toBe('false')

        const controlsId = toggle.getAttribute('aria-controls')
        expect(controlsId).toBe('routine-detail-timezone')
        expect(document.querySelectorAll(`[id="${controlsId}"]`)).toHaveLength(1)
        const dd = document.getElementById(controlsId as string)
        // 折叠时完整原值仍在 DOM，不依赖 title 悬浮
        expect(dd?.textContent).toBe(longTimezone)

        fireEvent.click(toggle)
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        expect(within(grid).getByRole('button', { name: 'tasks.routines.detail.collapse' })).not.toBeNull()

        fireEvent.click(screen.getByRole('button', { name: 'tasks.routines.detail.collapse' }))
        expect(toggle.getAttribute('aria-expanded')).toBe('false')

        // 其余短值卡不出展开/收起控件
        expect(within(grid).getAllByRole('button')).toHaveLength(1)
    })

    it('keeps a long agentic prompt inside a focusable scrollable region (#4)', () => {
        const longPrompt = 'Review the repository\n'.repeat(50)
        mocks.queryResults.routine = queryResult({ ...routineFixture(), prompt: longPrompt })
        renderPage()

        const region = screen.getByLabelText('tasks.routines.detail.prompt')
        expect(region.getAttribute('tabindex')).toBe('0')
        expect(region.className).toContain('max-h-[320px]')
        expect(region.className).toContain('overflow-y-auto')
        expect(region.textContent).toBe(longPrompt)
    })

    it('omits the prompt section entirely for non-agentic routines (#4)', () => {
        mocks.queryResults.routine = queryResult({ ...routineFixture(), kind: 'handler', prompt: undefined })
        renderPage()

        expect(screen.queryByLabelText('tasks.routines.detail.prompt')).toBeNull()
        expect(screen.queryByText('Review the repository')).toBeNull()
    })

    it('formats every run duration via formatDurationMs and marks the 50-run window cap (#5)', () => {
        mocks.queryResults['routine-runs'] = queryResult({
            runs: [
                { ...runFixture, id: 'run-short', duration_ms: 1200 },
                { ...runFixture, id: 'run-long', duration_ms: 90_000 },
                { ...runFixture, id: 'run-zero', duration_ms: 0 },
            ],
        })
        renderPage()

        const articles = screen.getAllByRole('article', { name: 'tasks.routines.detail.runLabel' })
        expect(articles).toHaveLength(3)
        expect(within(articles[0]).getByText('1.2s')).not.toBeNull()
        expect(within(articles[1]).getByText('1.5m')).not.toBeNull()
        // 0/invalid 时长沿用共享工具的 — 语义
        expect(within(articles[2]).getByText('—')).not.toBeNull()

        expect(screen.getByText('tasks.routines.detail.historyWindow')).not.toBeNull()
    })

    it('labels run articles and trace links with the run id and only links runs with a session (#5)', () => {
        mocks.queryResults['routine-runs'] = queryResult({
            runs: [
                { ...runFixture, id: 'run-with-trace', session_id: 'session-1' },
                { ...runFixture, id: 'run-no-trace' },
            ],
        })
        renderPage()

        const articles = screen.getAllByRole('article', { name: 'tasks.routines.detail.runLabel' })
        expect(articles).toHaveLength(2)

        const trace = within(articles[0]).getByRole('link', { name: 'tasks.routines.detail.viewTraceForRun' })
        expect(trace.getAttribute('href')).toBe('/tasks/agent')
        expect(within(articles[1]).queryByRole('link', { name: 'tasks.routines.detail.viewTraceForRun' })).toBeNull()
    })
})
