'use client'

import { useMemo } from 'react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { CodeEditorPanel } from '@/app/(dashboard)/draw/_v3/_internal/components/CodeEditorPanel'
import { DiagramLibrary } from '@/app/(dashboard)/draw/_v3/_internal/components/DiagramLibrary'
import { EngineSelector } from '@/app/(dashboard)/draw/_v3/_internal/components/EngineSelector'
import { ExportMenu } from '@/app/(dashboard)/draw/_v3/_internal/components/ExportMenu'
import { PreviewPanel } from '@/app/(dashboard)/draw/_v3/_internal/components/PreviewPanel'
import type { EngineAdapter, CanvasImperativeApi } from '@/app/(dashboard)/draw/_v3/_internal/lib/engines/types'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/_v3/_internal/lib/engines/registry'
import { DEFAULT_CENTER_SIZES } from '../../lib/layout-defaults'

type Props = {
    engineId: RegisteredEngineId
    adapter: EngineAdapter
    source: string
    onSourceChange: (next: string) => void
    onEngineChange: (next: RegisteredEngineId) => void
    onInsertTemplate: (engine: RegisteredEngineId, code: string) => void
    onCanvasChange: (data: unknown) => void
    canvasApiRef: React.MutableRefObject<CanvasImperativeApi | null>
    codeCollapsed: boolean
    onToggleCode: () => void
}

const ID_CANVAS = 'draw-v3-center-canvas'
const ID_CODE = 'draw-v3-center-code'
const DEFAULT_CENTER_LAYOUT = {
    [ID_CANVAS]: DEFAULT_CENTER_SIZES.canvas,
    [ID_CODE]: DEFAULT_CENTER_SIZES.code,
}

/**
 * Draw V3 中栏 —— 顶部 toolbar + 垂直可拖拽（Canvas/Preview 上，Code 下）。
 *
 * 与 V2 三列横排（Code | Canvas | AIChat）的差别：
 *   - V3 把 Code 放到中栏内部的下方，可折叠 / 拖拽，画布始终拿到最大空间
 *   - AIChat 移到右栏（独立 Panel），让中栏纯专注于「源 ↔ 画布」
 *
 * 组件本身复用 V2 既有 EngineSelector / DiagramLibrary / ExportMenu /
 * CodeEditorPanel / PreviewPanel，不重新实现引擎层。
 */
export function CenterPanel(props: Props) {
    const {
        engineId,
        adapter,
        source,
        onSourceChange,
        onEngineChange,
        onInsertTemplate,
        onCanvasChange,
        canvasApiRef,
        codeCollapsed,
        onToggleCode,
    } = props

    const initialCanvasData = useMemo(() => {
        if (adapter.kind !== 'canvas' || !adapter.deserialize) return undefined
        return adapter.deserialize(source)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [engineId])

    const Canvas = adapter.CanvasComponent

    return (
        <div className="flex h-full min-w-0 flex-col bg-background">
            <div className="flex h-10 items-center gap-3 border-b border-border px-3">
                <EngineSelector value={engineId} onChange={onEngineChange} />
                <DiagramLibrary onInsert={onInsertTemplate} currentEngine={engineId} />
                <div className="ml-auto flex items-center gap-2">
                    <ExportMenu adapter={adapter} source={source} />
                    <button
                        type="button"
                        onClick={onToggleCode}
                        className="rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        {codeCollapsed ? '展开源码' : '折叠源码'}
                    </button>
                </div>
            </div>

            <div className="min-h-0 flex-1">
                {codeCollapsed ? (
                    <div className="flex h-full flex-col">
                        <div className="min-h-0 flex-1">
                            {adapter.kind === 'canvas' && Canvas ? (
                                <Canvas
                                    key={engineId}
                                    initialData={initialCanvasData}
                                    onChange={onCanvasChange}
                                    apiRef={canvasApiRef}
                                />
                            ) : (
                                <PreviewPanel adapter={adapter} source={source} />
                            )}
                        </div>
                        <div className="flex h-6 items-center gap-2 border-t border-border bg-muted/30 px-3 text-[11px] text-muted-foreground">
                            <span>源码已折叠</span>
                            <button
                                type="button"
                                onClick={onToggleCode}
                                className="ml-auto rounded px-1.5 py-0.5 hover:bg-muted-foreground/10 hover:text-foreground"
                            >
                                展开
                            </button>
                        </div>
                    </div>
                ) : (
                    <Group
                        orientation="vertical"
                        defaultLayout={DEFAULT_CENTER_LAYOUT}
                        className="h-full w-full"
                    >
                        <Panel id={ID_CANVAS} className="min-h-0 overflow-hidden">
                            {adapter.kind === 'canvas' && Canvas ? (
                                <Canvas
                                    key={engineId}
                                    initialData={initialCanvasData}
                                    onChange={onCanvasChange}
                                    apiRef={canvasApiRef}
                                />
                            ) : (
                                <PreviewPanel adapter={adapter} source={source} />
                            )}
                        </Panel>
                        <Separator className="h-px bg-border data-[separator-active]:bg-primary" />
                        <Panel id={ID_CODE} className="min-h-0 overflow-hidden">
                            <CodeEditorPanel
                                value={source}
                                language={adapter.monacoLanguage}
                                onChange={onSourceChange}
                            />
                        </Panel>
                    </Group>
                )}
            </div>
        </div>
    )
}
