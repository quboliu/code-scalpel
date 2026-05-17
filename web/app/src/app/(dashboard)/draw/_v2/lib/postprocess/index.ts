/**
 * 统一 postprocess 入口 —— 按 engine 类型选修复路径。
 *
 * 当前 prompts.ts 里的 postprocess (stripCodeFence) 处理"去 markdown 围栏"；
 * 这层进一步处理结构性问题（JSON/XML 未闭合等），用于 LLM 流式截断场景。
 */

import { fixUnclosedJSON, fixUnclosedXML } from './fixUnclosed'
import type { EngineId } from '../engines/types'

export function postprocessSource(engine: EngineId, raw: string): string {
    if (!raw) return raw
    switch (engine) {
        case 'excalidraw':
            return fixUnclosedJSON(raw)
        case 'drawio':
            return fixUnclosedXML(raw)
        case 'mermaid':
        case 'plantuml':
        case 'graphviz':
        case 'd2':
        default:
            // 文本 DSL：暂不做结构修复（语法过于多样）
            return raw
    }
}

export { fixUnclosedJSON, fixUnclosedXML } from './fixUnclosed'
