'use client'

import { useMemo, useState } from 'react'
import { Maximize, Minimize, Minus, Plus, RotateCcw } from 'lucide-react'
import { DiagramLibrary } from '@/app/(dashboard)/draw/components/DiagramLibrary'
import { EngineSelector } from '@/app/(dashboard)/draw/components/EngineSelector'
import { ExportMenu } from '@/app/(dashboard)/draw/components/ExportMenu'
import { PreviewPanel } from '@/app/(dashboard)/draw/components/PreviewPanel'
import type {
    CanvasImperativeApi,
    EngineAdapter,
} from '@/app/(dashboard)/draw/lib/engines/types'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/lib/engines/registry'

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

    const [zoom, setZoom] = useState(100)

    const initialCanvasData = useMemo(() => {
        if (adapter.kind !== 'canvas' || !adapter.deserialize) return undefined
        return adapter.deserialize(source)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [engineId])

    const Canvas = adapter.CanvasComponent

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
                                onClick={() => setZoom((z) => Math.max(25, z - 10))}
                                className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <Minus size={15} />
                            </button>
                            <span className="min-w-[3rem] text-center text-sm tabular-nums text-muted-foreground">
                                {zoom}%
                            </span>
                            <button
                                type="button"
                                aria-label="放大"
                                onClick={() => setZoom((z) => Math.min(400, z + 10))}
                                className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <Plus size={15} />
                            </button>
                            <button
                                type="button"
                                aria-label="重置缩放"
                                onClick={() => setZoom(100)}
                                className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <RotateCcw size={14} />
                            </button>
                        </>
                    )}
                    <div className="mx-1 h-5 w-px bg-border/60" />
                    <ExportMenu adapter={adapter} source={source} />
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
                    <PreviewPanel adapter={adapter} source={source} zoom={zoom} />
                )}
            </div>

            <div className="flex h-7 items-center gap-3 border-t border-border/60 bg-background px-4 text-[11px] text-muted-foreground">
                <span>Wheel scroll</span>
                <span className="opacity-40">|</span>
                <span>Ctrl + Wheel zoom</span>
                <span className="opacity-40">|</span>
                <span>Drag to pan</span>
            </div>
        </div>
    )
}
