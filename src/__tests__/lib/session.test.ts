import { afterEach, describe, expect, it } from 'vitest'
import {
    readRequestBearerToken,
    readSessionToken,
    requestBearerFallbackEnabled,
    sessionCookieOptions,
} from '@/lib/server/session'

const ORIGINAL_ALLOW = process.env.CS_ALLOW_REQUEST_BEARER
const ORIGINAL_SECURE = process.env.CS_SESSION_COOKIE_SECURE

function request(cookieToken?: string, authorization?: string) {
    return {
        headers: new Headers(authorization ? { authorization } : {}),
        cookies: {
            get: (name: string) => (name === 'cs_token' && cookieToken ? { value: cookieToken } : undefined),
        },
    }
}

afterEach(() => {
    process.env.CS_ALLOW_REQUEST_BEARER = ORIGINAL_ALLOW
    process.env.CS_SESSION_COOKIE_SECURE = ORIGINAL_SECURE
})

describe('session token reader', () => {
    it('reads the HttpOnly cookie value first', () => {
        process.env.CS_ALLOW_REQUEST_BEARER = '1'
        expect(readSessionToken(request('cookie-token', 'Bearer header-token'))).toBe('cookie-token')
    })

    it('rejects request Authorization by default', () => {
        delete process.env.CS_ALLOW_REQUEST_BEARER
        expect(requestBearerFallbackEnabled()).toBe(false)
        expect(readSessionToken(request(undefined, 'Bearer injected-token'))).toBeNull()
    })

    it('allows request Authorization only behind the explicit compatibility flag', () => {
        process.env.CS_ALLOW_REQUEST_BEARER = 'true'
        expect(requestBearerFallbackEnabled()).toBe(true)
        expect(readSessionToken(request(undefined, 'Bearer legacy-token'))).toBe('legacy-token')
    })

    it('parses bearer headers strictly', () => {
        expect(readRequestBearerToken('Bearer abc.def')).toBe('abc.def')
        expect(readRequestBearerToken('Basic abc')).toBeNull()
        expect(readRequestBearerToken(null)).toBeNull()
    })

    it('uses HttpOnly same-site session cookie options', () => {
        process.env.CS_SESSION_COOKIE_SECURE = '1'
        expect(sessionCookieOptions()).toMatchObject({
            name: 'cs_token',
            httpOnly: true,
            sameSite: 'lax',
            secure: true,
            path: '/',
        })
    })
})
