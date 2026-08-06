import type { EngineAdapter, EngineId } from '@/components/draw/engines/types'
import { mermaidAdapter } from '@/components/draw/engines/mermaid'
import { excalidrawAdapter } from '@/components/draw/engines/excalidraw'
import { graphvizAdapter } from '@/components/draw/engines/graphviz'
import { d2Adapter } from '@/components/draw/engines/d2'
import { drawioAdapter } from '@/components/draw/engines/drawio'
import { plantumlAdapter } from '@/components/draw/engines/plantuml'
import { markmapAdapter } from '@/components/draw/engines/markmap'

/**
 * 7 引擎注册表。Phase 1: Mermaid + Excalidraw。Phase 2: + Graphviz + D2 + Draw.io。
 * Phase 3: + PlantUML（服务端渲染走 /api/draw/render 代理到 plantuml-server :8180）。
 * Phase 5: + Markmap（客户端渲染，把 Markdown 渲染成思维导图，离屏 SVG 序列化）。
 * 顺序即 EngineSelector 显示顺序。
 */
export const ENGINE_REGISTRY = {
    mermaid: mermaidAdapter,
    plantuml: plantumlAdapter,
    graphviz: graphvizAdapter,
    d2: d2Adapter,
    markmap: markmapAdapter,
    excalidraw: excalidrawAdapter,
    drawio: drawioAdapter,
} as const satisfies Partial<Record<EngineId, EngineAdapter>>

export type RegisteredEngineId = keyof typeof ENGINE_REGISTRY

export const REGISTERED_ENGINE_IDS = Object.keys(ENGINE_REGISTRY) as RegisteredEngineId[]

export function getEngine(id: RegisteredEngineId): EngineAdapter {
    return ENGINE_REGISTRY[id]
}

export const DEFAULT_ENGINE_ID: RegisteredEngineId = 'mermaid'
