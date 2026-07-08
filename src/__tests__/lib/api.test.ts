import { afterEach, describe, it, expect, vi } from 'vitest'
import { resolveApiBase, ApiError, api, fetchCsApi } from '@/lib/api'
import { fetchRaw } from '@/lib/api/_client'

afterEach(() => {
    if (typeof window !== 'undefined') {
        delete window.__CS_RUNTIME_CONFIG__
        window.localStorage.clear()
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
    })

    it('is an instance of Error', () => {
        const err = new ApiError(500, 'Internal')
        expect(err).toBeInstanceOf(Error)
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
    it('does not send localStorage bearer tokens by default', async () => {
        window.localStorage.setItem('token', 'legacy-token')
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ projects: [], total: 0 })))
        vi.stubGlobal('fetch', fetchMock)

        await api.projects.list()

        expect(fetchMock).toHaveBeenCalledWith('/api/cs/projects', expect.objectContaining({
            credentials: 'same-origin',
            headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
        }))
        const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined
        expect((init?.headers as Record<string, string>).Authorization).toBeUndefined()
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
        expect((init?.headers as Record<string, string>).Authorization).toBeUndefined()
    })

    it('keeps direct bearer injection behind an explicit runtime flag', async () => {
        window.__CS_RUNTIME_CONFIG__ = { allowLocalBearer: true }
        window.localStorage.setItem('token', 'legacy-token')
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ ok: true })))
        vi.stubGlobal('fetch', fetchMock)

        await fetchRaw('/projects')

        expect(fetchMock).toHaveBeenCalledWith('/api/v1/projects', expect.objectContaining({
            headers: expect.objectContaining({ Authorization: 'Bearer legacy-token' }),
        }))
    })
})
