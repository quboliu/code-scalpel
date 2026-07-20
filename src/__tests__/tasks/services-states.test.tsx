import type { ReactNode } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import TasksServicesPage from '@/app/(dashboard)/tasks/services/page'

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

vi.mock('@/lib/api', () => ({ api: { observability: { get: vi.fn() } } }))
vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'en',
        t: (key: string, vars?: Record<string, string | number>) => vars?.date ? `${key}: ${vars.date}` : key,
    }),
}))
vi.mock('@/components/viz/StatTile', () => ({
    StatTile: ({ label, value }: { label: ReactNode; value: ReactNode }) => <div>{label}: {value}</div>,
}))
vi.mock('@/components/hf/AssetGrid', () => ({
    AssetGrid: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
vi.mock('@/components/hf/CardSkeleton', () => ({ CardSkeleton: () => <div data-testid="services-skeleton" /> }))
vi.mock('@/components/hf/EmptyState', () => ({
    EmptyState: ({ title, action }: { title: ReactNode; action?: ReactNode }) => (
        <div data-testid="services-empty-state">{title}{action}</div>
    ),
}))
vi.mock('@/components/hf/PageHeader', () => ({
    PageHeader: ({ title, action }: { title: ReactNode; action?: ReactNode }) => <header>{title}{action}</header>,
}))

const servicesData = {
    generated_at: '2026-07-20T08:00:00Z',
    services: [{
        key: 'api',
        name: 'API Server',
        status: 'up',
        detail: 'Current request served by API server',
    }],
    links: [],
    worker_pools: [],
    metrics: [],
}

function queryResult(overrides: Record<string, unknown> = {}) {
    return {
        data: servicesData,
        isLoading: false,
        error: null,
        refetch: vi.fn().mockResolvedValue({}),
        isFetching: false,
        dataUpdatedAt: Date.parse('2026-07-20T08:30:00Z'),
        ...overrides,
    }
}

describe('/tasks/services stale data', () => {
    beforeEach(() => {
        mocks.query = queryResult()
        mocks.config = undefined
    })

    afterEach(() => cleanup())

    it('keeps service health content on background failure and clears the notice after recovery', () => {
        mocks.query = queryResult({ error: new Error('background failure') })
        const view = render(<TasksServicesPage />)

        const stale = screen.getByTestId('services-data-stale')
        expect(stale.getAttribute('role')).toBe('status')
        expect(stale.textContent).toContain('tasks.dataHealth.refreshFailedAt')
        expect(stale.textContent).toContain('2026')
        expect(screen.getByText('API Server')).toBeTruthy()
        expect(screen.queryByTestId('services-empty-state')).toBeNull()
        expect((mocks.config as { refetchInterval: number }).refetchInterval).toBe(15000)

        mocks.query = queryResult()
        view.rerender(<TasksServicesPage />)
        expect(screen.queryByTestId('services-data-stale')).toBeNull()
        expect(screen.getByText('API Server')).toBeTruthy()
    })

    it('keeps the full retryable error when no cached data exists', () => {
        mocks.query = queryResult({ data: undefined, error: new Error('initial failure'), dataUpdatedAt: 0 })
        render(<TasksServicesPage />)

        expect(screen.getByTestId('services-empty-state')).toBeTruthy()
        expect(screen.queryByTestId('services-data-stale')).toBeNull()
        expect(screen.queryByText('API Server')).toBeNull()
    })
})
