import type { ReactNode } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import AllTasksPage from '@/app/(dashboard)/tasks/all/page'

const mocks = vi.hoisted(() => ({
    unified: {} as Record<string, unknown>,
}))

vi.mock('next/navigation', () => ({
    useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => vars?.sources ? `${key}: ${vars.sources}` : key,
    }),
}))

vi.mock('@/lib/tasks/useUnifiedTasks', () => ({
    useUnifiedTasks: () => mocks.unified,
}))

vi.mock('@/components/hf/FilterRail', () => ({
    FilterRail: () => <aside data-testid="all-task-filter-rail" />,
}))
vi.mock('@/components/hf/CardSkeleton', () => ({ CardSkeleton: () => <div data-testid="all-task-skeleton" /> }))
vi.mock('@/components/hf/EmptyState', () => ({
    EmptyState: ({ title }: { title: ReactNode }) => <div data-testid="all-task-empty-state">{title}</div>,
}))
vi.mock('@/components/tasks/task-row', () => ({ TaskRow: () => <div data-testid="all-task-row" /> }))

function unifiedResult(overrides: Record<string, unknown> = {}) {
    return {
        tasks: [],
        running: [],
        counts: { total: 0, running: 0, stalled: 0, failed: 0, byKind: {}, runningByKind: {} },
        isLoading: false,
        isFetching: false,
        error: null,
        errorsBySource: {},
        unavailableSources: [],
        staleSources: [],
        generatedAt: undefined,
        refetch: vi.fn().mockResolvedValue(undefined),
        stopTask: vi.fn(),
        ...overrides,
    }
}

describe('/tasks/all source health', () => {
    beforeEach(() => {
        mocks.unified = unifiedResult()
    })

    afterEach(() => cleanup())

    it('names unavailable and stale sources while preserving the list surface', () => {
        mocks.unified = unifiedResult({
            unavailableSources: ['profileCards'],
            staleSources: ['routineRuns'],
        })

        render(<AllTasksPage />)

        const health = screen.getByTestId('unified-task-source-health')
        expect(health.classList.contains('mb-5')).toBe(true)
        expect(screen.getByRole('alert').textContent).toContain('tasks.source.profileCards')
        expect(screen.getByRole('status').textContent).toContain('tasks.source.routineRuns')
        expect(screen.getByTestId('all-task-filter-rail')).toBeTruthy()
        expect(screen.getByTestId('all-task-empty-state')).toBeTruthy()
    })

    it('does not leave an empty health margin when every source is healthy', () => {
        render(<AllTasksPage />)
        expect(screen.queryByTestId('unified-task-source-health')).toBeNull()
        expect(screen.getByTestId('all-task-filter-rail')).toBeTruthy()
    })
})
