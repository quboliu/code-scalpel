/* Excalidraw 场景坐标规范化（真缺陷根治：LLM 生成的绑定箭头常缺 x/y——
   骨架语义上箭头位置可由 binding 推导，但官方 convertToExcalidrawElements
   照单全收，null/缺失坐标进画布后视口计算得 NaN，整个画布崩成空白 + 缩放
   显示 NaN%。ST 判定器此前用 `el[k] != null && !Number.isFinite(...)` 同样
   放行了缺失值。

   规则（骨架语义感知）：
   - isDeleted 元素、带 containerId 的 bound text（由容器定位）原样保留；
   - 箭头/线：points 非法（缺失/含非有限数）→ 丢弃该元素（保画布不崩）；
     x/y 缺失 → 从 startBinding 目标元素中心推导，无绑定则置 0；
     width/height 缺失 → 从 points 包围盒推导；
   - 其它元素：x/y/angle 非有限 → 置 0；width/height 非有限 → 兜底 100×40；
   - binding 的 gap 非有限（LLM 常写 null）→ 删键交给 Excalidraw 默认。

   本函数同时服务两道防线：画布装载（parseExcalidrawScene——顺带救活存量
   坏数据）与 AI 写入（renderableExcalidrawSnapshot）。 */

type AnyRecord = Record<string, unknown>

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

const LINEAR_TYPES = new Set(['arrow', 'line'])

export type ExcalidrawNormalizeResult = {
    elements: AnyRecord[]
    repaired: number
    dropped: number
}

function validPoints(points: unknown): points is [number, number][] {
    return (
        Array.isArray(points) &&
        points.length >= 2 &&
        points.every((pt) => Array.isArray(pt) && pt.length >= 2 && finite(pt[0]) && finite(pt[1]))
    )
}

function normalizeBinding(el: AnyRecord, key: 'startBinding' | 'endBinding'): boolean {
    const binding = el[key] as AnyRecord | null | undefined
    if (!binding || typeof binding !== 'object') return false
    let touched = false
    for (const numKey of ['gap', 'focus']) {
        if (numKey in binding && !finite(binding[numKey])) {
            delete binding[numKey]
            touched = true
        }
    }
    return touched
}

export function normalizeExcalidrawElements(source: unknown[]): ExcalidrawNormalizeResult {
    const elements = source.filter((el): el is AnyRecord => !!el && typeof el === 'object')
    const byId = new Map<string, AnyRecord>()
    for (const el of elements) {
        if (typeof el.id === 'string' && finite(el.x) && finite(el.y)) byId.set(el.id, el)
    }

    let repaired = 0
    let dropped = 0
    const out: AnyRecord[] = []

    for (const el of elements) {
        if (el.isDeleted === true) {
            out.push(el)
            continue
        }
        // bound text 由容器定位，骨架允许省略坐标。
        if (el.type === 'text' && typeof el.containerId === 'string' && el.containerId) {
            out.push(el)
            continue
        }

        let touched = false
        touched = normalizeBinding(el, 'startBinding') || touched
        touched = normalizeBinding(el, 'endBinding') || touched

        if (LINEAR_TYPES.has(String(el.type))) {
            // 两种骨架绑定语法：full 的 startBinding.elementId 与 skeleton 的
            // start.id（后者官方允许省略 points/width/height，convert 自动布线）。
            const hasBinding = !!(el.startBinding ?? el.endBinding ?? el.start ?? el.end)
            const hasValidPoints = validPoints(el.points)
            if (!hasValidPoints && el.points != null) {
                if (!hasBinding) {
                    // points 坏且无绑定可重算——修不动，丢弃保画布。
                    dropped += 1
                    continue
                }
                delete el.points // 交给绑定布线重算
                touched = true
            }
            if (!finite(el.x) || !finite(el.y)) {
                const startId =
                    (el.startBinding as AnyRecord | null | undefined)?.elementId ??
                    (el.start as AnyRecord | null | undefined)?.id
                const anchor = typeof startId === 'string' ? byId.get(startId) : undefined
                if (!anchor && !hasBinding && !hasValidPoints) {
                    dropped += 1
                    continue
                }
                el.x = anchor ? (anchor.x as number) + (anchor.width as number) / 2 : 0
                el.y = anchor ? (anchor.y as number) + (anchor.height as number) / 2 : 0
                touched = true
            }
            if (hasValidPoints && (!finite(el.width) || !finite(el.height))) {
                const points = el.points as [number, number][]
                const xs = points.map((pt) => pt[0])
                const ys = points.map((pt) => pt[1])
                el.width = Math.max(...xs) - Math.min(...xs)
                el.height = Math.max(...ys) - Math.min(...ys)
                touched = true
            }
            // 无 points 的绑定形态：width/height 由 convert 布线时计算，缺失合法。
        } else {
            if (!finite(el.x)) (el.x = 0), (touched = true)
            if (!finite(el.y)) (el.y = 0), (touched = true)
            if (!finite(el.width)) (el.width = 100), (touched = true)
            if (!finite(el.height)) (el.height = 40), (touched = true)
        }

        if ('angle' in el && !finite(el.angle)) {
            el.angle = 0
            touched = true
        }

        if (touched) repaired += 1
        out.push(el)
    }

    return { elements: out, repaired, dropped }
}
