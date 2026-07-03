import { afterEach, describe, it, expect, vi } from 'vitest'
import { resolveApiBase, ApiError, api } from '@/lib/api'

afterEach(() => {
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
