import type { ReactNode } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import TasksAgentPage from '@/app/(dashboard)/tasks/agent/page'

const mocks = vi.hoisted(() => ({
    query: {} as Record<string, unknown>,
    config: undefined as unknown,
}))

vi.mock('@tanstack/react-query', () => ({
    useQuery: (config: unknown) => {
        mocks.config = config
        return mocks.query
    },
}))

vi.mock('@/lib/api', () => ({ api: { observability: { getAgent: vi.fn() } } }))
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => vars?.date ? `${key}: ${vars.date}` : key,
    }),
}))
vi.mock('@/components/viz/StatTile', () => ({
    StatTile: ({ label, value }: { label: ReactNode; value: ReactNode }) => <div data-testid="agent-stat-tile">{label}: {value}</div>,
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
