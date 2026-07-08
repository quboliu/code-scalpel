import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest'
import { useAuthStore } from '@/stores/useAuthStore'

const user = { id: '1', email: 'test@test.com', display_name: 'Test' }

describe('useAuthStore', () => {
    beforeEach(() => {
        // Reset store state between tests
        useAuthStore.setState({
            user: null,
            token: null,
            isLoading: false,
            isAuthenticated: false,
        })
        localStorage.clear()
        vi.unstubAllGlobals()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('has correct initial state', () => {
        const state = useAuthStore.getState()
        expect(state.user).toBeNull()
        expect(state.token).toBeNull()
        expect(state.isLoading).toBe(false)
        expect(state.isAuthenticated).toBe(false)
    })

    it('login stores user state without persisting the token in browser storage', async () => {
        localStorage.setItem('token', 'legacy-token')
        localStorage.setItem('auth-storage', JSON.stringify({ state: { token: 'legacy-token' } }))
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ user, token: null }), {
            headers: { 'content-type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)

        await useAuthStore.getState().login('test@test.com', 'password123')

        const state = useAuthStore.getState()
        expect(state.user).toEqual(user)
        expect(state.token).toBeNull()
        expect(state.isAuthenticated).toBe(true)
        expect(localStorage.getItem('token')).toBeNull()
        expect(localStorage.getItem('auth-storage')).toBeNull()
        expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', expect.objectContaining({ method: 'POST' }))
    })

    it('logout clears state and legacy local tokens', async () => {
        localStorage.setItem('token', 'test-token')
        localStorage.setItem('auth-storage', JSON.stringify({ state: { token: 'test-token' } }))
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), {
            headers: { 'content-type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)
        useAuthStore.setState({
            user,
            token: 'test-token',
            isAuthenticated: true,
        })

        await useAuthStore.getState().logout()

        const state = useAuthStore.getState()
        expect(state.user).toBeNull()
        expect(state.token).toBeNull()
        expect(state.isAuthenticated).toBe(false)
        expect(localStorage.getItem('token')).toBeNull()
        expect(localStorage.getItem('auth-storage')).toBeNull()
        expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST' }))
    })

    it('checkAuth reads the session through /api/cs and keeps token null', async () => {
        const fetchMock = vi.fn(async () => new Response(JSON.stringify(user), {
            headers: { 'content-type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)

        await useAuthStore.getState().checkAuth()

        const state = useAuthStore.getState()
        expect(state.isAuthenticated).toBe(true)
        expect(state.user).toEqual(user)
        expect(state.token).toBeNull()
        expect(fetchMock).toHaveBeenCalledWith('/api/cs/auth/me', expect.objectContaining({ credentials: 'same-origin' }))
    })

    it('checkAuth sets unauthenticated and clears stale local token on 401', async () => {
        localStorage.setItem('token', 'stale-token')
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: 'unauthenticated' }), {
            status: 401,
            headers: { 'content-type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)

        await useAuthStore.getState().checkAuth()

        const state = useAuthStore.getState()
        expect(state.isAuthenticated).toBe(false)
        expect(state.user).toBeNull()
        expect(state.token).toBeNull()
        expect(localStorage.getItem('token')).toBeNull()
    })
})
