import type { ReactNode } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import TasksAgentPage from '@/app/(dashboard)/tasks/agent/page'

const mocks = vi.hoisted(() => ({
    query: {} as Record<string, unknown>,
    config: undefined as unknown,
    search: '',
}))

vi.mock('@tanstack/react-query', () => ({
    useQuery: (config: unknown) => {
        mocks.config = config
        return mocks.query
    },
}))

vi.mock('next/navigation', () => ({
    useSearchParams: () => new URLSearchParams(mocks.search),
}))

vi.mock('@/lib/api', () => ({ api: { observability: { getAgent: vi.fn() } } }))
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) =>
            vars ? `${key}: ${Object.values(vars).join(', ')}` : key,
    }),
}))
vi.mock('@/components/viz/StatTile', () => ({
    StatTile: ({ label, value, tone, testId }: { label: ReactNode; value: ReactNode; tone?: string; testId?: string }) => (
        <div data-testid={testId ?? 'agent-stat-tile'} data-tone={tone ?? 'default'}>{label}: {value}</div>
    ),
}))
vi.mock('@/components/viz/Donut', () => ({ Donut: () => null }))
vi.mock('@/components/hf/AssetCard', () => ({ AssetCard: () => null }))
vi.mock('@/components/hf/AssetGrid', () => ({
    AssetGrid: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
vi.mock('@/components/hf/CardSkeleton', () => ({ CardSkeleton: () => <div data-testid="agent-skeleton" /> }))
vi.mock('@/components/hf/EmptyState', () => ({
    EmptyState: ({ title, action }: { title: ReactNode; action?: ReactNode }) => (
        <div data-testid="agent-empty-state">{title}{action}</div>
    ),
}))
vi.mock('@/components/hf/PageHeader', () => ({
    PageHeader: ({ title, action }: { title: ReactNode; action?: ReactNode }) => <header>{title}{action}</header>,
}))

function makeSession(id: string, projectName: string) {
    return {
        id,
        project_id: `pid-${id}`,
        project_name: projectName,
        task_type: 'code-analysis',
        strategy: 'free',
        status: 'success',
        step_count: 3,
        total_duration_ms: 1200,
        total_tool_calls: 4,
        total_tool_errors: 0,
        total_prompt_tokens: 800,
        total_completion_tokens: 200,
        relay_sequence: 0,
        created_at: '2026-07-20T08:10:00Z',
    }
}

const agentData = {
    generated_at: '2026-07-20T08:15:00Z',
    summary: {
        sessions_total: 7,
        sessions_active: 1,
        sessions_success: 5,
        sessions_failed: 1,
        success_rate: 0.8,
        avg_duration_ms: 1500,
        avg_step_count: 2,
        total_prompt_tokens: 100,
        total_completion_tokens: 50,
    },
    tool_stats: [],
    workflows: [],
    tokens_by_phase: {},
    recent: [],
}

function queryResult(overrides: Record<string, unknown> = {}) {
    return {
        data: agentData,
        isLoading: false,
        error: null,
        refetch: vi.fn().mockResolvedValue({}),
        isFetching: false,
        ...overrides,
    }
}

describe('/tasks/agent stale data', () => {
    beforeEach(() => {
        mocks.query = queryResult()
        mocks.config = undefined
        mocks.search = ''
    })

    afterEach(() => cleanup())

    it('keeps the last successful dashboard on background failure and clears the notice after recovery', () => {
        mocks.query = queryResult({ error: new Error('background failure') })
        const view = render(<TasksAgentPage />)

        const stale = screen.getByTestId('agent-data-stale')
        expect(stale.getAttribute('role')).toBe('status')
        expect(stale.textContent).toContain('tasks.dataHealth.refreshFailedAt')
        expect(stale.textContent).toContain('2026')
        expect(screen.getAllByTestId('agent-stat-tile').length).toBeGreaterThan(0)
        expect(screen.queryByTestId('agent-empty-state')).toBeNull()
        expect((mocks.config as { refetchInterval: number }).refetchInterval).toBe(15000)

        mocks.query = queryResult()
        view.rerender(<TasksAgentPage />)
        expect(screen.queryByTestId('agent-data-stale')).toBeNull()
        expect(screen.getAllByTestId('agent-stat-tile').length).toBeGreaterThan(0)
    })

    it('keeps the full retryable error when no cached data exists', () => {
        mocks.query = queryResult({ data: undefined, error: new Error('initial failure') })
        render(<TasksAgentPage />)

        expect(screen.getByTestId('agent-empty-state')).toBeTruthy()
        expect(screen.queryByTestId('agent-data-stale')).toBeNull()
        expect(screen.queryAllByTestId('agent-stat-tile')).toHaveLength(0)
    })
})

describe('/tasks/agent T9-C', () => {
    beforeEach(() => {
        mocks.query = queryResult()
        mocks.config = undefined
        mocks.search = ''
    })

    afterEach(() => cleanup())

    it('shows backend generated_at as the single updated-at source beside the existing refresh button', () => {
        render(<TasksAgentPage />)

        const stamp = screen.getByTestId('agent-updated-at')
        expect(stamp.textContent).toContain('observability.lastUpdated')
        expect(stamp.textContent).toContain('2026')
        // 陈旧条引用同一 generated_at 时间源
        expect(screen.getByText('observability.refresh')).toBeTruthy()
    })

    it('applies success-rate tone thresholds aligned with the overview KPI', () => {
        const cases = [
            { summary: { ...agentData.summary, success_rate: 0.95 }, tone: 'good' },
            { summary: { ...agentData.summary, success_rate: 0.5 }, tone: 'warning' },
            { summary: { ...agentData.summary, success_rate: 0.75 }, tone: 'default' },
            { summary: { ...agentData.summary, sessions_total: 0, success_rate: 0 }, tone: 'default' },
        ]
        for (const { summary, tone } of cases) {
            mocks.query = queryResult({ data: { ...agentData, summary } })
            const view = render(<TasksAgentPage />)
            expect(screen.getByTestId('agent-success-rate').getAttribute('data-tone')).toBe(tone)
            view.unmount()
        }
    })

    it('marks tool-stats headers with col scope and explains the 5% error-rate threshold', () => {
        mocks.query = queryResult({
            data: {
                ...agentData,
                tool_stats: [
                    { tool_name: 'read_file', call_count: 12, avg_duration_ms: 320, error_count: 1, error_rate: 0.083 },
                ],
            },
        })
        const { container } = render(<TasksAgentPage />)

        const headers = Array.from(container.querySelectorAll('th'))
        expect(headers.length).toBeGreaterThan(0)
        for (const th of headers) expect(th.getAttribute('scope')).toBe('col')

        const note = screen.getByTestId('agent-error-rate-note')
        expect(note.textContent).toContain('agent.obs.errorRateThresholdNote')
    })

    it('keeps workflow tool+arrow units unbreakable and renders duplicate sequences without key warnings', () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
            mocks.query = queryResult({
                data: {
                    ...agentData,
                    workflows: [
                        { sequence: ['read_file', 'edit_file', 'run_tests'], count: 3 },
                        { sequence: ['read_file', 'edit_file', 'run_tests'], count: 2 },
                    ],
                },
            })
            const { container } = render(<TasksAgentPage />)

            const units = Array.from(container.querySelectorAll('span.whitespace-nowrap'))
            // 每条链 3 个工具 = 3 个不拆分组，两条相同序列互不干扰
            expect(units).toHaveLength(6)
            expect(units[0].textContent).toContain('read_file')

            const keyWarnings = consoleError.mock.calls.filter((args) =>
                args.some((arg) => typeof arg === 'string' && arg.includes('Encountered two children with the same key')),
            )
            expect(keyWarnings).toHaveLength(0)
        } finally {
            consoleError.mockRestore()
        }
    })

    it('locates and highlights a deep-linked session that exists in recent sessions', () => {
        const scrollIntoView = vi.fn()
        Element.prototype.scrollIntoView = scrollIntoView
        try {
            mocks.search = 'session=s-2'
            mocks.query = queryResult({
                data: { ...agentData, recent: [makeSession('s-1', 'alpha'), makeSession('s-2', 'beta')] },
            })
            render(<TasksAgentPage />)

            const located = screen.getByTestId('agent-session-located')
            expect(located.getAttribute('role')).toBe('status')
            expect(located.textContent).toContain('agent.obs.sessionLocated')
            expect(located.textContent).toContain('s-2')
            expect(screen.queryByTestId('agent-session-not-found')).toBeNull()

            const row = screen.getByTestId('agent-session-highlight')
            expect(row.getAttribute('aria-current')).toBe('true')
            expect(row.textContent).toContain('beta')
            expect(row.textContent).not.toContain('alpha')

            expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' })
        } finally {
            delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
        }
    })

    it('shows an honest not-found notice when the deep-linked session is outside recent sessions', () => {
        mocks.search = 'session=missing-id'
        mocks.query = queryResult({
            data: { ...agentData, recent: [makeSession('s-1', 'alpha')] },
        })
        render(<TasksAgentPage />)

        const notice = screen.getByTestId('agent-session-not-found')
        expect(notice.textContent).toContain('agent.obs.sessionNotInRecent')
        expect(notice.textContent).toContain('missing-id')
        expect(screen.queryByTestId('agent-session-located')).toBeNull()
        expect(screen.queryByTestId('agent-session-highlight')).toBeNull()
    })

    it('renders no deep-link chrome without a session param', () => {
        mocks.query = queryResult({
            data: { ...agentData, recent: [makeSession('s-1', 'alpha')] },
        })
        render(<TasksAgentPage />)

        expect(screen.queryByTestId('agent-session-located')).toBeNull()
        expect(screen.queryByTestId('agent-session-not-found')).toBeNull()
        expect(screen.queryByTestId('agent-session-highlight')).toBeNull()
    })
})
