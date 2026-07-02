import { describe, it, expect, beforeEach } from 'vitest'
import { useAuthStore } from '@/stores/useAuthStore'
import { TOKEN_COOKIE } from '@/lib/authConstants'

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
        document.cookie = `${TOKEN_COOKIE}=; path=/; max-age=0`
    })

    it('has correct initial state', () => {
        const state = useAuthStore.getState()
        expect(state.user).toBeNull()
        expect(state.token).toBeNull()
        expect(state.isLoading).toBe(false)
        expect(state.isAuthenticated).toBe(false)
    })

    it('logout clears state and token', () => {
        localStorage.setItem('token', 'test-token')
        document.cookie = `${TOKEN_COOKIE}=test-token; path=/`
        useAuthStore.setState({
            user: { id: '1', email: 'test@test.com', display_name: 'Test' },
            token: 'test-token',
            isAuthenticated: true,
        })

        useAuthStore.getState().logout()

        const state = useAuthStore.getState()
        expect(state.user).toBeNull()
        expect(state.token).toBeNull()
        expect(state.isAuthenticated).toBe(false)
        expect(localStorage.getItem('token')).toBeNull()
        expect(document.cookie).not.toContain(`${TOKEN_COOKIE}=`)
    })

    it('checkAuth sets unauthenticated and clears stale cookie when no token', async () => {
        document.cookie = `${TOKEN_COOKIE}=stale-token; path=/`

        await useAuthStore.getState().checkAuth()

        const state = useAuthStore.getState()
        expect(state.isAuthenticated).toBe(false)
        expect(state.user).toBeNull()
        expect(document.cookie).not.toContain(`${TOKEN_COOKIE}=`)
    })
})
