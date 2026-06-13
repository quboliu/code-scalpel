// 把多张可见瓦片合并成渲染用连续数组（R3）。在 useMemo 内按瓦片集版本调一次，结果喂 deck.gl；
// 非每帧调用。每张瓦片的几何（卡片圆角多边形 + 阴影、边圆角折线、箭头）是不可变派生物，
// 用 WeakMap 按瓦片对象缓存——平移换瓦片时只做数组拼接、不重算几何（三高：交互 <16ms）。
//
// R3 起消费 cards.title/subtitle/symbolCount + edges 端口/箭头/语义类一等字段（退役 R2 的
// FileBlockSet/RoadSet/aggregateRoads 兼容视图）。

import type { DecodedTile, EdgeColumns, LabelSet } from './types'
import { LEVEL_FILE, LABEL_EDGE } from './types'
import { roundedRectXY, translateXY, roundedOrthogonalPath } from './geometry'

// ── 卡片 ─────────────────────────────────────────────────────────────────
export interface CardAgg {
    n: number
    fillPoly: Float64Array[]   // 圆角卡面多边形（扁平 XY）
    shadowPoly: Float64Array[] // 偏移投影多边形
    tlx: Float64Array          // 卡片左上角 x（标题/副标题锚点）
    tly: Float64Array          // 卡片上沿 y
    trx: Float64Array          // 卡片右上角 x（角标锚点）
    id: string[]
    title: string[]
    subtitle: string[]
    badge: string[]            // symbolCount 文本（''=不显示）
    communityId: string[]
}

// ── 边（区内街道 + 跨区干道共用结构）─────────────────────────────────────
export interface EdgeAgg {
    n: number
    paths: Float64Array[]      // 圆角正交折线（扁平 XY，端口贴卡片边缘）
    semanticClass: string[]
    cross: boolean[]
    weight: Float64Array
    // 箭头子集（arrow!=0 的边，落在 targetPort）。
    arrowN: number
    arrowX: Float64Array
    arrowY: Float64Array
    arrowDir: Int32Array       // 1→ 2← 3↓ 4↑（IconLayer 按朝向选精灵）
    arrowClass: string[]
    arrowCross: boolean[]
}

export interface EdgeLabelAgg {
    n: number
    x: number[]
    y: number[]
    text: string[]
}

const CARD_RADIUS_FRAC = 0.14   // 圆角 = min(w,h) * frac
const SHADOW_DX_FRAC = 0.02
const SHADOW_DY_FRAC = 0.06

// 单瓦片卡片几何（WeakMap 缓存：瓦片不可变 → 算一次）。
interface CardFragment {
    fillPoly: Float64Array[]
    shadowPoly: Float64Array[]
    tlx: number[]
    tly: number[]
    trx: number[]
    id: string[]
    title: string[]
    subtitle: string[]
    badge: string[]
    communityId: string[]
}

const cardCache = new WeakMap<DecodedTile, CardFragment>()

function cardFragment(t: DecodedTile): CardFragment {
    const hit = cardCache.get(t)
    if (hit) return hit
    const c = t.cards
    const f: CardFragment = {
        fillPoly: [], shadowPoly: [], tlx: [], tly: [], trx: [],
        id: [], title: [], subtitle: [], badge: [], communityId: [],
    }
    for (let i = 0; i < c.id.length; i++) {
        if (c.level[i] !== LEVEL_FILE) continue
        const x = c.x[i], y = c.y[i], w = c.w[i], h = c.h[i]
        const r = Math.min(w, h) * CARD_RADIUS_FRAC
        const fill = roundedRectXY(x, y, w, h, r)
        f.fillPoly.push(fill)
        f.shadowPoly.push(translateXY(fill, Math.min(w, h) * SHADOW_DX_FRAC, Math.min(w, h) * SHADOW_DY_FRAC))
        f.tlx.push(x); f.tly.push(y); f.trx.push(x + w)
        f.id.push(c.id[i])
        f.title.push(c.title[i] ?? '')
        f.subtitle.push(c.subtitle[i] ?? '')
        const sc = c.symbolCount[i] ?? 0
        f.badge.push(sc > 0 ? String(sc) : '')
        f.communityId.push(c.communityId[i] ?? '')
    }
    cardCache.set(t, f)
    return f
}

export function aggregateCards(tiles: DecodedTile[]): CardAgg {
    const frags = tiles.map(cardFragment)
    let total = 0
    for (const f of frags) total += f.id.length
    const tlx = new Float64Array(total)
    const tly = new Float64Array(total)
    const trx = new Float64Array(total)
    const fillPoly: Float64Array[] = new Array(total)
    const shadowPoly: Float64Array[] = new Array(total)
    const id: string[] = new Array(total)
    const title: string[] = new Array(total)
    const subtitle: string[] = new Array(total)
    const badge: string[] = new Array(total)
    const communityId: string[] = new Array(total)
    let k = 0
    for (const f of frags) {
        for (let i = 0; i < f.id.length; i++) {
            tlx[k] = f.tlx[i]; tly[k] = f.tly[i]; trx[k] = f.trx[i]
            fillPoly[k] = f.fillPoly[i]; shadowPoly[k] = f.shadowPoly[i]
            id[k] = f.id[i]; title[k] = f.title[i]; subtitle[k] = f.subtitle[i]
            badge[k] = f.badge[i]; communityId[k] = f.communityId[i]
            k++
        }
    }
    return { n: total, fillPoly, shadowPoly, tlx, tly, trx, id, title, subtitle, badge, communityId }
}

// 单 EdgeColumns 边几何（圆角折线 + 箭头）。供瓦片（WeakMap 缓存）与低清干道（直算）共用。
interface EdgeFragment {
    paths: Float64Array[]
    semanticClass: string[]
    cross: boolean[]
    weight: number[]
    arrowX: number[]
    arrowY: number[]
    arrowDir: number[]
    arrowClass: string[]
    arrowCross: boolean[]
}

export function edgeFragment(ec: EdgeColumns): EdgeFragment {
    const f: EdgeFragment = {
        paths: [], semanticClass: [], cross: [], weight: [],
        arrowX: [], arrowY: [], arrowDir: [], arrowClass: [], arrowCross: [],
    }
    const off = ec.offset
    for (let i = 0; i + 1 < off.length; i++) {
        const start = off[i] * 2
        const end = off[i + 1] * 2
        if (end <= start || end > ec.points.length) continue
        const raw = ec.points.subarray(start, end) // 视图，零拷贝
        f.paths.push(roundedOrthogonalPath(raw, ec.cornerRadius[i] ?? 0))
        const cls = ec.semanticClass[i] ?? 'other'
        const cross = ec.crossCommunity[i] ?? false
        f.semanticClass.push(cls)
        f.cross.push(cross)
        f.weight.push(ec.weight[i] ?? 0)
        const arrow = ec.arrow[i] ?? 0
        if (arrow >= 1 && arrow <= 4) {
            f.arrowX.push(ec.targetPortX[i] ?? raw[raw.length - 2])
            f.arrowY.push(ec.targetPortY[i] ?? raw[raw.length - 1])
            f.arrowDir.push(arrow)
            f.arrowClass.push(cls)
            f.arrowCross.push(cross)
        }
    }
    return f
}

const edgeCache = new WeakMap<DecodedTile, EdgeFragment>()

function tileEdgeFragment(t: DecodedTile): EdgeFragment {
    const hit = edgeCache.get(t)
    if (hit) return hit
    const f = edgeFragment(t.edges)
    edgeCache.set(t, f)
    return f
}

function mergeEdgeFragments(frags: EdgeFragment[]): EdgeAgg {
    let n = 0, an = 0
    for (const f of frags) { n += f.paths.length; an += f.arrowDir.length }
    const paths: Float64Array[] = new Array(n)
    const semanticClass: string[] = new Array(n)
    const cross: boolean[] = new Array(n)
    const weight = new Float64Array(n)
    const arrowX = new Float64Array(an)
    const arrowY = new Float64Array(an)
    const arrowDir = new Int32Array(an)
    const arrowClass: string[] = new Array(an)
    const arrowCross: boolean[] = new Array(an)
    let k = 0, a = 0
    for (const f of frags) {
        for (let i = 0; i < f.paths.length; i++) {
            paths[k] = f.paths[i]; semanticClass[k] = f.semanticClass[i]
            cross[k] = f.cross[i]; weight[k] = f.weight[i]; k++
        }
        for (let i = 0; i < f.arrowDir.length; i++) {
            arrowX[a] = f.arrowX[i]; arrowY[a] = f.arrowY[i]; arrowDir[a] = f.arrowDir[i]
            arrowClass[a] = f.arrowClass[i]; arrowCross[a] = f.arrowCross[i]; a++
        }
    }
    return { n, paths, semanticClass, cross, weight, arrowN: an, arrowX, arrowY, arrowDir, arrowClass, arrowCross }
}

// 区内边（z2 瓦片，WeakMap 缓存）。
export function aggregateEdges(tiles: DecodedTile[]): EdgeAgg {
    return mergeEdgeFragments(tiles.map(tileEdgeFragment))
}

// 跨区干道（低清层单 EdgeColumns，manifest 级 useMemo 内算一次）。
export function edgesFromColumns(ec: EdgeColumns): EdgeAgg {
    return mergeEdgeFragments([edgeFragment(ec)])
}

// 边语义文案标签（kind=2，minLod ≤ 当前档）。卡片标题走 cards.title、容器名走 containers.label，
// 故此处只收边文案。
export function aggregateEdgeLabels(tiles: DecodedTile[], lod: number): EdgeLabelAgg {
    const x: number[] = []
    const y: number[] = []
    const text: string[] = []
    for (const t of tiles) {
        const l: LabelSet = t.labels
        for (let i = 0; i < l.text.length; i++) {
            if (l.kind[i] === LABEL_EDGE && (l.minLod[i] ?? 0) <= lod) {
                x.push(l.x[i]); y.push(l.y[i]); text.push(l.text[i])
            }
        }
    }
    return { n: text.length, x, y, text }
}
