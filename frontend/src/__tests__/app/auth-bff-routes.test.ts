import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST as loginPost } from '@/app/api/auth/login/route'
import { POST as refreshPost } from '@/app/api/auth/refresh/route'
import { POST as logoutPost } from '@/app/api/auth/logout/route'
import { POST as logoutAllPost } from '@/app/api/auth/logout-all/route'

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('auth BFF routes', () => {
    it('sets an HttpOnly cookie and does not echo the backend token in JSON', async () => {
        const user = { id: 'u1', email: 'user@example.com', display_name: 'User' }
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ token: 'server-jwt', session_token: 'server-session', user }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)

        const req = new NextRequest('http://localhost/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email: 'user@example.com', password: 'password123' }),
        })
        const res = await loginPost(req)

        expect(fetchMock).toHaveBeenCalledWith(
            'http://localhost:8080/api/v1/auth/login',
            expect.objectContaining({ method: 'POST' }),
        )
        expect(res.status).toBe(200)
        await expect(res.json()).resolves.toEqual({ user, token: null })
        const setCookie = res.headers.get('set-cookie') ?? ''
        expect(setCookie).toContain('cs_token=server-session')
        expect(setCookie).toContain('cs_csrf=')
        expect(setCookie.toLowerCase()).toContain('httponly')
        expect(setCookie.toLowerCase()).toContain('samesite=lax')
    })

    it('revokes the current backend session and clears cookies on logout', async () => {
        const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
        vi.stubGlobal('fetch', fetchMock)

        const req = new NextRequest('http://localhost/api/auth/logout', {
            method: 'POST',
            headers: {
                cookie: 'cs_token=session-token; cs_csrf=csrf-token-123456',
                'x-csrf-token': 'csrf-token-123456',
            },
        })
        const res = await logoutPost(req)

        expect(fetchMock).toHaveBeenCalledWith(
            'http://localhost:8080/api/v1/auth/sessions/current',
            expect.objectContaining({
                method: 'DELETE',
                headers: expect.objectContaining({ Authorization: 'Bearer session-token' }),
            }),
        )
        const setCookie = res.headers.get('set-cookie') ?? ''
        expect(res.status).toBe(200)
        expect(setCookie).toContain('cs_token=')
        expect(setCookie).toContain('cs_csrf=')
        expect(setCookie.toLowerCase()).toContain('max-age=0')
        expect(setCookie.toLowerCase()).toContain('httponly')
    })

    it('rejects logout when the csrf token is missing', async () => {
        const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
        vi.stubGlobal('fetch', fetchMock)

        const req = new NextRequest('http://localhost/api/auth/logout', {
            method: 'POST',
            headers: { cookie: 'cs_token=session-token; cs_csrf=csrf-token-123456' },
        })
        const res = await logoutPost(req)

        expect(res.status).toBe(403)
        expect(fetchMock).not.toHaveBeenCalled()
        await expect(res.json()).resolves.toMatchObject({ code: 'forbidden' })
    })

    it('revokes every backend session on logout all', async () => {
        const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
        vi.stubGlobal('fetch', fetchMock)

        const req = new NextRequest('http://localhost/api/auth/logout-all', {
            method: 'POST',
            headers: {
                cookie: 'cs_token=session-token; cs_csrf=csrf-token-123456',
                'x-csrf-token': 'csrf-token-123456',
            },
        })
        const res = await logoutAllPost(req)

        expect(res.status).toBe(200)
        expect(fetchMock).toHaveBeenCalledWith(
            'http://localhost:8080/api/v1/auth/sessions',
            expect.objectContaining({ method: 'DELETE' }),
        )
    })

    it('rotates the backend session token on refresh', async () => {
        const user = { id: 'u1', email: 'user@example.com', display_name: 'User' }
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ token: 'server-jwt-2', session_token: 'server-session-2', user }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)

        const req = new NextRequest('http://localhost/api/auth/refresh', {
            method: 'POST',
            headers: {
                cookie: 'cs_token=session-token; cs_csrf=csrf-token-123456',
                'x-csrf-token': 'csrf-token-123456',
            },
        })
        const res = await refreshPost(req)

        expect(res.status).toBe(200)
        expect(fetchMock).toHaveBeenCalledWith(
            'http://localhost:8080/api/v1/auth/sessions/refresh',
            expect.objectContaining({ method: 'POST' }),
        )
        expect(res.headers.get('set-cookie') ?? '').toContain('cs_token=server-session-2')
        await expect(res.json()).resolves.toEqual({ user, token: null })
    })

    it('forwards backend error envelopes and request headers', async () => {
        const envelope = {
            request_id: 'req-login-123',
            trace_id: 'trace-login-123',
            code: 'unauthorized',
            message: 'Invalid credentials',
            details: null,
        }
        const fetchMock = vi.fn(async () => new Response(JSON.stringify(envelope), {
            status: 401,
            headers: {
                'content-type': 'application/json',
                'x-request-id': envelope.request_id,
                'x-trace-id': envelope.trace_id,
            },
        }))
        vi.stubGlobal('fetch', fetchMock)

        const req = new NextRequest('http://localhost/api/auth/login', {
            method: 'POST',
            headers: { 'x-request-id': 'req-login-123' },
            body: JSON.stringify({ email: 'user@example.com', password: 'wrong' }),
        })
        const res = await loginPost(req)

        expect(fetchMock).toHaveBeenCalledWith(
            'http://localhost:8080/api/v1/auth/login',
            expect.objectContaining({
                headers: expect.objectContaining({ 'X-Request-Id': 'req-login-123' }),
            }),
        )
        expect(res.status).toBe(401)
        expect(res.headers.get('x-request-id')).toBe(envelope.request_id)
        expect(res.headers.get('x-trace-id')).toBe(envelope.trace_id)
        await expect(res.json()).resolves.toEqual(envelope)
    })

    it('returns an envelope when the backend auth response is invalid', async () => {
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)

        const req = new NextRequest('http://localhost/api/auth/login', {
            method: 'POST',
            headers: { 'x-request-id': 'req-invalid-auth' },
            body: JSON.stringify({ email: 'user@example.com', password: 'password123' }),
        })
        const res = await loginPost(req)

        expect(res.status).toBe(502)
        await expect(res.json()).resolves.toEqual({
            request_id: 'req-invalid-auth',
            trace_id: 'req-invalid-auth',
            code: 'bad_gateway',
            message: 'invalid auth response',
            details: null,
        })
    })
})
