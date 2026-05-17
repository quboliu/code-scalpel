import type { EngineAdapter, EngineId } from './types'
import { mermaidAdapter } from './mermaid'
import { excalidrawAdapter } from './excalidraw'
import { graphvizAdapter } from './graphviz'
import { d2Adapter } from './d2'
import { drawioAdapter } from './drawio'

/**
 * 6 引擎注册表。Phase 1: Mermaid + Excalidraw。Phase 2: + Graphviz + D2 + Draw.io。
 * Phase 3 加 PlantUML（依赖 Kroki 容器）。顺序即 EngineSelector 显示顺序。
 */
export const ENGINE_REGISTRY = {
    mermaid: mermaidAdapter,
    graphviz: graphvizAdapter,
    d2: d2Adapter,
    excalidraw: excalidrawAdapter,
    drawio: drawioAdapter,
} as const satisfies Partial<Record<EngineId, EngineAdapter>>

export type RegisteredEngineId = keyof typeof ENGINE_REGISTRY

export const REGISTERED_ENGINE_IDS = Object.keys(ENGINE_REGISTRY) as RegisteredEngineId[]

export function getEngine(id: RegisteredEngineId): EngineAdapter {
    return ENGINE_REGISTRY[id]
}

export const DEFAULT_ENGINE_ID: RegisteredEngineId = 'mermaid'
