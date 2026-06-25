import { describe, it, expect } from 'vitest'
import { resolveApiBase, ApiError } from '@/lib/api'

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
