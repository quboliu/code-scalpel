import { describe, it, expect } from 'vitest'
import { TileCache } from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/tileCache'
import type { DecodedTile } from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/types'

function tile(x: number, y: number): DecodedTile {
    return {
        lod: 2, cellX: x, cellY: y,
        nodes: { id: [], x: new Float64Array(0), y: new Float64Array(0), w: new Float64Array(0), h: new Float64Array(0), areaTier: new Int32Array(0), communityId: [], level: new Int32Array(0), symbolCount: new Int32Array(0) },
        roads: { points: new Float64Array(0), offset: new Int32Array(0), width: new Float64Array(0), roadType: new Int32Array(0), cornerTier: new Int32Array(0), semanticClass: [] },
        labels: { x: new Float64Array(0), y: new Float64Array(0), text: [], importance: new Int32Array(0), minLod: new Int32Array(0) },
    }
}

describe('TileCache', () => {
    it('stores and retrieves by lod/x/y', () => {
        const c = new TileCache(10)
        c.set(tile(1, 2))
        expect(c.has(2, 1, 2)).toBe(true)
        expect(c.get(2, 1, 2)?.cellX).toBe(1)
    })

    it('evicts least-recently-used when over capacity', () => {
        const c = new TileCache(2)
        c.set(tile(0, 0))
        c.set(tile(1, 0))
        c.get(2, 0, 0) // touch (0,0) → now (1,0) is LRU
        c.set(tile(2, 0)) // evicts (1,0)
        expect(c.has(2, 0, 0)).toBe(true)
        expect(c.has(2, 1, 0)).toBe(false)
        expect(c.has(2, 2, 0)).toBe(true)
        expect(c.size).toBe(2)
    })

    it('markInflight dedups in-flight and cached cells', () => {
        const c = new TileCache(10)
        expect(c.markInflight(2, 5, 5)).toBe(true)
        expect(c.markInflight(2, 5, 5)).toBe(false) // already in flight
        c.set(tile(5, 5))
        expect(c.markInflight(2, 5, 5)).toBe(false) // now cached
    })
})
