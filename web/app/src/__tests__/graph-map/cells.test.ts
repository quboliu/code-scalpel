import { describe, it, expect } from 'vitest'
import {
    visibleCells, prefetchRing, batchCells, serializeCells, cellKey,
} from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/cells'
import type { GridParams, WorldBounds } from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/types'

const grid: GridParams = { originX: 0, originY: 0, cellSize: 10, cols: 10, rows: 10 }

describe('cells', () => {
    it('cellKey is lod/x/y', () => {
        expect(cellKey(2, 3, 4)).toBe('2/3/4')
    })

    it('visibleCells covers the viewport box and clamps to grid', () => {
        const view: WorldBounds = { minX: 5, minY: 5, maxX: 25, maxY: 15 }
        const cells = visibleCells(view, grid)
        // x: floor(5/10)=0..floor(25/10)=2 ; y: 0..1 → 3x2=6 cells
        expect(cells).toHaveLength(6)
        expect(cells).toContainEqual({ x: 0, y: 0 })
        expect(cells).toContainEqual({ x: 2, y: 1 })
    })

    it('visibleCells clamps negative / overflow to grid bounds', () => {
        const view: WorldBounds = { minX: -50, minY: -50, maxX: 1000, maxY: 1000 }
        const cells = visibleCells(view, grid)
        expect(cells).toHaveLength(100) // whole 10x10 grid
    })

    it('prefetchRing expands one ring when stationary', () => {
        const vis = [{ x: 5, y: 5 }]
        const ring = prefetchRing(vis, grid, { x: 0, y: 0 })
        // 3x3 minus the center = 8
        expect(ring).toHaveLength(8)
        expect(ring).not.toContainEqual({ x: 5, y: 5 })
    })

    it('prefetchRing leads in the velocity direction', () => {
        const vis = [{ x: 5, y: 5 }]
        const ring = prefetchRing(vis, grid, { x: 1, y: 0 })
        // includes the lead column at x=7
        expect(ring.some((c) => c.x === 7)).toBe(true)
    })

    it('batchCells caps at maxPerBatch', () => {
        const cells = Array.from({ length: 600 }, (_, i) => ({ x: i, y: 0 }))
        const batches = batchCells(cells, 256)
        expect(batches).toHaveLength(3)
        expect(batches[0]).toHaveLength(256)
        expect(batches[2]).toHaveLength(88)
    })

    it('serializeCells matches cx_cy CSV contract', () => {
        expect(serializeCells([{ x: 0, y: 0 }, { x: 3, y: 4 }])).toBe('0_0,3_4')
    })
})
