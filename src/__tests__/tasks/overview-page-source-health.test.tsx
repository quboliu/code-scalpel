import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import TasksOverviewPage from '@/app/(dashboard)/tasks/page'

const pageMocks = vi.hoisted(() => ({
    unified: {} as Record<string, unknown>,
}))

vi.mock('@tanstack/react-query', () => ({
    useQuery: () => ({ data: undefined, isLoading: false }),
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => vars?.sources ? `${key}: ${vars.sources}` : key,
    }),
}))

vi.mock('@/lib/tasks/useUnifiedTasks', () => ({
    useUnifiedTasks: () => pageMocks.unified,
}))

vi.mock('@/components/tasks/task-row', () => ({ TaskRow: () => null }))
vi.mock('@/components/hf/EmptyState', () => ({ EmptyState: () => null }))
vi.mock('@/components/viz/BarRow', () => ({ BarRow: () => null }))
vi.mock('@/components/viz/ColumnTrend', () => ({ ColumnTrend: () => null }))
vi.mock('@/components/viz/Donut', () => ({ Donut: () => null }))
vi.mock('@/components/viz/StatTile', () => ({ StatTile: () => null }))
vi.mock('@/components/viz/UtilBar', () => ({ UtilBar: () => null }))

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

describe('/tasks source health', () => {
    beforeEach(() => {
        pageMocks.unified = unifiedResult()
    })

    it('names unavailable and stale sources without replacing the dashboard', () => {
        pageMocks.unified = unifiedResult({
            unavailableSources: ['overview', 'profileCards'],
            staleSources: ['activeSessions'],
        })

        render(<TasksOverviewPage />)

        const unavailable = screen.getByTestId('unified-task-sources-unavailable')
        expect(unavailable.getAttribute('role')).toBe('alert')
        expect(unavailable.textContent).toContain('tasks.source.overview')
        expect(unavailable.textContent).toContain('tasks.source.profileCards')

        const stale = screen.getByTestId('unified-task-sources-stale')
        expect(stale.getAttribute('role')).toBe('status')
        expect(stale.textContent).toContain('tasks.source.activeSessions')
        expect(screen.getByTestId('monitor-kpis')).toBeTruthy()
    })

    it('renders no source-health container when every source is healthy', () => {
        render(<TasksOverviewPage />)
        expect(screen.queryByTestId('unified-task-source-health')).toBeNull()
    })
})
