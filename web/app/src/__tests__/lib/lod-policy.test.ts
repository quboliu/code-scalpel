import { describe, it, expect } from 'vitest'
import {
    lodLevelForZoom, zoomForLodLevel, cullToViewport, LOD_ZOOM_THRESHOLDS,
} from '@/app/(dashboard)/codesets/[id]/graph/_legacy/lib/lodPolicy'
import type { KGNode } from '@/app/(dashboard)/codesets/[id]/graph/_legacy/lib/types'

describe('lodLevelForZoom', () => {
    it('maps very small zoom to city', () => {
        expect(lodLevelForZoom(0.1)).toBe('city')
        expect(lodLevelForZoom(LOD_ZOOM_THRESHOLDS.cityMax - 0.01)).toBe('city')
    })
    it('maps mid zoom to district', () => {
        expect(lodLevelForZoom(LOD_ZOOM_THRESHOLDS.cityMax)).toBe('district')
        expect(lodLevelForZoom(0.8)).toBe('district')
    })
    it('maps large zoom to building', () => {
        expect(lodLevelForZoom(LOD_ZOOM_THRESHOLDS.districtMax)).toBe('building')
        expect(lodLevelForZoom(3)).toBe('building')
    })
})

describe('zoomForLodLevel', () => {
    it('round-trips: zoomForLodLevel result maps back to same level', () => {
        for (const level of ['city', 'district', 'building'] as const) {
            expect(lodLevelForZoom(zoomForLodLevel(level))).toBe(level)
        }
    })
})

describe('cullToViewport', () => {
    const node = (id: string, type: string): KGNode => ({
        id, type, label: id, displayLabel: id, package: 'p',
    })
    const nodes: KGNode[] = [
        node('pkg1', 'Package'),
        node('file1', 'File'),
        node('fn1', 'Function'),
        node('fn2', 'Function'),
    ]
    const nodeWorld = new Map([
        ['pkg1', { x: 10, y: 10 }],
        ['file1', { x: 20, y: 20 }],
        ['fn1', { x: 30, y: 30 }],
        ['fn2', { x: 9999, y: 9999 }], // far outside viewport
    ])

    it('city LOD only keeps Package-type nodes', () => {
        const r = cullToViewport({
            allNodes: nodes, nodeWorld,
            viewport: { x: 0, y: 0, w: 100, h: 100 },
            lod: 'city',
        })
        expect(r.visibleIds.has('pkg1')).toBe(true)
        expect(r.visibleIds.has('file1')).toBe(false)
        expect(r.visibleIds.has('fn1')).toBe(false)
    })

    it('building LOD keeps functions that are inside viewport', () => {
        const r = cullToViewport({
            allNodes: nodes, nodeWorld,
            viewport: { x: 0, y: 0, w: 100, h: 100 },
            lod: 'building',
        })
        expect(r.visibleIds.has('fn1')).toBe(true)
        expect(r.visibleIds.has('fn2')).toBe(false) // culled — outside viewport
    })

    it('culls nodes outside the viewport rect', () => {
        const r = cullToViewport({
            allNodes: nodes, nodeWorld,
            viewport: { x: 5000, y: 5000, w: 100, h: 100 },
            lod: 'building',
        })
        expect(r.visibleIds.size).toBe(0)
    })

    it('truncates to maxNodes keeping closest to viewport center', () => {
        const many: KGNode[] = []
        const mw = new Map<string, { x: number; y: number }>()
        for (let i = 0; i < 50; i++) {
            many.push(node(`n${i}`, 'Function'))
            mw.set(`n${i}`, { x: i, y: 0 })
        }
        const r = cullToViewport({
            allNodes: many, nodeWorld: mw,
            viewport: { x: 0, y: -10, w: 100, h: 20 },
            lod: 'building',
            maxNodes: 10,
        })
        expect(r.truncated).toBe(true)
        expect(r.visibleIds.size).toBe(10)
        // closest to center (x≈50) should be retained over x=0
        expect(r.visibleIds.has('n49')).toBe(true)
        expect(r.visibleIds.has('n0')).toBe(false)
    })
})
