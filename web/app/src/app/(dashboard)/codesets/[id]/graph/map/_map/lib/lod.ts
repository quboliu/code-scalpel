// 全局 LOD 策略（设计 D7）。纯函数，便于单测。
// 连续相机，换档只看相机 scale 对整个视口统一判定（同档全图细节密度一致）；
// 阈值按「文件街区屏幕像素宽」：<8px → z1，8–40px → z2，>40px 为 z3 预留；
// 上下行阈值错开 15% 滞回，避免临界抖动。

import type { MapManifest, LodThresholds } from './types'

// 渲染档：1=城区（社区地块，走 manifest 低清永驻层 + z1 瓦片）、2=街区（文件 + 街道 + 标签）。
// z0 城市轮廓由低清永驻层在任何档常画；z3 首期不渲染，超阈值 clamp 到 2。
export const LOD_Z1 = 1
export const LOD_Z2 = 2

// 滞回系数：上行 ×1.15，下行 ×0.85（错开 15%）。
const HYSTERESIS = 0.15

// OrthographicView 的 zoom 与世界→屏幕缩放关系：scale = 2^zoom（每世界单位的屏幕像素数）。
export function worldToScreenScale(zoom: number): number {
    return Math.pow(2, zoom)
}

// 给定文件街区参考世界宽度与相机 zoom，算其屏幕像素宽。
export function blockScreenPx(refFileWorldWidth: number, zoom: number): number {
    return refFileWorldWidth * worldToScreenScale(zoom)
}

// 从 manifest 估算文件街区参考世界宽度（首屏用，z2 瓦片到达后由实测中位数校准）。
// 估算 = sqrt(世界面积 / 文件数)，与真实街区宽同量级、随 zoom 单调，足以驱动换档判定。
export function estimateFileWorldWidth(manifest: MapManifest): number {
    const { minX, minY, maxX, maxY } = manifest.bounds
    const area = Math.max(1, (maxX - minX) * (maxY - minY))
    const files = Math.max(1, manifest.fileCount)
    const est = Math.sqrt(area / files)
    return est > 0 && Number.isFinite(est) ? est : 1
}

// 全局换档：依据当前档（滞回）+ 文件街区屏幕像素宽 + 阈值，返回目标档。
export function pickLod(current: number, blockPx: number, thresholds: LodThresholds): number {
    const up = thresholds.z2MinPx * (1 + HYSTERESIS) // 上行阈值（z1→z2）
    const down = thresholds.z2MinPx * (1 - HYSTERESIS) // 下行阈值（z2→z1）
    if (current >= LOD_Z2) {
        return blockPx < down ? LOD_Z1 : LOD_Z2
    }
    return blockPx >= up ? LOD_Z2 : LOD_Z1
}
