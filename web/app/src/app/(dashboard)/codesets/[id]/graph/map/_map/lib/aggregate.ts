// 把多张可见瓦片合并成渲染用的连续数组（纯函数，便于单测）。
// 在 useMemo 内按瓦片集版本 + lod 调一次，结果喂 deck.gl 层；非每帧调用。
//
// R2：瓦片改为一等化 cards（文件卡片）+ edges（ELK 正交边路由列式）。本模块保持对外
// 产物（FileBlockSet/RoadSet/LabelSetAgg）形状不变，layers.ts 渲染零改动；R3 渲染升级时
// 再消费 cards.title/subtitle 与 edges 的端口/箭头/语义类等一等字段。

import type { DecodedTile } from './types'
import { LEVEL_FILE } from './types'

// edgeWidth：聚合流量 → 线宽（与后端 roadEdgeWidth / decode.ts 同式），保持 z2 街道粗细等价。
function edgeWidth(weight: number): number {
    return weight <= 1 ? 1 : 1 + Math.log1p(weight)
}

export interface FileBlockSet {
    n: number
    x: Float64Array
    y: Float64Array
    w: Float64Array
    h: Float64Array
    id: string[]
    communityId: string[]
    symbolCount: Int32Array
}

export interface RoadSet {
    paths: Float64Array[] // 每条路 [x0,y0,x1,y1,...]
    width: number[]
    roadType: number[]
}

export interface LabelSetAgg {
    x: number[]
    y: number[]
    text: string[]
}

// 合并文件街区（level==File）。LOD2 瓦片 cards 即文件卡片。
export function aggregateFileBlocks(tiles: DecodedTile[]): FileBlockSet {
    let total = 0
    for (const t of tiles) {
        const lv = t.cards.level
        for (let i = 0; i < t.cards.id.length; i++) {
            if (lv[i] === LEVEL_FILE) total++
        }
    }
    const x = new Float64Array(total)
    const y = new Float64Array(total)
    const w = new Float64Array(total)
    const h = new Float64Array(total)
    const symbolCount = new Int32Array(total)
    const id: string[] = new Array(total)
    const communityId: string[] = new Array(total)
    let k = 0
    for (const t of tiles) {
        const c = t.cards
        for (let i = 0; i < c.id.length; i++) {
            if (c.level[i] !== LEVEL_FILE) continue
            x[k] = c.x[i]
            y[k] = c.y[i]
            w[k] = c.w[i]
            h[k] = c.h[i]
            symbolCount[k] = c.symbolCount[i] ?? 0
            id[k] = c.id[i]
            communityId[k] = c.communityId[i] ?? ''
            k++
        }
    }
    return { n: total, x, y, w, h, id, communityId, symbolCount }
}

// 拆解瓦片边列式（offset 切段）为逐条 path。R2：区内边均为街道（roadType=0），线宽由
// weight 派生（保持 R1 街道粗细等价）。R3 渲染升级时改用 edges 的端口/箭头/语义类一等字段。
export function aggregateRoads(tiles: DecodedTile[]): RoadSet {
    const paths: Float64Array[] = []
    const width: number[] = []
    const roadType: number[] = []
    for (const t of tiles) {
        const e = t.edges
        const off = e.offset
        for (let i = 0; i + 1 < off.length; i++) {
            const start = off[i] * 2
            const end = off[i + 1] * 2
            if (end <= start || end > e.points.length) continue
            paths.push(e.points.slice(start, end))
            width.push(edgeWidth(e.weight[i] ?? 0))
            roadType.push(0)
        }
    }
    return { paths, width, roadType }
}

// 收集当前档可见标签（minLod ≤ lod）。
export function aggregateLabels(tiles: DecodedTile[], lod: number): LabelSetAgg {
    const x: number[] = []
    const y: number[] = []
    const text: string[] = []
    for (const t of tiles) {
        const l = t.labels
        for (let i = 0; i < l.text.length; i++) {
            if ((l.minLod[i] ?? 0) <= lod) {
                x.push(l.x[i])
                y.push(l.y[i])
                text.push(l.text[i])
            }
        }
    }
    return { x, y, text }
}
