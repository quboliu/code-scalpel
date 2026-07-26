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
        t: (key: string, vars?: Record<string, string | number>) => {
            if (vars?.date) return `${key}: ${vars.date}`
            if (vars?.name) return `${key}: ${vars.name}`
            return key
        },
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

function servicesQuery(services: Record<string, unknown>[], extra: Record<string, unknown> = {}) {
    return queryResult({
        data: {
            generated_at: '2026-07-20T08:00:00Z',
            services,
            links: [],
            worker_pools: [],
            metrics: [],
            ...extra,
        },
    })
}

describe('/tasks/services status ordering', () => {
    afterEach(() => cleanup())

    it('sorts down, degraded, unknown before up and keeps server order within a status', () => {
        const services = [
            { key: 'up-a', name: 'Up Alpha', status: 'up' },
            { key: 'down-a', name: 'Down Alpha', status: 'down' },
            { key: 'degraded-a', name: 'Degraded Alpha', status: 'degraded' },
            { key: 'unknown-a', name: 'Unknown Alpha', status: 'unknown' },
            { key: 'down-b', name: 'Down Beta', status: 'down' },
        ]
        mocks.query = servicesQuery(services)
        render(<TasksServicesPage />)

        const names = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
        expect(names).toEqual(['Down Alpha', 'Down Beta', 'Degraded Alpha', 'Unknown Alpha', 'Up Alpha'])
        // 原始 API 数据顺序不被排序副作用改写
        expect((mocks.query.data as { services: { key: string }[] }).services.map((s) => s.key)).toEqual([
            'up-a',
            'down-a',
            'degraded-a',
            'unknown-a',
            'down-b',
        ])
    })
})

describe('/tasks/services safe service links', () => {
    afterEach(() => cleanup())

    it('prefers a valid canonical url over the port fallback and names the link', () => {
        mocks.query = servicesQuery([
            { key: 'grafana', name: 'Grafana', status: 'up', port: 3000, url: 'https://grafana.example.com/d/abc' },
        ])
        render(<TasksServicesPage />)

        const link = screen.getByRole('link', { name: 'observability.ariaOpenNamed: Grafana' })
        expect(link.getAttribute('href')).toBe('https://grafana.example.com/d/abc')
        expect(link.getAttribute('target')).toBe('_blank')
        expect(link.getAttribute('rel')).toBe('noreferrer')
        expect(link.textContent).toContain('observability.openService')
    })

    it('accepts plain http canonical urls', () => {
        mocks.query = servicesQuery([{ key: 'api', name: 'API Server', status: 'up', url: 'http://example.com:8080/health' }])
        render(<TasksServicesPage />)

        expect(screen.getByRole('link', { name: 'observability.ariaOpenNamed: API Server' }).getAttribute('href')).toBe(
            'http://example.com:8080/health',
        )
    })

    it('refuses javascript:, data:, and relative urls without falling back to the port', () => {
        for (const bad of ['javascript:alert(1)', 'data:text/html,<p>x</p>', '/internal/only']) {
            cleanup()
            mocks.query = servicesQuery([{ key: 'api', name: 'API Server', status: 'up', port: 9100, url: bad }])
            const { container } = render(<TasksServicesPage />)

            expect(screen.queryByRole('link')).toBeNull()
            expect(screen.getByText('observability.linkUnavailable')).toBeTruthy()
            expect(container.innerHTML).not.toContain('9100')
        }
    })

    it('treats an explicitly delivered empty-string url as invalid and never falls back to the port', () => {
        mocks.query = servicesQuery([{ key: 'api', name: 'API Server', status: 'up', port: 9100, url: '' }])
        const { container } = render(<TasksServicesPage />)

        expect(screen.queryByRole('link')).toBeNull()
        expect(screen.getByText('observability.linkUnavailable')).toBeTruthy()
        expect(container.innerHTML).not.toContain('9100')
    })

    it('uses an explicitly-labelled host+port fallback only when url is missing', () => {
        mocks.query = servicesQuery([{ key: 'minio', name: 'MinIO/S3', status: 'degraded', port: 9001 }])
        render(<TasksServicesPage />)

        const link = screen.getByRole('link', { name: 'observability.ariaOpenInferred: MinIO/S3' })
        expect(link.getAttribute('href')).toBe('http://localhost:9001')
        expect(link.textContent).toContain('observability.openInferred')
    })

    it('explains internal services that have neither url nor port', () => {
        mocks.query = servicesQuery([{ key: 'postgres', name: 'PostgreSQL', status: 'up' }])
        render(<TasksServicesPage />)

        expect(screen.queryByRole('link')).toBeNull()
        expect(screen.getByText('observability.internalService')).toBeTruthy()
    })
})

describe('/tasks/services quick links', () => {
    afterEach(() => cleanup())

    it('prefers canonical url and exposes a named aria-label', () => {
        mocks.query = servicesQuery([], {
            links: [{ label: 'Grafana', port: 3000, description: 'Dashboards', url: 'https://grafana.example.com' }],
        })
        render(<TasksServicesPage />)

        const link = screen.getByRole('link', { name: 'observability.ariaOpenNamed: Grafana' })
        expect(link.getAttribute('href')).toBe('https://grafana.example.com/')
    })

    it('labels the port+path fallback as inferred', () => {
        mocks.query = servicesQuery([], {
            links: [{ label: 'Neo4j Browser', port: 7474, description: 'Inspect graph data' }],
        })
        render(<TasksServicesPage />)

        const link = screen.getByRole('link', { name: 'observability.ariaOpenInferred: Neo4j Browser' })
        expect(link.getAttribute('href')).toBe('http://localhost:7474')
        expect(link.textContent).toContain('observability.openInferred')
    })

    it('renders an invalid quick-link url as a non-link card with an honest note', () => {
        mocks.query = servicesQuery([], {
            links: [{ label: 'Grafana', port: 3000, description: 'Dashboards', url: 'javascript:alert(1)' }],
        })
        render(<TasksServicesPage />)

        expect(screen.queryByRole('link')).toBeNull()
        expect(screen.getByText('observability.linkUnavailable')).toBeTruthy()
        expect(screen.getByText('Grafana')).toBeTruthy()
    })
})

describe('/tasks/services PromQL disclosure', () => {
    afterEach(() => cleanup())

    it('exposes the metric query in a collapsible details element and omits it when absent', () => {
        mocks.query = servicesQuery([], {
            metrics: [
                {
                    key: 'http_rps',
                    label: 'API request rate',
                    value: 1.25,
                    unit: 'req/s',
                    query: 'sum(rate(codescalpel_http_requests_total[5m]))',
                    available: true,
                },
                { key: 'queue_depth', label: 'Queue depth', value: 3, unit: '', available: true },
            ],
        })
        const { container } = render(<TasksServicesPage />)

        const disclosures = container.querySelectorAll('details')
        expect(disclosures.length).toBe(1)
        const disclosure = disclosures[0]
        expect(disclosure.querySelector('summary')?.textContent).toBe('observability.promqlQuery')
        const code = disclosure.querySelector('code')
        expect(code?.textContent).toBe('sum(rate(codescalpel_http_requests_total[5m]))')
        expect(code?.className).toContain('font-mono')
        expect(code?.className).toContain('overflow-x-auto')
    })
})
