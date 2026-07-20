import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import AllTasksPage from '@/app/(dashboard)/tasks/all/page'
import type { FilterRailProps } from '@/components/hf/FilterRail'
import type { UnifiedTask } from '@/lib/tasks/types'

const mocks = vi.hoisted(() => ({
    unified: {} as Record<string, unknown>,
    search: '',
    replace: vi.fn(),
    push: vi.fn(),
}))

vi.mock('next/navigation', () => ({
    useSearchParams: () => new URLSearchParams(mocks.search),
    useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
    usePathname: () => '/tasks/all',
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
    FilterRail: ({ sections, onClear, clearLabel }: FilterRailProps) => (
        <aside data-testid="all-task-filter-rail">
            {onClear ? (
                <button type="button" data-testid="filter-rail-clear" onClick={onClear}>
                    {clearLabel}
                </button>
            ) : null}
            {sections.map((section) => (
                <div key={section.id} data-testid={`filter-section-${section.id}`}>
                    {section.items.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            data-testid={`filter-item-${section.id}-${item.id}`}
                            aria-pressed={item.selected}
                            onClick={item.onToggle}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            ))}
        </aside>
    ),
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

function makeTask(overrides: Partial<UnifiedTask> = {}): UnifiedTask {
    return {
        kind: 'agent',
        id: 'task-1',
        status: 'running',
        rawStatus: 'running',
        language: 'ts',
        projectName: 'alpha',
        meta: [],
        canStop: false,
        ...overrides,
    }
}

describe('/tasks/all source health', () => {
    beforeEach(() => {
        mocks.search = ''
        mocks.replace.mockClear()
        mocks.push.mockClear()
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

describe('/tasks/all URL filter state', () => {
    beforeEach(() => {
        mocks.search = ''
        mocks.replace.mockClear()
        mocks.push.mockClear()
        mocks.unified = unifiedResult({
            tasks: [
                makeTask({ id: 't-1', kind: 'agent', status: 'running', language: 'ts', projectName: 'alpha' }),
                makeTask({ id: 't-2', kind: 'routine', status: 'failed', language: 'py', projectName: 'beta' }),
                makeTask({ id: 't-3', kind: 'analysis', status: 'failed', language: 'ts', projectName: 'gamma' }),
            ],
        })
    })

    afterEach(() => cleanup())

    it('derives ?status=failed from the URL and marks the failed rail item selected', () => {
        mocks.search = 'status=failed'
        render(<AllTasksPage />)

        expect(screen.getAllByTestId('all-task-row')).toHaveLength(2)
        expect(screen.getByTestId('filter-item-status-failed').getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByTestId('filter-item-status-all').getAttribute('aria-pressed')).toBe('false')
    })

    it('falls back to all for an illegal ?status=bogus without cleaning the URL', () => {
        mocks.search = 'status=bogus'
        render(<AllTasksPage />)

        expect(screen.getAllByTestId('all-task-row')).toHaveLength(3)
        expect(screen.getByTestId('filter-item-status-all').getAttribute('aria-pressed')).toBe('true')
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('derives kind/status/language/q simultaneously from the URL', () => {
        mocks.search = 'kind=agent,routine&status=running&language=ts&q=alpha'
        render(<AllTasksPage />)

        expect(screen.getAllByTestId('all-task-row')).toHaveLength(1)
        expect(screen.getByTestId('filter-item-kind-agent').getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByTestId('filter-item-kind-routine').getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByTestId('filter-item-kind-analysis').getAttribute('aria-pressed')).toBe('false')
        expect(screen.getByTestId('filter-item-status-running').getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByTestId('filter-item-language-ts').getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByPlaceholderText('tasks.filter.searchPlaceholder')).toHaveProperty('value', 'alpha')
    })

    it('also accepts repeated ?kind= params and drops invisible kinds', () => {
        mocks.search = 'kind=agent&kind=routine&kind=skill-run'
        render(<AllTasksPage />)

        expect(screen.getByTestId('filter-item-kind-agent').getAttribute('aria-pressed')).toBe('true')
        expect(screen.getByTestId('filter-item-kind-routine').getAttribute('aria-pressed')).toBe('true')
        expect(screen.getAllByTestId('all-task-row').length).toBeGreaterThan(0)
        expect(mocks.replace).not.toHaveBeenCalled()
    })

    it('writes status/kind/language/q via router.replace while preserving unrelated params', () => {
        mocks.search = 'from=sidebar'
        render(<AllTasksPage />)

        fireEvent.click(screen.getByTestId('filter-item-status-failed'))
        expect(mocks.replace).toHaveBeenLastCalledWith('/tasks/all?from=sidebar&status=failed', { scroll: false })

        fireEvent.click(screen.getByTestId('filter-item-kind-agent'))
        expect(mocks.replace).toHaveBeenLastCalledWith('/tasks/all?from=sidebar&kind=agent', { scroll: false })

        fireEvent.click(screen.getByTestId('filter-item-language-ts'))
        expect(mocks.replace).toHaveBeenLastCalledWith('/tasks/all?from=sidebar&language=ts', { scroll: false })

        fireEvent.change(screen.getByPlaceholderText('tasks.filter.searchPlaceholder'), { target: { value: 'abc' } })
        expect(mocks.replace).toHaveBeenLastCalledWith('/tasks/all?from=sidebar&q=abc', { scroll: false })
    })

    it('toggles a second kind into the comma-separated param and removes it again', () => {
        mocks.search = 'kind=agent'
        render(<AllTasksPage />)

        fireEvent.click(screen.getByTestId('filter-item-kind-routine'))
        expect(mocks.replace).toHaveBeenLastCalledWith('/tasks/all?kind=agent%2Croutine', { scroll: false })

        fireEvent.click(screen.getByTestId('filter-item-kind-agent'))
        expect(mocks.replace).toHaveBeenLastCalledWith('/tasks/all', { scroll: false })
    })

    it('removes a filter chip by deleting its query param', () => {
        mocks.search = 'status=failed'
        render(<AllTasksPage />)

        fireEvent.click(screen.getByLabelText('Remove filter'))
        expect(mocks.replace).toHaveBeenLastCalledWith('/tasks/all', { scroll: false })
    })

    it('clear all drops every filter param but keeps unrelated params', () => {
        mocks.search = 'from=sidebar&kind=agent&status=failed&language=ts&q=abc'
        render(<AllTasksPage />)

        fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
        expect(mocks.replace).toHaveBeenLastCalledWith('/tasks/all?from=sidebar', { scroll: false })
    })

    it('skips router.replace when the operation reproduces the current query', () => {
        mocks.search = ''
        const { unmount } = render(<AllTasksPage />)

        fireEvent.click(screen.getByTestId('filter-item-status-all'))
        fireEvent.click(screen.getByTestId('filter-item-kind-all'))
        fireEvent.click(screen.getByTestId('filter-item-language-all'))
        expect(mocks.replace).not.toHaveBeenCalled()
        unmount()

        mocks.search = 'status=failed&q=abc'
        render(<AllTasksPage />)

        fireEvent.click(screen.getByTestId('filter-item-status-failed'))
        fireEvent.change(screen.getByPlaceholderText('tasks.filter.searchPlaceholder'), { target: { value: 'abc' } })
        expect(mocks.replace).not.toHaveBeenCalled()
    })
})
