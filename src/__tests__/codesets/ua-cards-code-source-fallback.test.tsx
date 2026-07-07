import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import CardsGraphPage from '@/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage'
import type { CardsGraphModel } from '@/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel'

vi.mock('@/lib/i18n', () => ({
    useI18n: () => ({
        locale: 'zh',
        setLocale: vi.fn(),
        t: (key: string) => key,
        list: () => [],
    }),
}))

vi.mock('next-intl', async () => {
    const messages = await import('../../../messages/zh.json')
    return {
        useMessages: () => messages.default,
    }
})

// Replace the heavy React Flow view with a probe that surfaces which structural
// model the page resolved (native CodeGraph vs Map GeoJSON fallback).
vi.mock('@/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView', () => ({
    default: ({ model }: { model: CardsGraphModel }) => (
        <div
            data-testid="cards-view-probe"
            data-packages={model.packages.map((pkg) => pkg.id).join(',')}
            data-code-source-issue={String(model.issues.some((issue) => issue.category === 'code-source'))}
        />
    ),
}))

describe('CardsGraphPage native-first code source', () => {
    beforeEach(() => {
        window.localStorage.clear()
        window.localStorage.setItem('token', 'test-token')
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('renders the native CodeGraph model and skips Map GeoJSON when native is usable', async () => {
        const fetchMock = routeFetch({ codeBody: JSON.stringify(codeGraphFixture()) })
        vi.stubGlobal('fetch', fetchMock)

        render(<CardsGraphPage projectId="p1" />)

        const probe = await waitFor(() => screen.getByTestId('cards-view-probe'), { timeout: 5000 })
        expect(probe.getAttribute('data-packages')).toContain('pkg:native-core')
        expect(geojsonCalled(fetchMock)).toBe(false)
    })

    it('falls back to the Map GeoJSON model when the native source is missing', async () => {
        const fetchMock = routeFetch({ codeStatus: 204, geojsonBody: JSON.stringify(geojsonFixture()) })
        vi.stubGlobal('fetch', fetchMock)

        render(<CardsGraphPage projectId="p1" />)

        const probe = await waitFor(() => screen.getByTestId('cards-view-probe'), { timeout: 5000 })
        expect(probe.getAttribute('data-packages')).toContain('geojson-pkg')
        expect(geojsonCalled(fetchMock)).toBe(true)
    })

    it('falls back without white-screening and surfaces a diagnostic when native is invalid', async () => {
        const fetchMock = routeFetch({ codeBody: '{not-json', geojsonBody: JSON.stringify(geojsonFixture()) })
        vi.stubGlobal('fetch', fetchMock)

        render(<CardsGraphPage projectId="p1" />)

        const probe = await waitFor(() => screen.getByTestId('cards-view-probe'), { timeout: 5000 })
        expect(probe.getAttribute('data-packages')).toContain('geojson-pkg')
        expect(probe.getAttribute('data-code-source-issue')).toBe('true')
    })

    it('keeps the slice I empty state when native is missing and Map GeoJSON is not ready', async () => {
        const fetchMock = routeFetch({ codeStatus: 204, geojsonStatus: 404 })
        vi.stubGlobal('fetch', fetchMock)

        render(<CardsGraphPage projectId="p1" />)

        await waitFor(() => {
            expect(screen.getByTestId('ua-cards-status-main').getAttribute('data-state')).toBe('empty')
        }, { timeout: 5000 })
        expect(screen.queryByTestId('cards-view-probe')).toBeNull()
    })
})

type RouteOptions = {
    codeBody?: string
    codeStatus?: number
    geojsonBody?: string
    geojsonStatus?: number
}

function routeFetch(options: RouteOptions) {
    return vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/graph/map/geojson')) {
            if (options.geojsonStatus) return new Response(null, { status: options.geojsonStatus })
            return jsonResponse(options.geojsonBody ?? '')
        }
        if (url.includes('/graph/code')) {
            if (options.codeStatus) return new Response(null, { status: options.codeStatus })
            return jsonResponse(options.codeBody ?? '')
        }
        // Knowledge and Domain optional native sources are absent in this fixture.
        return new Response(null, { status: 404 })
    })
}

function geojsonCalled(fetchMock: ReturnType<typeof routeFetch>): boolean {
    return fetchMock.mock.calls.some((call) => String(call[0]).includes('/graph/map/geojson'))
}

function jsonResponse(body: string): Response {
    return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })
}

function codeGraphFixture() {
    return {
        version: '1.0.0',
        kind: 'code',
        project: {
            name: 'Native Code Fixture',
            languages: ['go'],
            frameworks: [],
            description: 'Native CodeGraph fixture',
            analyzedAt: '2026-06-20T00:00:00.000Z',
            gitCommitHash: 'abc123',
        },
        nodes: [
            codeNode('pkg:native-core', 'module', 'native-core', { role: 'package', packageId: 'pkg:native-core' }),
            codeNode('file:native-core/a.go', 'file', 'a.go', { role: 'file', packageId: 'pkg:native-core' }),
            codeNode('sym:Alpha', 'function', 'Alpha', { role: 'symbol', packageId: 'pkg:native-core', fileId: 'file:native-core/a.go', originalType: 'Function', loc: 10, degree: 2 }),
            codeNode('sym:Beta', 'class', 'Beta', { role: 'symbol', packageId: 'pkg:native-core', fileId: 'file:native-core/a.go', originalType: 'Class', loc: 20, degree: 1 }),
        ],
        edges: [
            { source: 'sym:Alpha', target: 'sym:Beta', type: 'calls', direction: 'forward', weight: 0.7 },
        ],
        layers: [],
        tour: [],
    }
}

function codeNode(id: string, type: string, name: string, codeMeta: Record<string, unknown>) {
    return {
        id,
        type,
        name,
        summary: `${name} summary`,
        tags: [],
        complexity: 'moderate',
        codeMeta,
    }
}

function geojsonFixture() {
    return {
        type: 'FeatureCollection',
        properties: { project: { name: 'GeoJSON Project', languages: [], frameworks: [] } },
        features: [
            geoFeature('d', { kind: 'district', packageId: 'geojson-pkg', fileCount: 1 }),
            geoFeature('b', { kind: 'building', fileId: 'geojson-pkg/main.go', packageId: 'geojson-pkg', name: 'main.go' }),
            geoFeature('s', { kind: 'symbol', symbolId: 'gsym:Main', fileId: 'geojson-pkg/main.go', name: 'Main', symbolKind: 'Function', loc: 5, degree: 1 }),
        ],
    }
}

function geoFeature(id: string, properties: Record<string, unknown>) {
    return {
        type: 'Feature',
        id,
        geometry: { type: 'Point', coordinates: [0, 0] },
        properties,
    }
}
