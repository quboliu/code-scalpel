import { describe, it, expect } from 'vitest'
import { codescalpel } from '@/lib/map/proto/tile.js'
import {
    decodeManifest, decodeTileBatch,
} from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/decode'
import {
    aggregateFileBlocks, aggregateRoads, aggregateLabels,
} from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/aggregate'

const mapv1 = codescalpel.map.v1

describe('proto decode → typed arrays', () => {
    it('roundtrips manifest into Float64Array / Map grids', () => {
        const bytes = mapv1.MapManifest.encode({
            projectId: 'p1',
            layoutVersion: 'v7',
            bounds: { minX: 0, minY: 0, maxX: 100, maxY: 80 },
            thresholds: { z1MaxPx: 8, z2MinPx: 8, z2MaxPx: 40 },
            lods: [0, 1, 2],
            grids: { 2: { originX: 0, originY: 0, cellSize: 50, cols: 2, rows: 2 } },
            cellIndex: [{ lod: 2, cellX: [0, 1], cellY: [0, 0] }],
            lowClarity: {
                communityId: ['c0', 'c1'],
                communityX: [0, 50], communityY: [0, 0], communityW: [40, 40], communityH: [40, 40],
                communityNodeCount: [3, 5],
                trunks: [{ id: 't0', points: [0, 0, 50, 50], width: 4, dominantClass: 'call', totalFlow: 9, communityA: 'c0', communityB: 'c1' }],
            },
            communityLabels: { x: [10], y: [10], text: ['core'], importance: [3], minLod: [0] },
            nodeCount: 8, fileCount: 4, communityCount: 2,
        }).finish()

        const m = decodeManifest(bytes)
        expect(m.projectId).toBe('p1')
        expect(m.layoutVersion).toBe('v7')
        expect(m.lods).toEqual([0, 1, 2])
        expect(m.grids.get(2)?.cellSize).toBe(50)
        expect(m.lowClarity?.communityX).toBeInstanceOf(Float64Array)
        expect(Array.from(m.lowClarity!.communityX)).toEqual([0, 50])
        expect(m.lowClarity?.trunks[0].points).toBeInstanceOf(Float64Array)
        expect(m.cellIndex[0].cellX).toBeInstanceOf(Int32Array)
        expect(m.communityLabels?.text).toEqual(['core'])
    })

    it('roundtrips tile batch and aggregates file blocks / roads / labels', () => {
        const bytes = mapv1.MapTileBatch.encode({
            projectId: 'p1', layoutVersion: 'v7',
            tiles: [{
                lod: 2, cellX: 0, cellY: 0,
                nodes: {
                    id: ['f0', 'f1'], x: [0, 10], y: [0, 0], w: [8, 6], h: [8, 6],
                    areaTier: [1, 2], communityId: ['c0', 'c0'],
                    level: [2, 2], symbolCount: [3, 4], // 2 = File
                },
                roads: {
                    points: [0, 0, 5, 0, 5, 5], offset: [0, 2, 3],
                    width: [1, 2], roadType: [0, 1], cornerTier: [0, 0], semanticClass: ['call', 'import'],
                },
                labels: { x: [4], y: [4], text: ['f0'], importance: [2], minLod: [2] },
            }],
        }).finish()

        const b = decodeTileBatch(bytes)
        expect(b.tiles).toHaveLength(1)
        expect(b.tiles[0].nodes.x).toBeInstanceOf(Float64Array)

        const blocks = aggregateFileBlocks(b.tiles)
        expect(blocks.n).toBe(2)
        expect(Array.from(blocks.w)).toEqual([8, 6])
        expect(blocks.id).toEqual(['f0', 'f1'])

        const roads = aggregateRoads(b.tiles)
        // offset [0,2,3] → 2 paths: points[0..4)=2pts, points[4..6)=1pt
        expect(roads.paths).toHaveLength(2)
        expect(Array.from(roads.paths[0])).toEqual([0, 0, 5, 0])
        expect(roads.roadType).toEqual([0, 1])

        const labels = aggregateLabels(b.tiles, 2)
        expect(labels.text).toEqual(['f0'])
        // min_lod 2 filtered out at lod 1
        expect(aggregateLabels(b.tiles, 1).text).toEqual([])
    })
})
