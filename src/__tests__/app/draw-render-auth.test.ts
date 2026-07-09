import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/draw/render/route'

afterEach(() => {
    vi.unstubAllGlobals()
})

function drawRequest(headers: HeadersInit = {}) {
    return new NextRequest('http://localhost/api/draw/render', {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            ...headers,
        },
        body: JSON.stringify({ engine: 'plantuml', source: '@startuml\nA -> B\n@enduml', format: 'svg' }),
    })
}

describe('/api/draw/render auth', () => {
    it('rejects unauthenticated POST before rendering', async () => {
        const fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)

        const res = await POST(drawRequest({ 'x-request-id': 'req-draw-401' }))

        expect(res.status).toBe(401)
        expect(fetchMock).not.toHaveBeenCalled()
        await expect(res.json()).resolves.toMatchObject({
            request_id: 'req-draw-401',
            code: 'unauthorized',
        })
    })

    it('rejects authenticated POST without csrf token', async () => {
        const fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)

        const res = await POST(drawRequest({ cookie: 'cs_token=session-token; cs_csrf=csrf-token-123456' }))

        expect(res.status).toBe(403)
        expect(fetchMock).not.toHaveBeenCalled()
        await expect(res.json()).resolves.toMatchObject({ code: 'forbidden' })
    })

    it('renders PlantUML when session and csrf are valid', async () => {
        const fetchMock = vi.fn(async () => new Response('<svg><text>ok</text></svg>', { status: 200 }))
        vi.stubGlobal('fetch', fetchMock)

        const res = await POST(drawRequest({
            cookie: 'cs_token=session-token; cs_csrf=csrf-token-123456',
            'x-csrf-token': 'csrf-token-123456',
        }))

        expect(res.status).toBe(200)
        expect(res.headers.get('content-type')).toContain('image/svg+xml')
        expect(await res.text()).toContain('<svg')
        expect(fetchMock).toHaveBeenCalledWith(
            'http://localhost:8180/svg',
            expect.objectContaining({
                method: 'POST',
                headers: { 'Content-Type': 'text/plain; charset=UTF-8' },
            }),
        )
    })
})
