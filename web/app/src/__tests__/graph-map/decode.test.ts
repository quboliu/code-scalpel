import { describe, it, expect } from 'vitest'
import { codescalpel } from '@/lib/map/proto/tile.js'
import {
    decodeManifest, decodeTileBatch,
} from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/decode'
import {
    aggregateCards, aggregateEdges, edgesFromColumns, aggregateEdgeLabels,
} from '@/app/(dashboard)/codesets/[id]/graph/map/_map/lib/aggregate'

const mapv1 = codescalpel.map.v1

describe('proto decode → typed arrays（R3 一等化蓝图要素）', () => {
    it('roundtrips manifest：容器 tab + 社区间干道（端口/箭头/语义类）一等列式', () => {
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

        // 一等化容器视图（R3：圆角块底 + tab）。
        expect(m.lowClarity?.containers.label).toEqual(['core', 'util'])
        expect(m.lowClarity?.containers.fileCount).toBeInstanceOf(Int32Array)
        expect(Array.from(m.lowClarity!.containers.fileCount)).toEqual([2, 1])
        expect(Array.from(m.lowClarity!.containers.x)).toEqual([0, 50])

        // 一等化社区间干道列式（R3 直接消费，无兼容别名）。
        expect(m.lowClarity?.edgeColumns.arrow).toBeInstanceOf(Int32Array)
        const trunk = edgesFromColumns(m.lowClarity!.edgeColumns)
        expect(trunk.n).toBe(1)
        expect(trunk.semanticClass).toEqual(['call'])
        expect(trunk.cross).toEqual([true])
        expect(Array.from(trunk.paths[0])).toEqual([0, 0, 50, 50]) // 2 点直线，无圆角
        expect(trunk.arrowN).toBe(1)
        expect(Array.from(trunk.arrowDir)).toEqual([1])
        expect(Array.from(trunk.arrowX)).toEqual([50])

        expect(m.communityLabels?.text).toEqual(['core'])
        expect(Array.from(m.communityLabels!.kind)).toEqual([0])
    })

    it('roundtrips tile batch：卡片标题/副标题/角标 + 区内边（圆角折线/箭头/语义类）+ 边文案', () => {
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
                labels: { x: [4], y: [4], text: ['calls'], importance: [2], minLod: [2], kind: [2] },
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

        // 卡片聚合（R3 渲染输入）：白卡圆角多边形 + 标题/副标题/角标。
        const cards = aggregateCards(b.tiles)
        expect(cards.n).toBe(2)
        expect(cards.id).toEqual(['f0', 'f1'])
        expect(cards.title).toEqual(['f0.go', 'f1.go'])
        expect(cards.subtitle).toEqual(['pkg/a', 'pkg/a'])
        expect(cards.badge).toEqual(['3', '4']) // symbolCount 文本
        expect(cards.fillPoly).toHaveLength(2)
        expect(cards.fillPoly[0]).toBeInstanceOf(Float64Array)
        expect(cards.shadowPoly).toHaveLength(2)

        // 边聚合（R3 渲染输入）：圆角折线 + 箭头子集。
        const edges = aggregateEdges(b.tiles)
        expect(edges.n).toBe(2)
        expect(edges.semanticClass).toEqual(['call', 'type'])
        expect(edges.cross).toEqual([false, false])
        expect(edges.paths).toHaveLength(2)
        expect(Array.from(edges.paths[0])).toEqual([0, 0, 5, 0]) // 2 点直线
        expect(edges.arrowN).toBe(2)
        expect(Array.from(edges.arrowDir)).toEqual([1, 3])
        expect(Array.from(edges.arrowX)).toEqual([5, 5])
        expect(Array.from(edges.arrowY)).toEqual([0, 5])

        // 边文案（kind=2，minLod 过滤）。
        const labels = aggregateEdgeLabels(b.tiles, 2)
        expect(labels.text).toEqual(['calls'])
        expect(aggregateEdgeLabels(b.tiles, 1).text).toEqual([]) // min_lod 2 在 lod 1 过滤掉
    })
})
