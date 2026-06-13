// 几何工具（R3）。deck.gl 无原生圆角矩形 / 圆角折线 / 箭头，这里用顶点近似生成，
// 结果是扁平 Float64Array（positionFormat 'XY'），渲染层零再切片。
//
// 设计取舍（卡片圆角 + 阴影）：
//   选 PolygonLayer 圆角顶点近似 + 偏移暗多边形做投影，弃 IconLayer SDF。理由：
//   ① 卡片宽高比任意（文件大小不一）→ 单张 SDF / 9-slice 无法无畸变表达任意圆角矩形；
//   ② 顶点圆角随缩放保持清晰（矢量），无需贴图资产管线；
//   ③ 阴影 = 同形偏移、低 alpha 多边形，廉价且读感为「卡片浮起」。
//   每卡顶点数 ≈ 4 角 × CORNER_SEG + 4，几千卡片仅数据版本变更时生成一次（非每帧）。

// 每个圆角采样段数（点数 = CORNER_SEG + 1）。低段数足够顺滑且省顶点。
const CORNER_SEG = 3

// roundedRectXY：左上角 (x,y) + 宽高 (w,h) + 圆角半径 r → 扁平多边形顶点 [x0,y0,x1,y1,...]。
// 顺时针绕行；r 自动 clamp 到 min(w,h)/2。
export function roundedRectXY(x: number, y: number, w: number, h: number, r: number): Float64Array {
    const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2))
    if (rr <= 0.001) {
        return Float64Array.of(x, y, x + w, y, x + w, y + h, x, y + h)
    }
    const x0 = x, y0 = y, x1 = x + w, y1 = y + h
    // 4 个角的圆心 + 起止角（屏幕 y 向下，顺时针绕行）。
    const corners: Array<[number, number, number]> = [
        [x1 - rr, y0 + rr, -Math.PI / 2], // 右上：从 -90° 起
        [x1 - rr, y1 - rr, 0],            // 右下：从 0°
        [x0 + rr, y1 - rr, Math.PI / 2],  // 左下：从 90°
        [x0 + rr, y0 + rr, Math.PI],      // 左上：从 180°
    ]
    const out: number[] = []
    for (const [cx, cy, a0] of corners) {
        for (let s = 0; s <= CORNER_SEG; s++) {
            const a = a0 + (Math.PI / 2) * (s / CORNER_SEG)
            out.push(cx + rr * Math.cos(a), cy + rr * Math.sin(a))
        }
    }
    return Float64Array.from(out)
}

// translateXY：扁平多边形整体平移（卡片阴影 = 卡面偏移副本，避免重算圆角）。
export function translateXY(poly: Float64Array, dx: number, dy: number): Float64Array {
    const out = new Float64Array(poly.length)
    for (let i = 0; i < poly.length; i += 2) {
        out[i] = poly[i] + dx
        out[i + 1] = poly[i + 1] + dy
    }
    return out
}

// roundedOrthogonalPath：把 ELK 直角折线（含 bendpoints）的每个内部拐点替换为半径 r 的圆角，
// 得到参考图那种「正交直角折线 + 圆角拐弯」。pts = 扁平 [x0,y0,...]；端点（端口）不动。
export function roundedOrthogonalPath(pts: Float64Array, r: number): Float64Array {
    const n = pts.length / 2
    if (n < 3 || r <= 0.001) return pts // 直线段无拐点
    const out: number[] = [pts[0], pts[1]]
    for (let i = 1; i < n - 1; i++) {
        const px = pts[(i - 1) * 2], py = pts[(i - 1) * 2 + 1]
        const cx = pts[i * 2], cy = pts[i * 2 + 1]
        const nx = pts[(i + 1) * 2], ny = pts[(i + 1) * 2 + 1]
        // 两条相邻段方向 + 可用半径（不超过任一段一半）。
        const d1x = cx - px, d1y = cy - py
        const d2x = nx - cx, d2y = ny - cy
        const len1 = Math.hypot(d1x, d1y)
        const len2 = Math.hypot(d2x, d2y)
        if (len1 < 1e-6 || len2 < 1e-6) { out.push(cx, cy); continue }
        const rr = Math.min(r, len1 / 2, len2 / 2)
        // 拐点前的切入点、拐点后的切出点。
        const ax = cx - (d1x / len1) * rr, ay = cy - (d1y / len1) * rr
        const bx = cx + (d2x / len2) * rr, by = cy + (d2y / len2) * rr
        out.push(ax, ay)
        // 二次贝塞尔（控制点 = 拐点）采样为圆角弧。
        for (let s = 1; s < CORNER_SEG; s++) {
            const t = s / CORNER_SEG
            const mt = 1 - t
            const qx = mt * mt * ax + 2 * mt * t * cx + t * t * bx
            const qy = mt * mt * ay + 2 * mt * t * cy + t * t * by
            out.push(qx, qy)
        }
        out.push(bx, by)
    }
    out.push(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1])
    return Float64Array.from(out)
}

// ── IconLayer 图标图集（箭头 4 朝向 + 容器 tab 盒图标）─────────────────────
// 白色掩膜图标（mask:true），由 IconLayer getColor 着色。一次生成、SSR 安全。
// 用 4 个预渲染朝向精灵（arrow 枚举 1→/2←/3↓/4↑）规避 billboard 角度 + flipY 歧义：
// 不算 getAngle，按枚举选精灵；canvas 方向即屏幕方向（flipY 下世界+y=屏幕下，与枚举注释「+y↓」一致）。

export interface IconAtlas {
    atlas: string // PNG data URL（IconLayer iconAtlas 接 string，避免 canvas 类型歧义）
    mapping: Record<string, { x: number; y: number; width: number; height: number; mask: boolean }>
}

let cachedAtlas: IconAtlas | null = null

export const ARROW_ICON_BY_DIR = ['', 'arrow-right', 'arrow-left', 'arrow-down', 'arrow-up'] as const
export const ICON_TAB_BOX = 'tab-box'

const CELL = 32

function triangle(ctx: CanvasRenderingContext2D, ox: number, dir: 'right' | 'left' | 'down' | 'up') {
    const c = CELL, m = 8 // 内边距
    ctx.beginPath()
    if (dir === 'right') {
        ctx.moveTo(ox + m, m); ctx.lineTo(ox + c - m, c / 2); ctx.lineTo(ox + m, c - m)
    } else if (dir === 'left') {
        ctx.moveTo(ox + c - m, m); ctx.lineTo(ox + m, c / 2); ctx.lineTo(ox + c - m, c - m)
    } else if (dir === 'down') {
        ctx.moveTo(ox + m, m); ctx.lineTo(ox + c / 2, c - m); ctx.lineTo(ox + c - m, m)
    } else { // up
        ctx.moveTo(ox + m, c - m); ctx.lineTo(ox + c / 2, m); ctx.lineTo(ox + c - m, c - m)
    }
    ctx.closePath()
    ctx.fill()
}

// getIconAtlas：惰性生成（仅浏览器）。无 document 时返回 null（SSR / 测试）。
export function getIconAtlas(): IconAtlas | null {
    if (cachedAtlas) return cachedAtlas
    if (typeof document === 'undefined') return null
    const canvas = document.createElement('canvas')
    canvas.width = CELL * 5
    canvas.height = CELL
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#ffffff'
    triangle(ctx, 0, 'right')
    triangle(ctx, CELL, 'left')
    triangle(ctx, CELL * 2, 'down')
    triangle(ctx, CELL * 3, 'up')
    // tab 盒图标（方框轮廓，作为容器「模块」标识）。
    const bx = CELL * 4
    ctx.lineWidth = 3
    ctx.strokeStyle = '#ffffff'
    const pad = 8
    ctx.strokeRect(bx + pad, pad, CELL - pad * 2, CELL - pad * 2)
    cachedAtlas = {
        atlas: canvas.toDataURL('image/png'),
        mapping: {
            'arrow-right': { x: 0, y: 0, width: CELL, height: CELL, mask: true },
            'arrow-left': { x: CELL, y: 0, width: CELL, height: CELL, mask: true },
            'arrow-down': { x: CELL * 2, y: 0, width: CELL, height: CELL, mask: true },
            'arrow-up': { x: CELL * 3, y: 0, width: CELL, height: CELL, mask: true },
            'tab-box': { x: CELL * 4, y: 0, width: CELL, height: CELL, mask: true },
        },
    }
    return cachedAtlas
}
