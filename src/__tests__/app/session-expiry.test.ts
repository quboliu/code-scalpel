import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handleSessionExpiry } from '@/app/providers'
import { ApiError } from '@/lib/api'
import { useAuthStore } from '@/stores/useAuthStore'

// 全局会话失效拦截器（providers.tsx）的安全行为回归护栏：
// 401（会话失效）且当前已登录 → 登出；已登出不重复；403（已登录无权）不登出；
// 非 ApiError 不登出。防未来重构悄悄改变会话失效语义（如误把 403 当登出）。
describe('handleSessionExpiry', () => {
    let logoutSpy: ReturnType<typeof vi.fn>

    beforeEach(() => {
        logoutSpy = vi.fn()
        vi.spyOn(useAuthStore, 'getState').mockReturnValue({
            isAuthenticated: true,
            logout: logoutSpy,
        } as unknown as ReturnType<typeof useAuthStore.getState>)
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('logs out on a 401 ApiError while authenticated', () => {
        handleSessionExpiry(new ApiError(401, 'unauthorized'))
        expect(logoutSpy).toHaveBeenCalledTimes(1)
    })

    it('does not log out again when already unauthenticated (guard against login-page probe loop)', () => {
        vi.spyOn(useAuthStore, 'getState').mockReturnValue({
            isAuthenticated: false,
            logout: logoutSpy,
        } as unknown as ReturnType<typeof useAuthStore.getState>)
        handleSessionExpiry(new ApiError(401, 'unauthorized'))
        expect(logoutSpy).not.toHaveBeenCalled()
    })

    it('does NOT log out on 403 (authenticated but forbidden — authz denial, not session expiry)', () => {
        handleSessionExpiry(new ApiError(403, 'forbidden'))
        expect(logoutSpy).not.toHaveBeenCalled()
    })

    it('does not log out on a non-ApiError', () => {
        handleSessionExpiry(new Error('network boom'))
        handleSessionExpiry('not even an error')
        expect(logoutSpy).not.toHaveBeenCalled()
    })

    it('does not log out on other ApiError statuses (404/500)', () => {
        handleSessionExpiry(new ApiError(404, 'not found'))
        handleSessionExpiry(new ApiError(500, 'server error'))
        expect(logoutSpy).not.toHaveBeenCalled()
    })
})
