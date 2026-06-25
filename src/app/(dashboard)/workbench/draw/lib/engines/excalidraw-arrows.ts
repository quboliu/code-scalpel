/**
 * Excalidraw 箭头几何优化算法。
 *
 * LLM 自行计算的箭头 x/y/width/height 经常出错（不贴边、穿插、缝隙、width=0
 * 退化）。本模块把每个绑定到形状的箭头吸附到「起点形状边缘中心 → 终点形状
 * 边缘中心」，让连线看起来专业。
 *
 * 算法思想吸收自参考仓库 smart-excalidraw-next 的 lib/optimizeArrows.js
 * （MIT 协议），按本项目 TypeScript 风格重写：
 *  - 入参改为骨架格式元素数组（本项目链路是 LLM 产骨架 → convertToExcalidrawElements），
 *    且必须在 convertToExcalidrawElements 之前调用 —— 骨架格式上算几何最简单。
 *  - 纯函数、无浏览器依赖、对非法输入安全降级（异常时原样返回）。
 *
 * 关键约束（见 02-current-state.md / 既有代码注释）：
 *  - 箭头优化只在 start.id / end.id 都能查到形状时生效；否则降级为仅修复 width=0。
 *  - excalidraw arrow/line 元素 width=0 时渲染异常，必须兜底为 1。
 */

/** 形状/箭头共用的几何视图。骨架元素字段可能缺失，全部按可选处理。 */
interface GeomElement {
    type?: unknown
    id?: unknown
    x?: unknown
    y?: unknown
    width?: unknown
    height?: unknown
    start?: { id?: unknown } | unknown
    end?: { id?: unknown } | unknown
}

type Edge = 'left' | 'right' | 'top' | 'bottom'

/** 把可能为 undefined / 非数字的值规整成 number，带默认值。 */
function num(v: unknown, fallback: number): number {
    return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

/**
 * 根据两个形状的相对位置，判定箭头该从起点形状的哪条边出、从终点形状的哪条边进。
 *
 * 判定逻辑：先用两形状中心点的 dx/dy 确定相对象限，再比较「水平间距」与
 * 「垂直间距」决定走横向边还是纵向边 —— 间距更大的方向更适合走直线连接。
 */
function determineEdges(start: GeomElement, end: GeomElement): { startEdge: Edge; endEdge: Edge } {
    const sx = num(start.x, 0)
    const sy = num(start.y, 0)
    const sw = num(start.width, 100)
    const sh = num(start.height, 100)

    const ex = num(end.x, 0)
    const ey = num(end.y, 0)
    const ew = num(end.width, 100)
    const eh = num(end.height, 100)

    // 中心点 —— 用于判定相对象限。
    const dx = sx + sw / 2 - (ex + ew / 2)
    const dy = sy + sh / 2 - (ey + eh / 2)

    // 四种「边对边」的可用间距（带符号，越大表示该方向越「拉得开」）。
    const leftToRight = sx - (ex + ew)
    const rightToLeft = -((sx + sw) - ex)
    const topToBottom = sy - (ey + eh)
    const bottomToTop = -((sy + sh) - ey)

    let startEdge: Edge
    let endEdge: Edge

    if (dx > 0 && dy > 0) {
        // 起点形状在终点形状的右下方
        if (leftToRight > topToBottom) {
            startEdge = 'left'
            endEdge = 'right'
        } else {
            startEdge = 'top'
            endEdge = 'bottom'
        }
    } else if (dx < 0 && dy > 0) {
        // 起点形状在终点形状的左下方
        if (rightToLeft > topToBottom) {
            startEdge = 'right'
            endEdge = 'left'
        } else {
            startEdge = 'top'
            endEdge = 'bottom'
        }
    } else if (dx > 0 && dy < 0) {
        // 起点形状在终点形状的右上方
        if (leftToRight > bottomToTop) {
            startEdge = 'left'
            endEdge = 'right'
        } else {
            startEdge = 'bottom'
            endEdge = 'top'
        }
    } else if (dx < 0 && dy < 0) {
        // 起点形状在终点形状的左上方
        if (rightToLeft > bottomToTop) {
            startEdge = 'right'
            endEdge = 'left'
        } else {
            startEdge = 'bottom'
            endEdge = 'top'
        }
    } else if (dx === 0 && dy > 0) {
        // 正下方
        startEdge = 'top'
        endEdge = 'bottom'
    } else if (dx === 0 && dy < 0) {
        // 正上方
        startEdge = 'bottom'
        endEdge = 'top'
    } else if (dx > 0 && dy === 0) {
        // 正右方
        startEdge = 'left'
        endEdge = 'right'
    } else if (dx < 0 && dy === 0) {
        // 正左方
        startEdge = 'right'
        endEdge = 'left'
    } else {
        // 两形状重叠 —— 兜底走右进左
        startEdge = 'right'
        endEdge = 'left'
    }

    return { startEdge, endEdge }
}

/** 取某形状指定边的中心点坐标。 */
function getEdgeCenter(element: GeomElement, edge: Edge): { x: number; y: number } {
    const x = num(element.x, 0)
    const y = num(element.y, 0)
    const w = num(element.width, 100)
    const h = num(element.height, 100)

    switch (edge) {
        case 'left':
            return { x, y: y + h / 2 }
        case 'right':
            return { x: x + w, y: y + h / 2 }
        case 'top':
            return { x: x + w / 2, y }
        case 'bottom':
            return { x: x + w / 2, y: y + h }
        default:
            return { x: x + w, y: y + h / 2 }
    }
}

/** 从可能为对象的 start/end 字段里安全取出绑定的 id。 */
function bindingId(binding: unknown): string | null {
    if (binding && typeof binding === 'object') {
        const id = (binding as { id?: unknown }).id
        if (typeof id === 'string' && id) return id
    }
    return null
}

/**
 * 对骨架格式元素数组做箭头几何优化。
 *
 * 对每个 arrow/line：
 *  - 若 start.id / end.id 都能在元素表里查到形状 → 判定边 → 取边中心 →
 *    覆盖 x/y 并按起终点边中心重算 width/height。
 *  - 兜底：arrow/line 的 width === 0 → 改成 1（规避 excalidraw 渲染 bug）。
 *  - 未绑定 / 查不到形状的箭头原样保留（仅做 width=0 兜底）。
 *
 * 纯函数：返回新数组，不修改入参元素。异常时安全降级返回原数组。
 */
export function optimizeArrowGeometry(elements: unknown[]): unknown[] {
    if (!Array.isArray(elements)) return elements

    try {
        // 建立 id → 元素 的查找表。
        const byId = new Map<string, GeomElement>()
        for (const el of elements) {
            if (el && typeof el === 'object') {
                const id = (el as GeomElement).id
                if (typeof id === 'string' && id) {
                    byId.set(id, el as GeomElement)
                }
            }
        }

        return elements.map((raw) => {
            if (!raw || typeof raw !== 'object') return raw
            const el = raw as GeomElement
            if (el.type !== 'arrow' && el.type !== 'line') return raw

            const out: Record<string, unknown> = { ...(raw as Record<string, unknown>) }
            let changed = false

            // arrow 才支持 start/end 绑定；line 不绑定，只做 width=0 兜底。
            if (el.type === 'arrow') {
                const startEl = bindingId(el.start) ? byId.get(bindingId(el.start)!) : null
                const endEl = bindingId(el.end) ? byId.get(bindingId(el.end)!) : null

                // 起终点都绑定到了实际形状才重算几何。
                if (startEl && endEl) {
                    const { startEdge, endEdge } = determineEdges(startEl, endEl)
                    const startCenter = getEdgeCenter(startEl, startEdge)
                    const endCenter = getEdgeCenter(endEl, endEdge)

                    out.x = startCenter.x
                    out.y = startCenter.y
                    out.width = endCenter.x - startCenter.x
                    out.height = endCenter.y - startCenter.y
                    changed = true
                }
            }

            // 兜底：width=0 的 arrow/line 在 excalidraw 中渲染异常，改成 1。
            if (out.width === 0) {
                out.width = 1
                changed = true
            }

            return changed ? out : raw
        })
    } catch {
        // 任何意外都安全降级 —— 宁可不优化，也不能让画布渲染崩溃。
        return elements
    }
}
