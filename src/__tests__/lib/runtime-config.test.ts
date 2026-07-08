import { afterEach, describe, expect, it, vi } from 'vitest'

import { getRuntimeConfig } from '@/lib/runtime-config'

afterEach(() => {
    if (typeof window !== 'undefined') {
        delete window.__CS_RUNTIME_CONFIG__
    }
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
})

describe('getRuntimeConfig', () => {
    it('reads browser runtime config from window', () => {
        window.__CS_RUNTIME_CONFIG__ = {
            apiUrl: 'https://api.example.com',
            hocuspocusUrl: 'wss://collab.example.com',
            allowLocalBearer: true,
        }

        expect(getRuntimeConfig()).toEqual({
            apiUrl: 'https://api.example.com',
            hocuspocusUrl: 'wss://collab.example.com',
            allowLocalBearer: true,
        })
    })

    it('returns an empty object when browser runtime config is missing', () => {
        delete window.__CS_RUNTIME_CONFIG__

        expect(getRuntimeConfig()).toEqual({})
    })

    it('reads server runtime config from process env when window is unavailable', () => {
        vi.stubGlobal('window', undefined)
        vi.stubEnv('CS_API_URL', 'https://api.ssr.example.com')
        vi.stubEnv('CS_HOCUSPOCUS_URL', 'wss://collab.ssr.example.com')
        vi.stubEnv('CS_ALLOW_LOCAL_BEARER', '1')

        expect(getRuntimeConfig()).toEqual({
            apiUrl: 'https://api.ssr.example.com',
            hocuspocusUrl: 'wss://collab.ssr.example.com',
            allowLocalBearer: true,
        })
    })
})
