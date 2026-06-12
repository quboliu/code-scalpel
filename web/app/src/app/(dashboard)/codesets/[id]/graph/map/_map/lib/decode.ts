// proto → typed array 解码（设计 D2/D6）。
// 选型：protobufjs static-module（pbjs -t static-module）生成 src/lib/map/proto/tile.js。
// 理由：① 无运行时 .proto 反射解析，构建期静态生成，体积小、tree-shakeable；
//       ② 经久验证的 wire 解码，列式 repeated double/int32 解出后一次性转 Float64Array/Int32Array
//          灌 deck.gl，渲染层零再分配（@bufbuild/protobuf 同样可行，但 static-module 与本仓
//          既有「protoc 无 buf」管线哲学一致，且 d.ts 一并产出）。

import { codescalpel } from '@/lib/map/proto/tile.js'
import type {
    MapManifest, GridParams, WorldBounds, LodThresholds, TrunkLine,
    LowClarityLayer, CellIndex, LabelSet, NodeColumns, RoadColumns,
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

function toTrunk(t: any): TrunkLine {
    return {
        id: t?.id ?? '',
        points: f64(t?.points),
        width: t?.width ?? 1,
        dominantClass: t?.dominantClass ?? '',
        totalFlow: t?.totalFlow ?? 0,
        cornerRadius: t?.cornerRadius ?? 0,
        communityA: t?.communityA ?? '',
        communityB: t?.communityB ?? '',
    }
}

function toLowClarity(l: any): LowClarityLayer | null {
    if (!l) return null
    return {
        communityId: strs(l.communityId),
        communityX: f64(l.communityX),
        communityY: f64(l.communityY),
        communityW: f64(l.communityW),
        communityH: f64(l.communityH),
        communityNodeCount: i32(l.communityNodeCount),
        trunks: (l.trunks ?? []).map(toTrunk),
    }
}

function toLabels(l: any): LabelSet {
    return {
        x: f64(l?.x),
        y: f64(l?.y),
        text: strs(l?.text),
        importance: i32(l?.importance),
        minLod: i32(l?.minLod),
    }
}

function toNodes(n: any): NodeColumns {
    return {
        id: strs(n?.id),
        x: f64(n?.x),
        y: f64(n?.y),
        w: f64(n?.w),
        h: f64(n?.h),
        areaTier: i32(n?.areaTier),
        communityId: strs(n?.communityId),
        level: i32(n?.level),
        symbolCount: i32(n?.symbolCount),
    }
}

function toRoads(r: any): RoadColumns {
    return {
        points: f64(r?.points),
        offset: i32(r?.offset),
        width: f64(r?.width),
        roadType: i32(r?.roadType),
        cornerTier: i32(r?.cornerTier),
        semanticClass: strs(r?.semanticClass),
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
        nodes: toNodes(t.nodes),
        roads: toRoads(t.roads),
        labels: toLabels(t.labels),
    }))
    return {
        projectId: b.projectId ?? '',
        layoutVersion: b.layoutVersion ?? '',
        tiles,
    }
}
