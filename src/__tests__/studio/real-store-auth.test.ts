import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { realStore } from '@/lib/studio/realStore'

describe('realStore auth forwarding', () => {
    beforeEach(() => {
        window.localStorage.clear()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('does not send localStorage tokens to the /api/cs proxy', async () => {
        window.localStorage.setItem('token', 'current-user-token')
        const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ nodes: [] }), {
            headers: { 'content-type': 'application/json' },
        }))
        vi.stubGlobal('fetch', fetchMock)

        await realStore.tree()

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/cs/studio/nodes',
            expect.objectContaining({
                cache: 'no-store',
                headers: expect.any(Headers),
            }),
        )
        const headers = fetchMock.mock.calls[0][1]?.headers as Headers
        expect(headers.get('Authorization')).toBeNull()
        expect(headers.get('Content-Type')).toBe('application/json')
    })
})
