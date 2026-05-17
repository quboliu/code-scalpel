'use client'

import { useMemo, useState } from 'react'
import { AIChat } from './components/AIChat'
import { CodeEditorPanel } from './components/CodeEditorPanel'
import { EngineSelector } from './components/EngineSelector'
import { PreviewPanel } from './components/PreviewPanel'
import { useEngine } from './hooks/useEngine'
import { DEFAULT_ENGINE_ID, type RegisteredEngineId } from './lib/engines/registry'

export default function DrawV2Page() {
    const [engineId, setEngineId] = useState<RegisteredEngineId>(DEFAULT_ENGINE_ID)
    const { adapter, source, setSource, handleCanvasChange, canvasApiRef } = useEngine(engineId)

    // canvas 型：deserialize 出来的 initial data，仅首次 mount 用
    const initialCanvasData = useMemo(() => {
        if (adapter.kind !== 'canvas' || !adapter.deserialize) return undefined
        return adapter.deserialize(source)
        // 故意只在 engineId 变化时重算 —— 后续 source 更新通过 apiRef.updateFromSource 推进
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [engineId])

    const Canvas = adapter.CanvasComponent

    return (
        <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-background text-foreground">
            {/* Top bar */}
            <div className="flex items-center gap-3 border-b border-border px-3 py-2">
                <EngineSelector value={engineId} onChange={setEngineId} />
                <div className="ml-auto text-xs text-muted-foreground">
                    /draw V2 · {adapter.name} · {adapter.kind}
                </div>
            </div>

            {/* Three columns */}
            <div className="flex flex-1 min-h-0">
                {/* Left: source editor */}
                <div className="w-[30%] min-w-[280px] border-r border-border">
                    <CodeEditorPanel
                        value={source}
                        language={adapter.monacoLanguage}
                        onChange={setSource}
                    />
                </div>

                {/* Middle: preview or canvas */}
                <div className="flex-1 min-w-0 border-r border-border">
                    {adapter.kind === 'canvas' && Canvas ? (
                        // key={engineId} 强制切引擎时 unmount + remount，确保 initialData 生效
                        <Canvas
                            key={engineId}
                            initialData={initialCanvasData}
                            onChange={handleCanvasChange}
                            apiRef={canvasApiRef}
                        />
                    ) : (
                        <PreviewPanel adapter={adapter} source={source} />
                    )}
                </div>

                {/* Right: AI chat */}
                <div className="w-[30%] min-w-[280px]">
                    <AIChat engine={engineId} source={source} onSourceChange={setSource} />
                </div>
            </div>
        </div>
    )
}
