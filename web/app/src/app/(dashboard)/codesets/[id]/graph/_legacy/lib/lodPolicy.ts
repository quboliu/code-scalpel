/**
 * LOD（Level of Detail）策略 + viewport culling（空间恒常性 · C 决策）。
 *
 * 设计文档：docs/change/202605140158-graph-spatial-constancy/03-design.md §4.3 / §6.4
 *
 * 两件事：
 *   1. lodLevelForZoom(zoom) —— 把连续 zoom 比例映射到离散 LOD 档
 *      （city / district / building），决定"渲染哪一层级的节点类型"。
 *   2. cullToViewport(...) —— 在固定世界坐标上，只挑出 "视口矩形内 + 当前 LOD 该显示"
 *      的节点子集喂给 G6。这是万级节点能流畅缩放的唯一办法。
 *
 * 关键：这里的过滤**不触发任何重排**——节点坐标恒定，culling 只决定显隐。
 */

import type { KGNode } from './types'
import type { WorldPoint, WorldRect } from './worldLayout'
import type { ZoomLevel } from './zoomLevels'
import { ZOOM_LEVEL_TYPES } from './zoomLevels'

/**
 * zoom 阈值：G6 的 zoom 1.0 = 原始比例。
 * 缩得越小（zoom < 阈值）看到的越宏观。阈值可后续按真实手感调。
 */
export const LOD_ZOOM_THRESHOLDS = {
    /** zoom < cityMax → city 档（只看 Package） */
    cityMax: 0.35,
    /** cityMax ≤ zoom < districtMax → district 档（Package + File 等容器） */
    districtMax: 1.2,
    /** zoom ≥ districtMax → building 档（展开到 Function/Method/Field） */
} as const

/** 连续 zoom → 离散 LOD 档 */
export function lodLevelForZoom(zoom: number): ZoomLevel {
    if (zoom < LOD_ZOOM_THRESHOLDS.cityMax) return 'city'
    if (zoom < LOD_ZOOM_THRESHOLDS.districtMax) return 'district'
    return 'building'
}

/** 某 LOD 档建议的 G6 zoom（"飞到该档"的目标值，取档区间中点附近） */
export function zoomForLodLevel(level: ZoomLevel): number {
    switch (level) {
        case 'city':     return LOD_ZOOM_THRESHOLDS.cityMax * 0.6
        case 'district': return (LOD_ZOOM_THRESHOLDS.cityMax + LOD_ZOOM_THRESHOLDS.districtMax) / 2
        case 'building': return LOD_ZOOM_THRESHOLDS.districtMax * 1.4
    }
}

/** 两个世界矩形是否相交（视口 vs 节点的"影响范围"） */
function rectsIntersect(a: WorldRect, b: WorldRect): boolean {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

/** 点是否在矩形内 */
function pointInRect(p: WorldPoint, r: WorldRect): boolean {
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
}

export type CullInput = {
    /** 全量节点 */
    allNodes: KGNode[]
    /** 每节点世界坐标 */
    nodeWorld: Map<string, WorldPoint>
    /** 当前视口对应的世界矩形 */
    viewport: WorldRect
    /** 当前 LOD 档 */
    lod: ZoomLevel
    /**
     * 单帧最多渲染多少节点（硬上限，防极端情况 G6 卡死）。
     * 超出时按"离视口中心近"截断。
     */
    maxNodes?: number
}

export type CullResult = {
    /** 本帧应该渲染的节点 id 集合 */
    visibleIds: Set<string>
    /** 是否因 maxNodes 触发了截断 */
    truncated: boolean
}

/**
 * 视口裁剪：固定世界坐标上挑出本帧要渲染的节点子集。
 *
 * 规则：
 *   - 节点类型必须在当前 LOD 档允许集合内（ZOOM_LEVEL_TYPES）
 *   - 节点世界坐标必须落在视口矩形内（带一点 margin 由调用方在 viewport 上预留）
 *   - 超过 maxNodes 时按到视口中心的距离排序截断
 */
export function cullToViewport(input: CullInput): CullResult {
    const { allNodes, nodeWorld, viewport, lod, maxNodes = 1500 } = input
    const allowedTypes = ZOOM_LEVEL_TYPES[lod]

    const candidates: { id: string; d2: number }[] = []
    const cx = viewport.x + viewport.w / 2
    const cy = viewport.y + viewport.h / 2

    for (const n of allNodes) {
        if (n.type && !allowedTypes.has(n.type)) continue
        const p = nodeWorld.get(n.id)
        if (!p) continue
        if (!pointInRect(p, viewport)) continue
        const dx = p.x - cx
        const dy = p.y - cy
        candidates.push({ id: n.id, d2: dx * dx + dy * dy })
    }

    if (candidates.length <= maxNodes) {
        return { visibleIds: new Set(candidates.map(c => c.id)), truncated: false }
    }
    // 截断：保留离视口中心最近的 maxNodes 个
    candidates.sort((a, b) => a.d2 - b.d2)
    return {
        visibleIds: new Set(candidates.slice(0, maxNodes).map(c => c.id)),
        truncated: true,
    }
}

/** 工具：rectsIntersect 暴露给可能需要做区域级裁剪的调用方 */
export { rectsIntersect }
