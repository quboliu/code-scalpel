'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CanvasImperativeApi, EngineAdapter } from '../lib/engines/types'
import { DEFAULT_ENGINE_ID, ENGINE_REGISTRY, type RegisteredEngineId } from '../lib/engines/registry'

/**
 * 源码作为 Single Source of Truth 的核心 hook。
 *
 * Phase 4 refactor：engineId 从外层 state 收回 hook 内，新增 setEngine / loadProject
 * 两个原子操作，避免「先 setEngineId → 默认 source 覆盖项目 source」竞态。
 *
 * 数据流（见 03-design.md §七）：
 *   A) Monaco 编辑      → setSource(text)
 *   B) 画布拖动/编辑    → handleCanvasChange(data) → adapter.serialize → setSource
 *   C) AI 全量生成      → setSource(clean)
 *   D) AI 增量改动      → setSource(clean)
 *   E) 切引擎 (UI)      → setEngine(id) (重置 source 为 defaultSource)
 *   F) 加载项目         → loadProject(id, source) (原子设 engine + source)
 *
 * 副作用：
 *   1) 渲染：source 变化 → 调用方自行 adapter.renderClient(source)
 *   2) 画布回灌（仅 canvas 型，且非画布自己引起的变化）：
 *      canvasApiRef.current.updateFromSource(source)
 *      关键防环路：lastSourceFromCanvasRef 记录"画布自己刚序列化产生的 source"。
 */
export function useEngine(initialEngineId: RegisteredEngineId = DEFAULT_ENGINE_ID) {
    const [engineId, setEngineIdInternal] = useState<RegisteredEngineId>(initialEngineId)
    const adapter: EngineAdapter = ENGINE_REGISTRY[engineId]
    const [source, setSourceInternal] = useState<string>(adapter.defaultSource)
    const canvasApiRef = useRef<CanvasImperativeApi | null>(null)
    const lastSourceFromCanvasRef = useRef<string>('')

    // source → 画布同步（仅 canvas 型 + 非自身触发）
    useEffect(() => {
        if (adapter.kind !== 'canvas') return
        if (source === lastSourceFromCanvasRef.current) return
        canvasApiRef.current?.updateFromSource(source)
    }, [source, adapter])

    const setSource = useCallback((next: string) => {
        setSourceInternal(next)
    }, [])

    /** 用户从 EngineSelector 切引擎：重置 source 为新引擎的 defaultSource */
    const setEngine = useCallback((next: RegisteredEngineId) => {
        if (next === engineId) return
        const nextAdapter = ENGINE_REGISTRY[next]
        setEngineIdInternal(next)
        lastSourceFromCanvasRef.current = ''
        setSourceInternal(nextAdapter.defaultSource)
    }, [engineId])

    /** 加载项目：原子设 engine + source，防止竞态 */
    const loadProject = useCallback((engine: RegisteredEngineId, projectSource: string) => {
        setEngineIdInternal(engine)
        lastSourceFromCanvasRef.current = ''
        setSourceInternal(projectSource)
    }, [])

    // 画布 → source
    const handleCanvasChange = useCallback(
        (data: unknown) => {
            if (!adapter.serialize) return
            const next = adapter.serialize(data)
            if (next === lastSourceFromCanvasRef.current) return
            lastSourceFromCanvasRef.current = next
            setSourceInternal((prev) => (prev === next ? prev : next))
        },
        [adapter],
    )

    return {
        engineId,
        adapter,
        source,
        setSource,
        setEngine,
        loadProject,
        handleCanvasChange,
        canvasApiRef,
    }
}
