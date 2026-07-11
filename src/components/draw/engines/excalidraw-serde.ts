/**
 * Excalidraw 源码 (JSON) <-> 画布数据的 serde。
 *
 * 设计原则：
 * - source 只承载语义状态：elements + 极少数有意义的 appState 字段（viewBackgroundColor 等）
 * - 不存 transient UI 状态：cursorPosition / selectedElementIds / activeTool / scroll / zoom / collaborators
 * - 序列化稳定：键序列固定、空白固定，避免无意义抖动触发回环
 */

import { safeParseExcalidrawJson } from '@/components/draw/engines/excalidraw-json'
import { optimizeArrowGeometry } from '@/components/draw/engines/excalidraw-arrows'

export interface ExcalidrawSource {
    elements: unknown[]
    appState?: Record<string, unknown>
}

// 进入 source 的 appState 字段白名单。其余全部丢弃。
const APPSTATE_PERSIST_KEYS = ['viewBackgroundColor', 'gridSize', 'theme'] as const

function pickAppState(input: unknown): Record<string, unknown> {
    if (!input || typeof input !== 'object') return {}
    const src = input as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const k of APPSTATE_PERSIST_KEYS) {
        if (src[k] !== undefined) out[k] = src[k]
    }
    return out
}

export function serializeExcalidraw(data: unknown): string {
    const obj = (data ?? {}) as { elements?: unknown[]; appState?: unknown }
    const out: ExcalidrawSource = {
        elements: Array.isArray(obj.elements) ? obj.elements : [],
        appState: pickAppState(obj.appState),
    }
    return JSON.stringify(out, null, 2)
}

/**
 * 反序列化 excalidraw source 为画布数据。
 *
 * 用 safeParseExcalidrawJson 容错解析：LLM 偶发产出未闭合 JSON / 多余 fence /
 * 未转义引号时，能修复则修复，彻底失败也返回空场景 `{ elements: [], appState: {} }`
 * 而非 null —— 避免畸形 JSON 导致整张图丢失或调用方崩溃（task 202605200255）。
 *
 * 注意：本函数永不返回 null。需要「JSON 是否严格合法」判断的调用方（validate）
 * 应改用 parseExcalidrawStrict。
 */
export function deserializeExcalidraw(source: string): ExcalidrawSource {
    if (!source.trim()) return { elements: [], appState: {} }
    const result = safeParseExcalidrawJson(source)
    if (!result.ok || !result.value || typeof result.value !== 'object') {
        return { elements: [], appState: {} }
    }
    const parsed = result.value as Partial<ExcalidrawSource>
    return {
        elements: Array.isArray(parsed.elements) ? parsed.elements : [],
        appState: pickAppState(parsed.appState),
    }
}

/**
 * 严格解析 excalidraw source：仅供编辑器 validate 用 —— 不做任何容错修复，
 * JSON 不合法直接返回 null，让编辑器报「Invalid JSON」。
 */
export function parseExcalidrawStrict(source: string): ExcalidrawSource | null {
    if (!source.trim()) return { elements: [], appState: {} }
    try {
        const parsed = JSON.parse(source) as Partial<ExcalidrawSource>
        if (!parsed || typeof parsed !== 'object') return null
        return {
            elements: Array.isArray(parsed.elements) ? parsed.elements : [],
            appState: pickAppState(parsed.appState),
        }
    } catch {
        return null
    }
}

/**
 * 把 Agent / 简化格式的 excalidraw 元素规整为 convertToExcalidrawElements 可消费的
 * 骨架格式。容忍 LLM 常见写法：
 *  - 形状/箭头上的内联 `text` 字段 → `label.text`
 *  - `startBinding/endBinding.elementId` → `start.id` / `end.id`
 * 已是骨架格式（label / start / end）的元素原样透传。
 *
 * task 202605200237: LLM 产出的元素缺 seed/version 等必填字段、且文字内联在形状上，
 * 直接喂 updateScene 会导致画布渲染不出。规整为骨架后交 convertToExcalidrawElements。
 *
 * task 202605200255: 在字段规整后追加一步箭头几何优化 —— 把绑定了形状的箭头
 * 吸附到形状边缘中心，杜绝 LLM 手算几何带来的穿插/缝隙/退化。箭头优化必须在
 * convertToExcalidrawElements 之前做（骨架格式上算几何最简单）。
 */
export function toExcalidrawSkeleton(rawElements: unknown[]): unknown[] {
    const normalized = rawElements
        .filter((el): el is Record<string, unknown> => !!el && typeof el === 'object')
        .map((el) => {
            const out: Record<string, unknown> = { ...el }

            // 内联 text → label.text（纯 text 元素不动）
            if (typeof out.text === 'string' && out.type !== 'text' && out.label === undefined) {
                out.label = { text: out.text }
                delete out.text
            }

            // startBinding / endBinding → 骨架的 start / end（用 {id} 引用形状）
            const sb = out.startBinding as Record<string, unknown> | undefined
            if (sb && typeof sb === 'object' && out.start === undefined && typeof sb.elementId === 'string') {
                out.start = { id: sb.elementId }
            }
            delete out.startBinding
            const eb = out.endBinding as Record<string, unknown> | undefined
            if (eb && typeof eb === 'object' && out.end === undefined && typeof eb.elementId === 'string') {
                out.end = { id: eb.elementId }
            }
            delete out.endBinding

            return out
        })

    // 箭头几何优化：在喂给 convertToExcalidrawElements 之前把箭头吸附到边缘中心。
    return optimizeArrowGeometry(normalized)
}
