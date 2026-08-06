import { afterEach, describe, it, expect, vi } from 'vitest'
import { resolveApiBase, resolveCsApiUrl, ApiError, api, fetchCsApi } from '@/lib/api'
import { fetchApi, fetchApiBlob, fetchCsRaw, fetchPublicApi, fetchRaw } from '@/lib/api/_client'

afterEach(() => {
    if (typeof window !== 'undefined') {
        delete window.__CS_RUNTIME_CONFIG__
        window.localStorage.clear()
        document.cookie = 'cs_csrf=; Max-Age=0; path=/'
    }
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
})

describe('resolveApiBase', () => {
    it('appends /api/v1 when not present', () => {
        const result = resolveApiBase()
        expect(result).toMatch(/\/api\/v1$/)
    })

    it('does not double-append /api/v1', () => {
        const result = resolveApiBase()
        expect(result).not.toMatch(/\/api\/v1\/api\/v1/)
    })
})

describe('resolveCsApiUrl', () => {
    it('maps API v1 paths to the authenticated BFF path', () => {
        expect(resolveCsApiUrl('/projects')).toBe('/api/cs/projects')
        expect(resolveCsApiUrl('/api/v1/projects')).toBe('/api/cs/projects')
        expect(resolveCsApiUrl('http://backend:8080/api/v1/projects?page=1')).toBe('/api/cs/projects?page=1')
    })

    it('keeps unrelated external URLs unchanged', () => {
        expect(resolveCsApiUrl('https://example.com/image.png')).toBe('https://example.com/image.png')
    })
})

describe('ApiError', () => {
    it('sets status and message', () => {
        const err = new ApiError(404, 'Not Found')
        expect(err.status).toBe(404)
        expect(err.message).toBe('Not Found')
        expect(err.name).toBe('ApiError')
    })

    it('stores response body', () => {
        const body = { error: 'detail' }
        const err = new ApiError(400, 'Bad Request', body)
        expect(err.body).toEqual(body)
        expect(err.code).toBe('bad_request')
    })

    it('is an instance of Error', () => {
        const err = new ApiError(500, 'Internal')
        expect(err).toBeInstanceOf(Error)
    })

    it('stores normalized error envelope metadata', () => {
        const err = new ApiError(409, 'Version conflict', { ok: false }, {
            code: 'version_conflict',
            requestId: 'req-12345678',
            traceId: 'trace-12345678',
            details: { expected: 2 },
        })

        expect(err.code).toBe('version_conflict')
        expect(err.requestId).toBe('req-12345678')
        expect(err.traceId).toBe('trace-12345678')
        expect(err.details).toEqual({ expected: 2 })
    })
})

describe('api.projects.listAll', () => {
    it('fetches subsequent pages until the backend total is reached', async () => {
        const fetchMock = vi.fn((url: string | URL | Request) => {
            const href = String(url)
            const page = href.includes('page=2') ? 2 : 1
            const body = page === 1
                ? { projects: [{ id: 'p1' }, { id: 'p2' }], total: 3, page: 1, page_size: 2 }
                : { projects: [{ id: 'p3' }], total: 3, page: 2, page_size: 2 }

            return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
        })
        vi.stubGlobal('fetch', fetchMock)

        const result = await api.projects.listAll({ page_size: 2 })

        expect(result.projects.map((project) => project.id)).toEqual(['p1', 'p2', 'p3'])
        expect(fetchMock).toHaveBeenCalledTimes(2)
        expect(String(fetchMock.mock.calls[0][0])).toContain('/projects?page=1&page_size=2')
        expect(String(fetchMock.mock.calls[1][0])).toContain('/projects?page=2&page_size=2')
    })
})

describe('auth header handling', () => {
    it('normalizes backend error envelopes into ApiError fields', async () => {
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
            request_id: 'req-12345678',
            trace_id: 'trace-12345678',
            code: 'not_found',
            message: 'Project not found',
            details: { project_id: 'p-missing' },
        }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)

        await expect(fetchApi('/projects/p-missing')).rejects.toMatchObject({
            status: 404,
            code: 'not_found',
            message: 'Project not found',
            requestId: 'req-12345678',
            traceId: 'trace-12345678',
            details: { project_id: 'p-missing' },
        })
    })

    it('falls back to headers and legacy error text for old responses', async () => {
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
            error: 'Legacy failed',
            details: 'legacy detail',
        }), {
            status: 500,
            headers: {
                'Content-Type': 'application/json',
                'X-Request-Id': 'req-from-header',
                'X-Trace-Id': 'trace-from-header',
            },
        }))
        vi.stubGlobal('fetch', fetchMock)

        await expect(fetchApi('/legacy')).rejects.toMatchObject({
            status: 500,
            code: 'internal_error',
            message: 'Legacy failed',
            requestId: 'req-from-header',
            traceId: 'trace-from-header',
            details: 'legacy detail',
        })
    })

    it('routes generic JSON API calls through /api/cs', async () => {
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ hooks: [] })))
        vi.stubGlobal('fetch', fetchMock)

        await fetchApi('/hooks')

        expect(fetchMock).toHaveBeenCalledWith('/api/cs/hooks', expect.objectContaining({
            credentials: 'same-origin',
            headers: expect.any(Headers),
        }))
        const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined
        expect((init?.headers as Headers).get('Content-Type')).toBe('application/json')
        expect((init?.headers as Headers).get('Authorization')).toBeNull()
    })

    it('does not send localStorage bearer tokens by default', async () => {
        window.localStorage.setItem('token', 'legacy-token')
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ projects: [], total: 0 })))
        vi.stubGlobal('fetch', fetchMock)

        await api.projects.list()

        expect(fetchMock).toHaveBeenCalledWith('/api/cs/projects', expect.objectContaining({
            credentials: 'same-origin',
            headers: expect.any(Headers),
        }))
        const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined
        expect((init?.headers as Headers).get('Content-Type')).toBe('application/json')
        expect((init?.headers as Headers).get('Authorization')).toBeNull()
    })

    it('does not send localStorage bearer tokens on direct fetchRaw by default', async () => {
        window.localStorage.setItem('token', 'legacy-token')
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ ok: true })))
        vi.stubGlobal('fetch', fetchMock)

        await fetchRaw('/projects')

        const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined
        expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/projects')
        expect((init?.headers as Record<string, string>).Authorization).toBeUndefined()
    })

    it('never attaches bearer tokens to /api/cs requests', async () => {
        window.__CS_RUNTIME_CONFIG__ = { allowLocalBearer: true }
        window.localStorage.setItem('token', 'legacy-token')
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ ok: true })))
        vi.stubGlobal('fetch', fetchMock)

        await fetchCsApi('/auth/me')
        const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined
        expect((init?.headers as Headers).get('Authorization')).toBeNull()
    })

    it('keeps direct bearer injection behind an explicit runtime flag', async () => {
        window.__CS_RUNTIME_CONFIG__ = { allowLocalBearer: true }
        window.localStorage.setItem('token', 'legacy-token')
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ ok: true })))
        vi.stubGlobal('fetch', fetchMock)

        await fetchRaw('/projects')

        expect(fetchMock).toHaveBeenCalledWith('/api/v1/projects', expect.objectContaining({
            headers: expect.any(Headers),
        }))
        const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined
        expect((init?.headers as Headers).get('Authorization')).toBe('Bearer legacy-token')
    })

    it('routes blob downloads through /api/cs and preserves response metadata', async () => {
        const fetchMock = vi.fn<typeof fetch>(async () => new Response('hello', {
            headers: {
                'Content-Disposition': 'attachment; filename="report.txt"',
                'Content-Type': 'text/plain',
            },
        }))
        vi.stubGlobal('fetch', fetchMock)

        const result = await fetchApiBlob('/artifacts/a1/download')

        expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/cs/artifacts/a1/download')
        expect(result.filename).toBe('report.txt')
        expect(result.contentType).toBe('text/plain')
        expect(await result.blob.text()).toBe('hello')
    })

    it('sends FormData through /api/cs without forcing a JSON content-type', async () => {
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ ok: true })))
        vi.stubGlobal('fetch', fetchMock)
        document.cookie = 'cs_csrf=csrf-token-123456; path=/'
        const form = new FormData()
        form.set('file', new Blob(['hello']), 'hello.txt')

        await fetchCsRaw('/projects/p1/space/upload', { method: 'POST', body: form })

        expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/cs/projects/p1/space/upload')
        const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined
        expect(init?.body).toBe(form)
        expect((init?.headers as Headers).get('Content-Type')).toBeNull()
        expect((init?.headers as Headers).get('X-CSRF-Token')).toBe('csrf-token-123456')
    })

    it('keeps anonymous public API calls direct and bearer-free', async () => {
        window.__CS_RUNTIME_CONFIG__ = { allowLocalBearer: true }
        window.localStorage.setItem('token', 'legacy-token')
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ session_id: 's1' })))
        vi.stubGlobal('fetch', fetchMock)

        await fetchPublicApi('/cody/public/chat', { method: 'POST', body: JSON.stringify({ message: 'hi' }) })

        expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/cody/public/chat')
        const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined
        expect((init?.headers as Headers).get('Authorization')).toBeNull()
    })
})
