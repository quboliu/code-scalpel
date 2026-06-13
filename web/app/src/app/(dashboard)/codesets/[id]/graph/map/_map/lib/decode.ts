// proto → typed array 解码（设计 D2/D6 + 修订 R2）。
// 选型：protobufjs static-module（pbjs -t static-module）生成 src/lib/map/proto/tile.js。
// 理由：① 无运行时 .proto 反射解析，构建期静态生成，体积小、tree-shakeable；
//       ② 经久验证的 wire 解码，列式 repeated double/int32 解出后一次性转 Float64Array/Int32Array
//          灌 deck.gl，渲染层零再分配。
//
// R2 起解出一等化「建筑蓝图」要素（CardColumns/EdgeColumns/ContainerColumns + LabelSet.kind）
// 成 typed array，供 R3 渲染。低清层额外适配出 layers.ts 兼容视图（communityX.../trunks），
// 本切片不改 layers.ts。

import { codescalpel } from '@/lib/map/proto/tile.js'
import type {
    MapManifest, GridParams, WorldBounds, LodThresholds, AggEdge,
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

// edgeWidth：聚合流量 → 线宽（对数压缩，避免超大边碾压视觉）。与后端 roadEdgeWidth 同式，
// 供低清层干道（layers.ts 兼容字段）保持 R1 等价粗细；R3 可改用 weight 自行映射。
function edgeWidth(weight: number): number {
    return weight <= 1 ? 1 : 1 + Math.log1p(weight)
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

// splitEdges 把 EdgeColumns 列式拆成逐边 AggEdge（offset 切折线段 + zip 标量列）。
// 用于低清层社区间边（边数有界）；z2 区内边走 aggregate.ts 的列式聚合，不在此拆。
function splitEdges(ec: EdgeColumns): AggEdge[] {
    const out: AggEdge[] = []
    const off = ec.offset
    for (let i = 0; i + 1 < off.length; i++) {
        const start = off[i] * 2
        const end = off[i + 1] * 2
        if (end <= start || end > ec.points.length) continue
        const weight = ec.weight[i] ?? 0
        const a = ec.communityA[i] ?? ''
        const b = ec.communityB[i] ?? ''
        out.push({
            id: a && b ? `${a}|${b}` : `${ec.sourceId[i] ?? ''}|${ec.targetId[i] ?? ''}`,
            points: ec.points.slice(start, end),
            width: edgeWidth(weight),
            dominantClass: ec.semanticClass[i] ?? '',
            semanticClass: ec.semanticClass[i] ?? '',
            totalFlow: weight,
            weight,
            cornerRadius: ec.cornerRadius[i] ?? 0,
            crossCommunity: ec.crossCommunity[i] ?? true,
            communityA: a,
            communityB: b,
            sourceId: ec.sourceId[i] ?? '',
            targetId: ec.targetId[i] ?? '',
            sourcePort: [ec.sourcePortX[i] ?? 0, ec.sourcePortY[i] ?? 0],
            targetPort: [ec.targetPortX[i] ?? 0, ec.targetPortY[i] ?? 0],
            arrow: ec.arrow[i] ?? 0,
        })
    }
    return out
}

function toLowClarity(l: any): LowClarityLayer | null {
    if (!l) return null
    const containers = toContainers(l.containers)
    const edgeColumns = toEdges(l.edges)
    return {
        containers,
        edgeColumns,
        // layers.ts 兼容别名（零拷贝引用 containers.* + 拆 edges 成 trunks）。
        communityId: containers.id,
        communityX: containers.x,
        communityY: containers.y,
        communityW: containers.w,
        communityH: containers.h,
        communityNodeCount: containers.nodeCount,
        trunks: splitEdges(edgeColumns),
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
