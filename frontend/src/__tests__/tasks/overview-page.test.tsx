import type { ReactNode } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import TasksOverviewPage from '@/app/(dashboard)/tasks/page'

const pageMocks = vi.hoisted(() => ({
    unified: {} as Record<string, unknown>,
    queries: {} as Record<string, Record<string, unknown>>,
    useUnifiedTasksSpy: vi.fn(),
}))

vi.mock('@tanstack/react-query', () => ({
    useQuery: (config: { queryKey: string[] }) =>
        pageMocks.queries[config.queryKey[0]] ?? { data: undefined, isLoading: false, refetch: vi.fn() },
}))

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => (vars?.sources ? `${key}: ${vars.sources}` : key),
    }),
}))

vi.mock('@/lib/tasks/useUnifiedTasks', () => ({
    useUnifiedTasks: (options: unknown) => {
        pageMocks.useUnifiedTasksSpy(options)
        return pageMocks.unified
    },
}))

vi.mock('@/components/tasks/task-row', () => ({ TaskRow: () => null }))
vi.mock('@/components/hf/EmptyState', () => ({ EmptyState: ({ title }: { title: ReactNode }) => <div>{title}</div> }))
vi.mock('@/components/viz/BarRow', () => ({ BarRow: () => null }))
vi.mock('@/components/viz/ColumnTrend', () => ({ ColumnTrend: () => null }))
vi.mock('@/components/viz/Donut', () => ({ Donut: () => null }))
vi.mock('@/components/viz/StatTile', () => ({
    StatTile: ({ label, value, testId }: { label: ReactNode; value: ReactNode; testId?: string }) => (
        <div data-testid={testId ?? 'stat-tile'}>{label}: {value}</div>
    ),
}))
vi.mock('@/components/viz/UtilBar', () => ({ UtilBar: () => null }))

function makeTask(id: string, status: string) {
    return {
        kind: 'analysis',
        id,
        projectId: 'p1',
        projectName: 'proj',
        status,
        rawStatus: status,
        createdAt: '2026-07-20T08:00:00Z',
        meta: [],
        detailHref: '/tasks/all',
        canStop: false,
    }
}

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

describe('/tasks overview T9-C', () => {
    beforeEach(() => {
        pageMocks.unified = unifiedResult()
        pageMocks.queries = {}
        pageMocks.useUnifiedTasksSpy.mockClear()
    })

    afterEach(() => cleanup())

    it('renders the updated-at stamp via formatDate with a relative suffix', () => {
        pageMocks.unified = unifiedResult({ generatedAt: new Date(Date.now() - 45_000).toISOString() })

        render(<TasksOverviewPage />)

        const stamp = screen.getByTestId('monitor-updated-at')
        expect(stamp.textContent).toContain('Updated')
        // formatDate 输出带年份（跨天/跨年均诚实），不再是 toLocaleTimeString 的裸时刻
        expect(stamp.textContent).toContain(String(new Date().getFullYear()))
        expect(stamp.textContent).toMatch(/\(\d+s ago\)/)
    })

    it('keeps a 3s live polling contract via useUnifiedTasks options', () => {
        render(<TasksOverviewPage />)
        expect(pageMocks.useUnifiedTasksSpy).toHaveBeenCalledWith({ liveInterval: 3000 })
    })

    it('shows a view-all exit linking to /tasks/all?status=stalled when stalled exceed 8', () => {
        const stalled = Array.from({ length: 10 }, (_, i) => makeTask(`stalled-${i}`, 'stalled'))
        pageMocks.unified = unifiedResult({ tasks: stalled, counts: { ...unifiedResult().counts, stalled: 10 } })

        render(<TasksOverviewPage />)

        const link = screen.getByTestId('monitor-stalled-view-all')
        expect(link.getAttribute('href')).toBe('/tasks/all?status=stalled')
        expect(link.textContent).toContain('View all 10 stalled')
    })

    it('hides the view-all exit when stalled fit within the first 8', () => {
        const stalled = Array.from({ length: 8 }, (_, i) => makeTask(`stalled-${i}`, 'stalled'))
        pageMocks.unified = unifiedResult({ tasks: stalled })

        render(<TasksOverviewPage />)

        expect(screen.queryByTestId('monitor-stalled-view-all')).toBeNull()
    })

    it('constrains the running list with internal scroll only above 8 entries', () => {
        pageMocks.unified = unifiedResult({ running: Array.from({ length: 9 }, (_, i) => makeTask(`run-${i}`, 'running')) })
        const view = render(<TasksOverviewPage />)

        const list = screen.getByTestId('monitor-running-list')
        expect(list.className).toContain('max-h-[480px]')
        expect(list.className).toContain('overflow-y-auto')
        expect(list.getAttribute('tabindex')).toBe('0')
        expect(list.getAttribute('aria-label')).toBeTruthy()

        pageMocks.unified = unifiedResult({ running: Array.from({ length: 8 }, (_, i) => makeTask(`run-${i}`, 'running')) })
        view.rerender(<TasksOverviewPage />)

        const short = screen.getByTestId('monitor-running-list')
        expect(short.className).not.toContain('max-h-[480px]')
        expect(short.getAttribute('tabindex')).toBeNull()
    })

    it('lays out the KPI grid as six fixed desktop columns without responsive breakpoints', () => {
        render(<TasksOverviewPage />)

        const grid = screen.getByTestId('monitor-kpis')
        expect(grid.className).toContain('grid-cols-6')
        // T9-C 返修：不做移动端专项，KPI 网格不得携带任何响应式断点变体
        expect(grid.className).not.toMatch(/(^|\s)(sm|md|lg|xl|2xl|max-[a-z]+):/)
    })
})
