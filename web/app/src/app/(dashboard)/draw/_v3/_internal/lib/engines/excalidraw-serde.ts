/**
 * Excalidraw 源码 (JSON) <-> 画布数据的 serde。
 *
 * 设计原则：
 * - source 只承载语义状态：elements + 极少数有意义的 appState 字段（viewBackgroundColor 等）
 * - 不存 transient UI 状态：cursorPosition / selectedElementIds / activeTool / scroll / zoom / collaborators
 * - 序列化稳定：键序列固定、空白固定，避免无意义抖动触发回环
 */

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

export function deserializeExcalidraw(source: string): ExcalidrawSource | null {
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
