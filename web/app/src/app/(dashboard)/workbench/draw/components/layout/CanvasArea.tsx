'use client'

import { useEffect, useMemo, useState } from 'react'
import { Maximize, Minus, Plus, RotateCcw } from 'lucide-react'
import { DiagramLibrary } from '@/app/(dashboard)/workbench/draw/components/DiagramLibrary'
import { EngineSelector } from '@/app/(dashboard)/workbench/draw/components/EngineSelector'
import { PreviewPanel, type PreviewViewport } from '@/app/(dashboard)/workbench/draw/components/PreviewPanel'
import type {
    CanvasImperativeApi,
    EngineAdapter,
} from '@/app/(dashboard)/workbench/draw/lib/engines/types'
import type { RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'

type Props = {
    engineId: RegisteredEngineId
    adapter: EngineAdapter
    source: string
    onSourceChange: (next: string) => void
    onEngineChange: (next: RegisteredEngineId) => void
    onInsertTemplate: (engine: RegisteredEngineId, code: string) => void
    onCanvasChange: (data: unknown) => void
    canvasApiRef: React.MutableRefObject<CanvasImperativeApi | null>
}

/**
 * 右栏 Canvas 区 —— 视觉对齐 ai-draw-nexus 编辑器右栏。
 *
 * 顶 toolbar：EngineSelector + DiagramLibrary（左）+ 缩放控制 + Export（右）
 * 中央：Canvas / Preview
 * 底栏：操作提示 `Wheel scroll | Ctrl+Wheel zoom | Drag to pan`
 *
 * 源码编辑挪到 TopToolbar 的 Source 按钮触发的 FloatingSourcePanel 浮窗，
 * 这里不再有 Monaco 常驻视图。
 */
export function CanvasArea(props: Props) {
    const {
        engineId,
        adapter,
        source,
        onEngineChange,
        onInsertTemplate,
        onCanvasChange,
        canvasApiRef,
    } = props

    const [viewport, setViewport] = useState<PreviewViewport>({ scale: 1, x: 0, y: 0 })
    const [fitRequest, setFitRequest] = useState(0)
    const [resetRequest, setResetRequest] = useState(0)

    useEffect(() => {
        setViewport({ scale: 1, x: 0, y: 0 })
        setFitRequest((n) => n + 1)
    }, [engineId])

    const initialCanvasData = useMemo(() => {
        if (adapter.kind !== 'canvas' || !adapter.deserialize) return undefined
        return adapter.deserialize(source)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [engineId])

    const Canvas = adapter.CanvasComponent
    const zoom = Math.round(viewport.scale * 100)
    const setScale = (nextScale: number) => {
        setViewport((v) => ({
            ...v,
            scale: Math.max(0.1, Math.min(6, nextScale)),
        }))
    }

    return (
        <div className="flex h-full min-w-0 flex-col bg-background">
            <div className="flex h-14 items-center gap-3 border-b border-border/60 bg-background px-4">
                <EngineSelector value={engineId} onChange={onEngineChange} />
                <DiagramLibrary onInsert={onInsertTemplate} currentEngine={engineId} />
                <div className="ml-auto flex items-center gap-1">
                    {adapter.kind === 'canvas' ? (
                        <span
                            className="mr-2 text-[11px] text-muted-foreground/70"
                            title="Canvas 类引擎使用画布内自带缩放（拖动 / 滚轮）"
                        >
                            画布内缩放
                        </span>
                    ) : (
                        <>
                            <button
                                type="button"
                                aria-label="缩小"
                                onClick={() => setScale(viewport.scale / 1.2)}
                                className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <Minus size={15} />
                            </button>
                            <span className="min-w-[3.25rem] text-center text-sm tabular-nums text-muted-foreground">
                                {zoom}%
                            </span>
                            <button
                                type="button"
                                aria-label="放大"
                                onClick={() => setScale(viewport.scale * 1.2)}
                                className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <Plus size={15} />
                            </button>
                            <button
                                type="button"
                                aria-label="适应画布"
                                onClick={() => setFitRequest((n) => n + 1)}
                                className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <Maximize size={14} />
                            </button>
                            <button
                                type="button"
                                aria-label="重置缩放"
                                onClick={() => {
                                    setViewport({ scale: 1, x: 0, y: 0 })
                                    setResetRequest((n) => n + 1)
                                }}
                                className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <RotateCcw size={14} />
                            </button>
                        </>
                    )}
                </div>
            </div>

            <div className="min-h-0 flex-1 bg-muted/20">
                {adapter.kind === 'canvas' && Canvas ? (
                    <Canvas
                        key={engineId}
                        initialData={initialCanvasData}
                        onChange={onCanvasChange}
                        apiRef={canvasApiRef}
                    />
                ) : (
                    <PreviewPanel
                        adapter={adapter}
                        source={source}
                        viewport={viewport}
                        onViewportChange={setViewport}
                        fitRequest={fitRequest}
                        resetRequest={resetRequest}
                    />
                )}
            </div>

            <div className="flex h-7 items-center gap-3 border-t border-border/60 bg-background px-4 text-[11px] text-muted-foreground">
                <span>{adapter.kind === 'canvas' ? 'Engine canvas controls' : 'Wheel pan'}</span>
                <span className="opacity-40">|</span>
                <span>Ctrl + Wheel zoom</span>
                <span className="opacity-40">|</span>
                <span>Drag to pan</span>
                {adapter.kind === 'code' ? (
                    <>
                        <span className="opacity-40">|</span>
                        <span>Double-click fit</span>
                    </>
                ) : null}
            </div>
        </div>
    )
}
