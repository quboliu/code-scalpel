'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { CanvasComponentProps, CanvasImperativeApi } from '../../lib/engines/types'
import { serializeExcalidraw, deserializeExcalidraw } from '../../lib/engines/excalidraw-serde'

type ExcalidrawApi = {
    updateScene: (data: { elements: unknown[]; appState?: Record<string, unknown> }) => void
    getSceneElements: () => unknown[]
}

/** 双向绑定的 Excalidraw 包装。
 *
 * - props.initialData：从 source 反序列化得到，仅首次 mount 用
 * - props.onChange(data)：Excalidraw 原生 onChange 透传（data = { elements, appState }）
 * - props.apiRef.current.updateFromSource(source)：父层在 source 变化时调用，
 *   走 excalidrawAPI.updateScene 把新场景灌进画布
 */
export function ExcalidrawCanvas({ initialData, onChange, apiRef }: CanvasComponentProps) {
    const [Comp, setComp] = useState<React.ComponentType<Record<string, unknown>> | null>(null)
    const [loadError, setLoadError] = useState<string | null>(null)
    const apiInstanceRef = useRef<ExcalidrawApi | null>(null)
    const lastAppliedSourceRef = useRef<string>('')

    useEffect(() => {
        let cancelled = false
        import('@excalidraw/excalidraw')
            .then((mod) => {
                if (!cancelled) setComp(() => mod.Excalidraw as unknown as React.ComponentType<Record<string, unknown>>)
            })
            .catch((err) => {
                if (!cancelled) setLoadError(String(err))
            })
        return () => {
            cancelled = true
        }
    }, [])

    // 把 imperative API 挂到父层的 ref 上
    useEffect(() => {
        if (!apiRef) return
        const api: CanvasImperativeApi = {
            updateFromSource: (source: string) => {
                if (source === lastAppliedSourceRef.current) return
                const data = deserializeExcalidraw(source)
                if (!data) return
                lastAppliedSourceRef.current = source
                apiInstanceRef.current?.updateScene({
                    elements: data.elements as unknown[],
                    appState: data.appState ?? {},
                })
            },
        }
        apiRef.current = api
        return () => {
            apiRef.current = null
        }
    }, [apiRef])

    const handleChange = useCallback(
        (elements: readonly unknown[], appState: Record<string, unknown>) => {
            onChange({ elements, appState })
        },
        [onChange],
    )

    if (loadError) {
        return (
            <div className="flex h-full items-center justify-center p-4">
                <pre className="text-xs text-destructive">Excalidraw load error: {loadError}</pre>
            </div>
        )
    }
    if (!Comp) {
        return (
            <div className="flex h-full items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
            </div>
        )
    }

    // initialData 是给 Excalidraw 用的，必须只在首次有效
    const initial = initialData as { elements?: unknown[]; appState?: Record<string, unknown> } | undefined

    // Excalidraw 强依赖父容器有可量度的 height（内部用 ResizeObserver）；
    // flex 链路里若任一层只有 h-full 没有 explicit / min-h-0，Excalidraw 会拿到 0 高度
    // → 只显示「To move canvas, hold mouse wheel...」hint 而看不到画布。
    // 用 absolute fill 把它从父 flex 高度计算里拽出来，强制贴满包裹容器。
    return (
        <div className="relative h-full w-full">
            <div className="absolute inset-0">
                <Comp
                    initialData={initial ? { elements: initial.elements ?? [], appState: initial.appState ?? {} } : undefined}
                    excalidrawAPI={(api: ExcalidrawApi) => {
                        apiInstanceRef.current = api
                    }}
                    onChange={handleChange}
                    theme="light"
                />
            </div>
        </div>
    )
}

// 把 serialize 用同一模块导出便于 adapter 复用
export { serializeExcalidraw, deserializeExcalidraw }
