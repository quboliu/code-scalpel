import { describe, it, expect } from 'vitest'
import { codescalpel } from '@/lib/map/proto/tile.js'
import {
    decodeManifest, decodeTileBatch,
} from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/decode'
import {
    aggregateFileBlocks, aggregateRoads, aggregateLabels,
} from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/aggregate'

const mapv1 = codescalpel.map.v1

describe('proto decode → typed arrays (R2 一等化蓝图要素)', () => {
    it('roundtrips manifest: 容器 tab + 社区间边（端口/箭头/语义类）+ layers.ts 兼容别名', () => {
        const bytes = mapv1.MapManifest.encode({
            projectId: 'p1',
            layoutVersion: 'v7',
            bounds: { minX: 0, minY: 0, maxX: 100, maxY: 80 },
            thresholds: { z1MaxPx: 8, z2MinPx: 8, z2MaxPx: 40 },
            lods: [0, 1, 2],
            grids: { 2: { originX: 0, originY: 0, cellSize: 50, cols: 2, rows: 2 } },
            cellIndex: [{ lod: 2, cellX: [0, 1], cellY: [0, 0] }],
            lowClarity: {
                containers: {
                    id: ['c0', 'c1'], x: [0, 50], y: [0, 0], w: [40, 40], h: [40, 40],
                    level: [0, 0], label: ['core', 'util'], nodeCount: [3, 5], fileCount: [2, 1],
                },
                edges: {
                    points: [0, 0, 50, 50], offset: [0, 2],
                    sourcePortX: [0], sourcePortY: [0], targetPortX: [50], targetPortY: [50],
                    arrow: [1], semanticClass: ['call'], weight: [9], cornerRadius: [12],
                    crossCommunity: [true], communityA: ['c0'], communityB: ['c1'],
                    sourceId: ['c0'], targetId: ['c1'],
                },
            },
            communityLabels: { x: [10], y: [10], text: ['core'], importance: [3], minLod: [0], kind: [0] },
            nodeCount: 8, fileCount: 4, communityCount: 2,
        }).finish()

        const m = decodeManifest(bytes)
        expect(m.projectId).toBe('p1')
        expect(m.lods).toEqual([0, 1, 2])
        expect(m.grids.get(2)?.cellSize).toBe(50)

        // 一等化容器视图（R3）。
        expect(m.lowClarity?.containers.label).toEqual(['core', 'util'])
        expect(m.lowClarity?.containers.fileCount).toBeInstanceOf(Int32Array)
        expect(Array.from(m.lowClarity!.containers.fileCount)).toEqual([2, 1])
        expect(Array.from(m.lowClarity!.containers.level)).toEqual([0, 0])

        // layers.ts 兼容别名（= containers.* 零拷贝引用）。
        expect(m.lowClarity?.communityX).toBeInstanceOf(Float64Array)
        expect(Array.from(m.lowClarity!.communityX)).toEqual([0, 50])
        expect(m.lowClarity?.communityX).toBe(m.lowClarity?.containers.x)

        // 社区间边拆成 trunks：points 扁平 + R3 端口/箭头/语义类齐备。
        const tk = m.lowClarity!.trunks[0]
        expect(tk.points).toBeInstanceOf(Float64Array)
        expect(Array.from(tk.points)).toEqual([0, 0, 50, 50])
        expect(tk.arrow).toBe(1)
        expect(tk.semanticClass).toBe('call')
        expect(tk.communityA).toBe('c0')
        expect(tk.targetPort).toEqual([50, 50])
        // 一等化列式视图同在（R3 可改用）。
        expect(m.lowClarity?.edgeColumns.arrow).toBeInstanceOf(Int32Array)

        expect(m.communityLabels?.text).toEqual(['core'])
        expect(Array.from(m.communityLabels!.kind)).toEqual([0])
    })

    it('roundtrips tile batch: 卡片标题/副标题 + 边路由（端口/箭头/语义类）+ aggregate 形状不变', () => {
        const bytes = mapv1.MapTileBatch.encode({
            projectId: 'p1', layoutVersion: 'v7',
            tiles: [{
                lod: 2, cellX: 0, cellY: 0,
                cards: {
                    id: ['f0', 'f1'], x: [0, 10], y: [0, 0], w: [8, 6], h: [8, 6],
                    title: ['f0.go', 'f1.go'], subtitle: ['pkg/a', 'pkg/a'],
                    communityId: ['c0', 'c0'], level: [2, 2], symbolCount: [3, 4], areaTier: [1, 2],
                },
                edges: {
                    points: [0, 0, 5, 0, 5, 5], offset: [0, 2, 3],
                    sourcePortX: [0, 5], sourcePortY: [0, 0], targetPortX: [5, 5], targetPortY: [0, 5],
                    arrow: [1, 3], semanticClass: ['call', 'type'], weight: [2, 5], cornerRadius: [12, 12],
                    crossCommunity: [false, false], communityA: ['', ''], communityB: ['', ''],
                    sourceId: ['f0', 'f1'], targetId: ['f1', 'f0'],
                },
                labels: { x: [4], y: [4], text: ['f0'], importance: [2], minLod: [2], kind: [1] },
            }],
        }).finish()

        const b = decodeTileBatch(bytes)
        expect(b.tiles).toHaveLength(1)

        // 卡片一等字段（R3）。
        expect(b.tiles[0].cards.x).toBeInstanceOf(Float64Array)
        expect(b.tiles[0].cards.title).toEqual(['f0.go', 'f1.go'])
        expect(b.tiles[0].cards.subtitle).toEqual(['pkg/a', 'pkg/a'])

        // 边一等字段（R3）。
        expect(b.tiles[0].edges.arrow).toBeInstanceOf(Int32Array)
        expect(Array.from(b.tiles[0].edges.arrow)).toEqual([1, 3])
        expect(b.tiles[0].edges.semanticClass).toEqual(['call', 'type'])
        expect(b.tiles[0].edges.sourceId).toEqual(['f0', 'f1'])

        // aggregate 产物形状不变（layers.ts 零改动）。
        const blocks = aggregateFileBlocks(b.tiles)
        expect(blocks.n).toBe(2)
        expect(Array.from(blocks.w)).toEqual([8, 6])
        expect(blocks.id).toEqual(['f0', 'f1'])

        const roads = aggregateRoads(b.tiles)
        // offset [0,2,3] → 2 paths: points[0..4)=2pts, points[4..6)=1pt
        expect(roads.paths).toHaveLength(2)
        expect(Array.from(roads.paths[0])).toEqual([0, 0, 5, 0])
        expect(roads.roadType).toEqual([0, 0]) // R2：区内边均为街道
        expect(roads.width).toHaveLength(2)

        const labels = aggregateLabels(b.tiles, 2)
        expect(labels.text).toEqual(['f0'])
        expect(aggregateLabels(b.tiles, 1).text).toEqual([]) // min_lod 2 在 lod 1 过滤掉
    })
})
