'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { CanvasImperativeApi, EngineAdapter } from '../lib/engines/types'
import { ENGINE_REGISTRY, type RegisteredEngineId } from '../lib/engines/registry'

/**
 * 源码作为 Single Source of Truth 的核心 hook。
 *
 * 数据流（见 03-design.md §七）：
 *   A) Monaco 编辑      → setSource(text)
 *   B) 画布拖动/编辑    → handleCanvasChange(data) → adapter.serialize → setSource
 *   C) AI 全量生成      → setSource(clean)
 *   D) AI 增量改动      → setSource(clean)
 *
 * 副作用：
 *   1) 渲染：source 变化 → 调用方自行 adapter.renderClient(source)
 *   2) 画布回灌（仅 canvas 型，且非画布自己引起的变化）：
 *      canvasApiRef.current.updateFromSource(source)
 *      关键防环路：lastSourceFromCanvasRef 记录"画布自己刚序列化产生的 source"，下次 source effect 命中就跳过。
 */
export function useEngine(engineId: RegisteredEngineId) {
    const adapter: EngineAdapter = ENGINE_REGISTRY[engineId]
    const [source, setSourceInternal] = useState(adapter.defaultSource)
    const canvasApiRef = useRef<CanvasImperativeApi | null>(null)
    const lastSourceFromCanvasRef = useRef<string>('')

    // 切引擎时重置 source 为该引擎的 defaultSource
    useEffect(() => {
        setSourceInternal(adapter.defaultSource)
        lastSourceFromCanvasRef.current = ''
    }, [adapter])

    // source → 画布同步（仅 canvas 型 + 非自身触发）
    useEffect(() => {
        if (adapter.kind !== 'canvas') return
        if (source === lastSourceFromCanvasRef.current) return
        canvasApiRef.current?.updateFromSource(source)
    }, [source, adapter])

    const setSource = useCallback((next: string) => {
        setSourceInternal(next)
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
        adapter,
        source,
        setSource,
        handleCanvasChange,
        canvasApiRef,
    }
}
