import type { EngineAdapter, EngineId } from './types'
import { mermaidAdapter } from './mermaid'
import { excalidrawAdapter } from './excalidraw'
import { graphvizAdapter } from './graphviz'
import { d2Adapter } from './d2'
import { drawioAdapter } from './drawio'
import { plantumlAdapter } from './plantuml'

/**
 * 6 引擎注册表。Phase 1: Mermaid + Excalidraw。Phase 2: + Graphviz + D2 + Draw.io。
 * Phase 3: + PlantUML（服务端渲染走 /api/draw/render 代理到 plantuml-server :8180）。
 * 顺序即 EngineSelector 显示顺序。
 */
export const ENGINE_REGISTRY = {
    mermaid: mermaidAdapter,
    plantuml: plantumlAdapter,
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
