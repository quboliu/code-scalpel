import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST as loginPost } from '@/app/api/auth/login/route'
import { POST as logoutPost } from '@/app/api/auth/logout/route'

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('auth BFF routes', () => {
    it('sets an HttpOnly cookie and does not echo the backend token in JSON', async () => {
        const user = { id: 'u1', email: 'user@example.com', display_name: 'User' }
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ token: 'server-jwt', user }), {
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
        expect(setCookie).toContain('cs_token=server-jwt')
        expect(setCookie.toLowerCase()).toContain('httponly')
        expect(setCookie.toLowerCase()).toContain('samesite=lax')
    })

    it('clears the session cookie on logout', () => {
        const res = logoutPost()
        const setCookie = res.headers.get('set-cookie') ?? ''
        expect(res.status).toBe(200)
        expect(setCookie).toContain('cs_token=')
        expect(setCookie.toLowerCase()).toContain('max-age=0')
        expect(setCookie.toLowerCase()).toContain('httponly')
    })
})
