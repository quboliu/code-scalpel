// 视口可见 cell 计算 + 预取环（设计 D8）。纯函数，便于单测。
// cell 归属：floor((world - origin)/cell_size)，参数取 manifest.grids[lod]。

import type { GridParams, WorldBounds } from './types'

export interface Cell {
    x: number
    y: number
}

export function cellKey(lod: number, x: number, y: number): string {
    return `${lod}/${x}/${y}`
}

function clamp(v: number, lo: number, hi: number): number {
    return v < lo ? lo : v > hi ? hi : v
}

// 世界视口框 → 覆盖的 cell 列表（含边界，clamp 到网格范围）。
export function visibleCells(view: WorldBounds, grid: GridParams): Cell[] {
    if (grid.cellSize <= 0 || grid.cols <= 0 || grid.rows <= 0) return []
    const x0 = clamp(Math.floor((view.minX - grid.originX) / grid.cellSize), 0, grid.cols - 1)
    const x1 = clamp(Math.floor((view.maxX - grid.originX) / grid.cellSize), 0, grid.cols - 1)
    const y0 = clamp(Math.floor((view.minY - grid.originY) / grid.cellSize), 0, grid.rows - 1)
    const y1 = clamp(Math.floor((view.maxY - grid.originY) / grid.cellSize), 0, grid.rows - 1)
    const out: Cell[] = []
    for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
            out.push({ x, y })
        }
    }
    return out
}

// 按平移速度方向把可见 cell 扩一圈预取（D8：向前预取一圈）。
// velocity 为世界坐标/帧的相机移动向量；阈值以上才定向预取，否则环绕扩一圈。
export function prefetchRing(visible: Cell[], grid: GridParams, velocity: { x: number; y: number }): Cell[] {
    if (visible.length === 0) return []
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const c of visible) {
        if (c.x < minX) minX = c.x
        if (c.x > maxX) maxX = c.x
        if (c.y < minY) minY = c.y
        if (c.y > maxY) maxY = c.y
    }
    const seen = new Set<string>(visible.map((c) => `${c.x},${c.y}`))
    const out: Cell[] = []
    const push = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= grid.cols || y >= grid.rows) return
        const k = `${x},${y}`
        if (seen.has(k)) return
        seen.add(k)
        out.push({ x, y })
    }
    const SPEED = 1e-6
    const dirX = velocity.x > SPEED ? 1 : velocity.x < -SPEED ? -1 : 0
    const dirY = velocity.y > SPEED ? 1 : velocity.y < -SPEED ? -1 : 0
    if (dirX === 0 && dirY === 0) {
        // 静止：环绕扩一圈。
        for (let y = minY - 1; y <= maxY + 1; y++) {
            for (let x = minX - 1; x <= maxX + 1; x++) push(x, y)
        }
        return out
    }
    // 定向：沿速度方向多取两列/行 + 同时扩一圈作兜底。
    for (let y = minY - 1; y <= maxY + 1; y++) {
        for (let x = minX - 1; x <= maxX + 1; x++) push(x, y)
    }
    if (dirX !== 0) {
        const lead = dirX > 0 ? maxX : minX
        for (let y = minY - 1; y <= maxY + 1; y++) {
            push(lead + dirX * 2, y)
        }
    }
    if (dirY !== 0) {
        const lead = dirY > 0 ? maxY : minY
        for (let x = minX - 1; x <= maxX + 1; x++) {
            push(x, lead + dirY * 2)
        }
    }
    return out
}

// 把 cell 列表按上限切批（单请求 ≤ maxPerBatch，默认 256）。
export function batchCells(cells: Cell[], maxPerBatch = 256): Cell[][] {
    const batches: Cell[][] = []
    for (let i = 0; i < cells.length; i += maxPerBatch) {
        batches.push(cells.slice(i, i + maxPerBatch))
    }
    return batches
}

// cells 查询参数序列化：cx_cy,cx_cy,...（与 S2 API 约定一致）。
export function serializeCells(cells: Cell[]): string {
    return cells.map((c) => `${c.x}_${c.y}`).join(',')
}
