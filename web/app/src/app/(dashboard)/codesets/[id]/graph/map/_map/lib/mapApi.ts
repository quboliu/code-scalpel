// manifest / tiles 取数（设计 D6/D8）。protobuf 二进制走 arraybuffer。
// 强 ETag 由后端发，浏览器 HTTP 缓存自动 If-None-Match 304（fetch 默认 cache 行为），
// 前端无需手动管 ETag（S2 交付说明：直接灌 fetch 缓存）。

import { resolveApiBase } from '@/lib/api'
import { decodeManifest, decodeTileBatch } from './decode'
import type { MapManifest, TileBatch } from './types'
import { serializeCells, type Cell } from './cells'

function authHeaders(): HeadersInit {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null
    return token ? { Authorization: `Bearer ${token}` } : {}
}

export class MapNotReadyError extends Error {}

export async function fetchManifest(projectId: string, signal?: AbortSignal): Promise<MapManifest> {
    const url = `${resolveApiBase()}/projects/${projectId}/graph/map/manifest`
    const res = await fetch(url, { headers: authHeaders(), signal })
    if (res.status === 404) {
        throw new MapNotReadyError('地图尚未生成（manifest 404）')
    }
    if (!res.ok) {
        throw new Error(`manifest 请求失败：${res.status}`)
    }
    const buf = new Uint8Array(await res.arrayBuffer())
    return decodeManifest(buf)
}

export async function fetchTiles(
    projectId: string,
    lod: number,
    cells: Cell[],
    signal?: AbortSignal,
): Promise<TileBatch> {
    const cellsParam = serializeCells(cells)
    const url = `${resolveApiBase()}/projects/${projectId}/graph/map/tiles?lod=${lod}&cells=${encodeURIComponent(cellsParam)}`
    const res = await fetch(url, { headers: authHeaders(), signal })
    if (!res.ok) {
        throw new Error(`tiles 请求失败：${res.status}`)
    }
    const buf = new Uint8Array(await res.arrayBuffer())
    return decodeTileBatch(buf)
}
