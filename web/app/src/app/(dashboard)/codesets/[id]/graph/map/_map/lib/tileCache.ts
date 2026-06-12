// 瓦片 LRU 缓存（设计 D8）。解码后的 DecodedTile 按 cellKey 缓存，
// 满则淘汰最久未访问；in-flight 去重防止同一 cell 并发重复请求。

import type { DecodedTile } from './types'
import { cellKey } from './cells'

export class TileCache {
    private max: number
    private map = new Map<string, DecodedTile>() // Map 迭代序即插入序，用于 LRU
    private inflight = new Set<string>()

    constructor(max = 1024) {
        this.max = max
    }

    key(lod: number, x: number, y: number): string {
        return cellKey(lod, x, y)
    }

    has(lod: number, x: number, y: number): boolean {
        return this.map.has(this.key(lod, x, y))
    }

    get(lod: number, x: number, y: number): DecodedTile | undefined {
        const k = this.key(lod, x, y)
        const t = this.map.get(k)
        if (t) {
            // 触达即提到最新（LRU）。
            this.map.delete(k)
            this.map.set(k, t)
        }
        return t
    }

    set(tile: DecodedTile): void {
        const k = this.key(tile.lod, tile.cellX, tile.cellY)
        if (this.map.has(k)) this.map.delete(k)
        this.map.set(k, tile)
        this.inflight.delete(k)
        while (this.map.size > this.max) {
            const oldest = this.map.keys().next().value
            if (oldest === undefined) break
            this.map.delete(oldest)
        }
    }

    // 标记某 cell 正在请求；返回 false 表示已在途/已缓存，调用方应跳过。
    markInflight(lod: number, x: number, y: number): boolean {
        const k = this.key(lod, x, y)
        if (this.map.has(k) || this.inflight.has(k)) return false
        this.inflight.add(k)
        return true
    }

    clearInflight(lod: number, x: number, y: number): void {
        this.inflight.delete(this.key(lod, x, y))
    }

    get size(): number {
        return this.map.size
    }
}
