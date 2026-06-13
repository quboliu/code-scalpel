// proto → typed array 解码（设计 D2/D6 + 修订 R2）。
// 选型：protobufjs static-module（pbjs -t static-module）生成 src/lib/map/proto/tile.js。
// 理由：① 无运行时 .proto 反射解析，构建期静态生成，体积小、tree-shakeable；
//       ② 经久验证的 wire 解码，列式 repeated double/int32 解出后一次性转 Float64Array/Int32Array
//          灌 deck.gl，渲染层零再分配。
//
// 解出一等化「建筑蓝图」要素（CardColumns/EdgeColumns/ContainerColumns + LabelSet.kind）
// 成 typed array，供 aggregate.ts / layers.ts 渲染（R3 直接消费一等列式，无兼容视图）。

import { codescalpel } from '@/lib/map/proto/tile.js'
import type {
    MapManifest, GridParams, WorldBounds, LodThresholds,
    LowClarityLayer, CellIndex, LabelSet, CardColumns, EdgeColumns, ContainerColumns,
    DecodedTile, TileBatch,
} from './types'

const mapv1 = codescalpel.map.v1

function f64(a: number[] | undefined | null): Float64Array {
    return a && a.length ? Float64Array.from(a) : new Float64Array(0)
}
function i32(a: number[] | undefined | null): Int32Array {
    return a && a.length ? Int32Array.from(a) : new Int32Array(0)
}
function strs(a: string[] | undefined | null): string[] {
    return a ?? []
}
function bools(a: boolean[] | undefined | null): boolean[] {
    return a ?? []
}

function toGrid(g: any): GridParams {
    return {
        originX: g?.originX ?? 0,
        originY: g?.originY ?? 0,
        cellSize: g?.cellSize ?? 1,
        cols: g?.cols ?? 0,
        rows: g?.rows ?? 0,
    }
}

function toBounds(b: any): WorldBounds {
    return {
        minX: b?.minX ?? 0,
        minY: b?.minY ?? 0,
        maxX: b?.maxX ?? 0,
        maxY: b?.maxY ?? 0,
    }
}

function toThresholds(t: any): LodThresholds {
    return {
        z1MaxPx: t?.z1MaxPx ?? 8,
        z2MinPx: t?.z2MinPx ?? 8,
        z2MaxPx: t?.z2MaxPx ?? 40,
    }
}

function toEdges(e: any): EdgeColumns {
    return {
        points: f64(e?.points),
        offset: i32(e?.offset),
        sourcePortX: f64(e?.sourcePortX),
        sourcePortY: f64(e?.sourcePortY),
        targetPortX: f64(e?.targetPortX),
        targetPortY: f64(e?.targetPortY),
        arrow: i32(e?.arrow),
        semanticClass: strs(e?.semanticClass),
        weight: i32(e?.weight),
        cornerRadius: f64(e?.cornerRadius),
        crossCommunity: bools(e?.crossCommunity),
        communityA: strs(e?.communityA),
        communityB: strs(e?.communityB),
        sourceId: strs(e?.sourceId),
        targetId: strs(e?.targetId),
    }
}

function toCards(c: any): CardColumns {
    return {
        id: strs(c?.id),
        x: f64(c?.x),
        y: f64(c?.y),
        w: f64(c?.w),
        h: f64(c?.h),
        title: strs(c?.title),
        subtitle: strs(c?.subtitle),
        communityId: strs(c?.communityId),
        level: i32(c?.level),
        symbolCount: i32(c?.symbolCount),
        areaTier: i32(c?.areaTier),
    }
}

function toContainers(c: any): ContainerColumns {
    return {
        id: strs(c?.id),
        x: f64(c?.x),
        y: f64(c?.y),
        w: f64(c?.w),
        h: f64(c?.h),
        level: i32(c?.level),
        label: strs(c?.label),
        nodeCount: i32(c?.nodeCount),
        fileCount: i32(c?.fileCount),
    }
}

function toLowClarity(l: any): LowClarityLayer | null {
    if (!l) return null
    return {
        containers: toContainers(l.containers),
        edgeColumns: toEdges(l.edges),
    }
}

function toLabels(l: any): LabelSet {
    return {
        x: f64(l?.x),
        y: f64(l?.y),
        text: strs(l?.text),
        importance: i32(l?.importance),
        minLod: i32(l?.minLod),
        kind: i32(l?.kind),
    }
}

export function decodeManifest(bytes: Uint8Array): MapManifest {
    const m: any = mapv1.MapManifest.decode(bytes)
    const grids = new Map<number, GridParams>()
    const rawGrids = m.grids ?? {}
    for (const k of Object.keys(rawGrids)) {
        grids.set(Number(k), toGrid(rawGrids[k]))
    }
    const cellIndex: CellIndex[] = (m.cellIndex ?? []).map((c: any) => ({
        lod: c.lod ?? 0,
        cellX: i32(c.cellX),
        cellY: i32(c.cellY),
    }))
    return {
        projectId: m.projectId ?? '',
        layoutVersion: m.layoutVersion ?? '',
        bounds: toBounds(m.bounds),
        thresholds: toThresholds(m.thresholds),
        lods: (m.lods ?? []).slice(),
        grids,
        cellIndex,
        lowClarity: toLowClarity(m.lowClarity),
        communityLabels: m.communityLabels ? toLabels(m.communityLabels) : null,
        nodeCount: m.nodeCount ?? 0,
        fileCount: m.fileCount ?? 0,
        communityCount: m.communityCount ?? 0,
    }
}

export function decodeTileBatch(bytes: Uint8Array): TileBatch {
    const b: any = mapv1.MapTileBatch.decode(bytes)
    const tiles: DecodedTile[] = (b.tiles ?? []).map((t: any) => ({
        lod: t.lod ?? 0,
        cellX: t.cellX ?? 0,
        cellY: t.cellY ?? 0,
        cards: toCards(t.cards),
        edges: toEdges(t.edges),
        labels: toLabels(t.labels),
    }))
    return {
        projectId: b.projectId ?? '',
        layoutVersion: b.layoutVersion ?? '',
        tiles,
    }
}
