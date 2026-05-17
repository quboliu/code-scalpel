import type { EngineAdapter, EngineId } from './types'
import { mermaidAdapter } from './mermaid'
import { excalidrawAdapter } from './excalidraw'

/**
 * 6 引擎注册表。Phase 1 仅注册 Mermaid + Excalidraw；其余在 Phase 2/3 加入。
 * 顺序即 EngineSelector 显示顺序。
 */
export const ENGINE_REGISTRY = {
    mermaid: mermaidAdapter,
    excalidraw: excalidrawAdapter,
} as const satisfies Partial<Record<EngineId, EngineAdapter>>

export type RegisteredEngineId = keyof typeof ENGINE_REGISTRY

export const REGISTERED_ENGINE_IDS = Object.keys(ENGINE_REGISTRY) as RegisteredEngineId[]

export function getEngine(id: RegisteredEngineId): EngineAdapter {
    return ENGINE_REGISTRY[id]
}

export const DEFAULT_ENGINE_ID: RegisteredEngineId = 'mermaid'
