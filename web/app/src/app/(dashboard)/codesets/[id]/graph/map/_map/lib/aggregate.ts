// 把多张可见瓦片合并成渲染用的连续数组（纯函数，便于单测）。
// 在 useMemo 内按瓦片集版本 + lod 调一次，结果喂 deck.gl 层；非每帧调用。

import type { DecodedTile } from './types'
import { LEVEL_FILE } from './types'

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

// 合并文件街区（level==File）。LOD2 瓦片地块即文件街区。
export function aggregateFileBlocks(tiles: DecodedTile[]): FileBlockSet {
    let total = 0
    for (const t of tiles) {
        const lv = t.nodes.level
        for (let i = 0; i < t.nodes.id.length; i++) {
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
        const n = t.nodes
        for (let i = 0; i < n.id.length; i++) {
            if (n.level[i] !== LEVEL_FILE) continue
            x[k] = n.x[i]
            y[k] = n.y[i]
            w[k] = n.w[i]
            h[k] = n.h[i]
            symbolCount[k] = n.symbolCount[i] ?? 0
            id[k] = n.id[i]
            communityId[k] = n.communityId[i] ?? ''
            k++
        }
    }
    return { n: total, x, y, w, h, id, communityId, symbolCount }
}

// 拆解瓦片道路列式（offset 切段）为逐条 path。
export function aggregateRoads(tiles: DecodedTile[]): RoadSet {
    const paths: Float64Array[] = []
    const width: number[] = []
    const roadType: number[] = []
    for (const t of tiles) {
        const r = t.roads
        const off = r.offset
        for (let i = 0; i + 1 < off.length; i++) {
            const startPt = off[i]
            const endPt = off[i + 1]
            const start = startPt * 2
            const end = endPt * 2
            if (end <= start || end > r.points.length) continue
            paths.push(r.points.slice(start, end))
            width.push(r.width[i] ?? 1)
            roadType.push(r.roadType[i] ?? 0)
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
