// 地图 GeoJSON 取数（ADR 0023 修订三 / M2）。后端从固化布局产 lng/lat 几何，
// MapLibre 直接消费。鉴权走 /api/cs BFF + HttpOnly session。

import { fetchCsResponse } from '@/lib/api'

// MapGeoJSON 是后端 /graph/map/geojson 的响应：标准 FeatureCollection + 顶层 bbox
// 与诊断 properties（RFC 7946 允许 foreign members）。
export interface MapGeoJSON extends GeoJSON.FeatureCollection {
    bbox?: GeoJSON.BBox
    properties?: {
        layoutVersion?: string
        targetSpanDeg?: number
        scale?: number
        world?: { minX: number; minY: number; maxX: number; maxY: number }
        counts?: { districts: number; buildings: number; edges: number }
        project?: unknown
    }
}

// MapNotReadyError：项目尚无固化地图（端点 404），前端引导重建布局。
export class MapNotReadyError extends Error {}

// MapGeoJSONRequestError：非 404 失败。message 保持 locale 中性的技术串（携带后端 detail），
// 用户可见的本地化 wrapper 由调用方（MapLibreView，messages `map.errorRequestFailed`）拼。
export class MapGeoJSONRequestError extends Error {
    constructor(
        public readonly status: number,
        public readonly detail: string,
    ) {
        super(detail ? `geojson request failed: ${status} ${detail}` : `geojson request failed: ${status}`)
        this.name = 'MapGeoJSONRequestError'
    }
}

export async function fetchMapGeoJSON(projectId: string, signal?: AbortSignal): Promise<MapGeoJSON> {
    const res = await fetchCsResponse(`/projects/${projectId}/graph/map/geojson`, { signal })
    if (res.status === 404) {
        throw new MapNotReadyError('map layout not ready (geojson 404)')
    }
    if (!res.ok) {
        const detail = await readErrorDetail(res)
        throw new MapGeoJSONRequestError(res.status, detail)
    }
    return (await res.json()) as MapGeoJSON
}

async function readErrorDetail(res: Response): Promise<string> {
    try {
        const contentType = res.headers.get('content-type') ?? ''
        if (contentType.includes('application/json')) {
            const payload = await res.json() as { error?: unknown; details?: unknown }
            const error = typeof payload.error === 'string' ? payload.error : ''
            const details = typeof payload.details === 'string' ? payload.details : ''
            return [error, details].filter(Boolean).join(' - ')
        }
        return (await res.text()).trim().slice(0, 240)
    } catch {
        return ''
    }
}
