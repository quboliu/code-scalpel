'use client'

import { useEffect, useMemo, useState } from 'react'
import { Columns2, Eye, FileCode2, Maximize, Minus, Plus, RotateCcw } from 'lucide-react'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { DiagramLibrary } from '@/app/(dashboard)/workbench/draw/components/DiagramLibrary'
import { EngineSelector } from '@/app/(dashboard)/workbench/draw/components/EngineSelector'
import { PreviewPanel, type PreviewViewport } from '@/app/(dashboard)/workbench/draw/components/PreviewPanel'
import { CodeEditorPanel } from '@/app/(dashboard)/workbench/draw/components/CodeEditorPanel'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type {
    CanvasImperativeApi,
    EngineAdapter,
} from '@/app/(dashboard)/workbench/draw/lib/engines/types'
import type { RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'

/** 三态视图模式（仅 code 引擎）：渲染图 / DSL 源码 / 左源码右渲染分屏。 */
export type DrawViewMode = 'preview' | 'source' | 'split'

type Props = {
    engineId: RegisteredEngineId
    adapter: EngineAdapter
    source: string
    onSourceChange: (next: string) => void
    onEngineChange: (next: RegisteredEngineId) => void
    onInsertTemplate: (engine: RegisteredEngineId, code: string) => void
    onCanvasChange: (data: unknown) => void
    canvasApiRef: React.MutableRefObject<CanvasImperativeApi | null>
    /** 三态视图模式（仅 code 引擎生效）。 */
    viewMode: DrawViewMode
    onViewModeChange: (mode: DrawViewMode) => void
}

/**
 * 左主区 Canvas 区。
 *
 * 顶 toolbar：EngineSelector + DiagramLibrary（左）+ 三态切换条 + 缩放控制（右）
 * 中央：按引擎类型 / viewMode 分发
 *   - canvas 引擎：交互式 Canvas（忽略 viewMode，无切换条）
 *   - code 引擎：preview→PreviewPanel / source→CodeEditorPanel / split→左源码右渲染
 * 底栏：操作提示
 *
 * 源码不再走右下角浮窗（code 引擎），收进本区的三态切换条。
 */

const VIEW_TABS: Array<{ key: DrawViewMode; labelKey: string; icon: typeof Eye }> = [
    { key: 'preview', labelKey: 'workbench.draw.view.preview', icon: Eye },
    { key: 'source', labelKey: 'workbench.draw.view.source', icon: FileCode2 },
    { key: 'split', labelKey: 'workbench.draw.view.split', icon: Columns2 },
]

export function CanvasArea(props: Props) {
    const {
        engineId,
        adapter,
        source,
        onSourceChange,
        onEngineChange,
        onInsertTemplate,
        onCanvasChange,
        canvasApiRef,
        viewMode,
        onViewModeChange,
    } = props
    const { t } = useI18n()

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
    const isCanvasEngine = adapter.kind === 'canvas'
    const zoom = Math.round(viewport.scale * 100)
    const setScale = (nextScale: number) => {
        setViewport((v) => ({
            ...v,
            scale: Math.max(0.1, Math.min(6, nextScale)),
        }))
    }

    // 缩放控件仅在有可缩放渲染对象（preview / split）时显示。
    const showZoomControls = !isCanvasEngine && (viewMode === 'preview' || viewMode === 'split')

    const preview = (
        <PreviewPanel
            adapter={adapter}
            source={source}
            viewport={viewport}
            onViewportChange={setViewport}
            fitRequest={fitRequest}
            resetRequest={resetRequest}
        />
    )

    const editor = (
        <CodeEditorPanel
            value={source}
            language={adapter.monacoLanguage}
            onChange={onSourceChange}
            showHeader={false}
        />
    )

    return (
        <div className="flex h-full min-w-0 flex-col bg-white">
            <div className="flex h-14 items-center gap-3 border-b border-black/[0.08] bg-white px-4">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                    <EngineSelector value={engineId} onChange={onEngineChange} />
                    <DiagramLibrary onInsert={onInsertTemplate} currentEngine={engineId} />
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {!isCanvasEngine ? (
                        <div
                            role="tablist"
                            aria-label={t('workbench.draw.view.label')}
                            className="inline-flex overflow-hidden rounded-full border border-black/[0.08] bg-white p-0.5 text-xs"
                        >
                            {VIEW_TABS.map(({ key, labelKey, icon: Icon }) => (
                                <button
                                    key={key}
                                    type="button"
                                    role="tab"
                                    aria-selected={key === viewMode}
                                    onClick={() => onViewModeChange(key)}
                                    className={cn(
                                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition-colors',
                                        key === viewMode
                                            ? 'bg-primary text-primary-foreground'
                                            : 'bg-white text-neutral-500 hover:bg-neutral-50 hover:text-neutral-950',
                                    )}
                                >
                                    <Icon className="h-3.5 w-3.5" />
                                    {t(labelKey)}
                                </button>
                            ))}
                        </div>
                    ) : null}
                    {isCanvasEngine ? (
                        <span
                            className="text-[11px] text-neutral-500"
                            title="Canvas 类引擎使用画布内自带缩放（拖动 / 滚轮）"
                        >
                            画布内缩放
                        </span>
                    ) : null}
                    {showZoomControls ? (
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                aria-label="缩小"
                                onClick={() => setScale(viewport.scale / 1.2)}
                                className="rounded-full p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
                            >
                                <Minus size={15} />
                            </button>
                            <span className="min-w-[3.25rem] text-center text-sm tabular-nums text-neutral-500">
                                {zoom}%
                            </span>
                            <button
                                type="button"
                                aria-label="放大"
                                onClick={() => setScale(viewport.scale * 1.2)}
                                className="rounded-full p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
                            >
                                <Plus size={15} />
                            </button>
                            <button
                                type="button"
                                aria-label="适应画布"
                                onClick={() => setFitRequest((n) => n + 1)}
                                className="rounded-full p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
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
                                className="rounded-full p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
                            >
                                <RotateCcw size={14} />
                            </button>
                        </div>
                    ) : null}
                </div>
            </div>

            <div className="min-h-0 flex-1 bg-neutral-50/60">
                {isCanvasEngine && Canvas ? (
                    <Canvas
                        key={engineId}
                        initialData={initialCanvasData}
                        onChange={onCanvasChange}
                        apiRef={canvasApiRef}
                    />
                ) : viewMode === 'source' ? (
                    <div className="h-full bg-white">{editor}</div>
                ) : viewMode === 'split' ? (
                    <Group orientation="horizontal" defaultLayout={{ 'draw-split-source': 50, 'draw-split-preview': 50 }} className="h-full w-full">
                        <Panel id="draw-split-source" className="min-w-0 overflow-hidden bg-background">
                            {editor}
                        </Panel>
                        <Separator className="w-px bg-black/[0.08] data-[separator-active]:bg-primary" />
                        <Panel id="draw-split-preview" className="min-w-0 overflow-hidden">
                            {preview}
                        </Panel>
                    </Group>
                ) : (
                    preview
                )}
            </div>

            <div className="flex h-7 items-center gap-3 border-t border-black/[0.08] bg-white px-4 text-[11px] text-neutral-500">
                <span>{isCanvasEngine ? 'Engine canvas controls' : 'Wheel pan'}</span>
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
