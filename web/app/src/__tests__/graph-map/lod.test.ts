import { describe, it, expect } from 'vitest'
import {
    LOD_Z1, LOD_Z2, pickLod, blockScreenPx, worldToScreenScale, estimateFileWorldWidth,
} from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/lod'
import type { MapManifest, LodThresholds } from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/types'

const TH: LodThresholds = { z1MaxPx: 8, z2MinPx: 8, z2MaxPx: 40 }

describe('lod policy', () => {
    it('scale = 2^zoom', () => {
        expect(worldToScreenScale(0)).toBe(1)
        expect(worldToScreenScale(3)).toBe(8)
        expect(blockScreenPx(2, 2)).toBe(8) // 2 * 2^2
    })

    it('upward transition needs +15% over z2_min (hysteresis)', () => {
        // 在 z1，必须超过 8*1.15=9.2 才升档。
        expect(pickLod(LOD_Z1, 9.0, TH)).toBe(LOD_Z1)
        expect(pickLod(LOD_Z1, 9.3, TH)).toBe(LOD_Z2)
    })

    it('downward transition needs -15% below z2_min (hysteresis)', () => {
        // 在 z2，必须低于 8*0.85=6.8 才降档。
        expect(pickLod(LOD_Z2, 7.0, TH)).toBe(LOD_Z2)
        expect(pickLod(LOD_Z2, 6.5, TH)).toBe(LOD_Z1)
    })

    it('stays put inside the hysteresis band (no flicker)', () => {
        // 6.8..9.2 之间，停在当前档不抖。
        expect(pickLod(LOD_Z1, 8, TH)).toBe(LOD_Z1)
        expect(pickLod(LOD_Z2, 8, TH)).toBe(LOD_Z2)
    })

    it('estimateFileWorldWidth ~ sqrt(area/files)', () => {
        const m = {
            bounds: { minX: 0, minY: 0, maxX: 100, maxY: 100 },
            fileCount: 100,
        } as MapManifest
        expect(estimateFileWorldWidth(m)).toBeCloseTo(10, 6) // sqrt(10000/100)=10
    })

    it('estimateFileWorldWidth guards zero files / zero area', () => {
        const m = { bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 }, fileCount: 0 } as MapManifest
        expect(estimateFileWorldWidth(m)).toBeGreaterThan(0)
    })
})
