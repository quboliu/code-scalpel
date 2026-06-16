import { afterEach, describe, expect, it, vi } from 'vitest'

import { fetchMapGeoJSON, type MapGeoJSONRequestError } from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi'

describe('fetchMapGeoJSON', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('includes backend error details when GeoJSON request fails', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response(
            JSON.stringify({ error: 'Invalid project ID' }),
            { status: 400, headers: { 'content-type': 'application/json' } },
        )))

        await expect(fetchMapGeoJSON('[xx]')).rejects.toMatchObject({
            status: 400,
            message: 'geojson 请求失败：400 Invalid project ID',
        } satisfies Partial<MapGeoJSONRequestError>)
    })
})
