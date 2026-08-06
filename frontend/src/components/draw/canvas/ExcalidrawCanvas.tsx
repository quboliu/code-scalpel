'use client'

// Excalidraw 0.18 把 stylesheet 拆成独立 export entry（`./index.css`），
// 默认 dynamic import('@excalidraw/excalidraw') 只拉 JS，不会自动注入 CSS。
// 不加这行 → `.ToolIcon__icon`/`.ToolIcon__icon svg` 没有 width/height
// 约束（CSS 里写的是 `width: var(--default-button-size)` / `1.5rem`），
// SVG 退回 intrinsic size，再被外层 flex 拉成 588×588 巨型工具图标，
// Stack 高度算成 7647。导入这份 CSS 即可消除症状。
import '@excalidraw/excalidraw/index.css'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { CanvasComponentProps, CanvasImperativeApi } from '@/components/draw/engines/types'
import { serializeExcalidraw, deserializeExcalidraw, toExcalidrawSkeleton } from '@/components/draw/engines/excalidraw-serde'

type ExcalidrawApi = {
    updateScene: (data: { elements: unknown[]; appState?: Record<string, unknown> }) => void
    getSceneElements: () => unknown[]
}

type ConvertFn = (skeleton: unknown[], opts?: { regenerateIds?: boolean }) => unknown[]
type RestoreFn = (elements: unknown[], appState: unknown, localElements?: unknown) => unknown[]

/**
 * 把一份 elements 规整成 Excalidraw updateScene 可直接消费的完整元素。
 * updateScene 不像 initialData 那样内部会 restore —— 外部/Agent 元素必须先补全，
 * 否则缺 seed/version 等字段会导致画布渲染不出（task 202605200237）。
 *  - 已是完整元素（含 versionNonce）→ restoreElements 兜底填缺
 *  - Agent / 骨架元素 → convertToExcalidrawElements（处理 label / 箭头绑定 / seed 等）
 */
function normalizeElements(elements: unknown[], convertFn: ConvertFn | null, restoreFn: RestoreFn | null): unknown[] {
    if (elements.length === 0) return []
    const allFull = elements.every(
        (el) => !!el && typeof el === 'object' && (el as Record<string, unknown>).versionNonce !== undefined,
    )
    if (!allFull && convertFn) {
        try {
            return convertFn(toExcalidrawSkeleton(elements), { regenerateIds: false })
        } catch {
            // 落到 restore 兜底
        }
    }
    return restoreFn ? restoreFn(elements, null) : elements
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
    const convertRef = useRef<ConvertFn | null>(null)
    const restoreRef = useRef<RestoreFn | null>(null)

    useEffect(() => {
        let cancelled = false
        import('@excalidraw/excalidraw')
            .then((mod) => {
                if (cancelled) return
                const m = mod as unknown as Record<string, unknown>
                convertRef.current = (m.convertToExcalidrawElements as ConvertFn) ?? null
                restoreRef.current = (m.restoreElements as RestoreFn) ?? null
                setComp(() => mod.Excalidraw as unknown as React.ComponentType<Record<string, unknown>>)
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
                // deserializeExcalidraw 永不返回 null：畸形 JSON 会被容错修复，
                // 彻底失败也降级为空场景，不会让画布白屏报错（task 202605200255）。
                const data = deserializeExcalidraw(source)
                lastAppliedSourceRef.current = source
                apiInstanceRef.current?.updateScene({
                    elements: normalizeElements(data.elements as unknown[], convertRef.current, restoreRef.current),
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
    // 用 ResizeObserver 等容器拿到非零 size 才 mount Excalidraw —— Excalidraw 内部
    // Stack/ToolIcon 在初始 mount 时 query 父尺寸，如果还是 0，会 cache 爆炸值
    // （Stack height = 7647，SVG icon 按比例 588×588）。等 size 稳定再挂载。
    return <DelayedExcalidraw Comp={Comp} initial={initial} onChange={handleChange} apiInstanceRef={apiInstanceRef} />
}

function DelayedExcalidraw({
    Comp,
    initial,
    onChange,
    apiInstanceRef,
}: {
    Comp: React.ComponentType<Record<string, unknown>>
    initial: { elements?: unknown[]; appState?: Record<string, unknown> } | undefined
    onChange: (elements: readonly unknown[], appState: Record<string, unknown>) => void
    apiInstanceRef: React.MutableRefObject<ExcalidrawApi | null>
}) {
    // 单一 ResizeObserver：拿到 px 尺寸后给 Excalidraw 父一个 explicit px
    // width/height（而不是 100% / flex）。Excalidraw 内部 JS 测父尺寸算
    // Stack/ToolIcon layout，父是 flex item 时会拿到 NaN 或抖动值，cache
    // 出 588px 巨型工具图标。给 px 它就稳定。
    const containerRef = useRef<HTMLDivElement | null>(null)
    const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 })

    useEffect(() => {
        const el = containerRef.current
        if (!el) return
        const update = () => {
            const r = el.getBoundingClientRect()
            setSize({ w: Math.round(r.width), h: Math.round(r.height) })
        }
        update()
        const ro = new ResizeObserver(update)
        ro.observe(el)
        return () => ro.disconnect()
    }, [])

    const ready = size.w > 50 && size.h > 50

    // key 锁定到具体 px 尺寸：当父容器 size 变化（最常见：用户拖动分割线 / 关闭 Source 浮窗）
    // 时强制 Excalidraw 卸载重挂，让它用最新尺寸初始化 layout —— 避免它 cache 出 588px
    // 巨型工具图标。debounce-key 用 100px 粒度，避免每像素都 remount 闪烁。
    const keyW = Math.round(size.w / 100) * 100
    const keyH = Math.round(size.h / 100) * 100

    return (
        <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-background">
            {ready ? (
                <div style={{ width: size.w, height: size.h, position: 'relative' }}>
                    <Comp
                        key={`exc-${keyW}-${keyH}`}
                        initialData={initial ? { elements: initial.elements ?? [], appState: initial.appState ?? {} } : undefined}
                        excalidrawAPI={(api: ExcalidrawApi) => {
                            apiInstanceRef.current = api
                        }}
                        onChange={onChange}
                        theme="light"
                    />
                </div>
            ) : (
                <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                    Preparing canvas...
                </div>
            )}
        </div>
    )
}

// 把 serialize 用同一模块导出便于 adapter 复用
export { serializeExcalidraw, deserializeExcalidraw }
