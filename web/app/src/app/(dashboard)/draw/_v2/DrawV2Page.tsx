'use client'

import { useMemo } from 'react'
import { AIChat } from './components/AIChat'
import { CodeEditorPanel } from './components/CodeEditorPanel'
import { DiagramLibrary } from './components/DiagramLibrary'
import { EngineSelector } from './components/EngineSelector'
import { ExportMenu } from './components/ExportMenu'
import { PreviewPanel } from './components/PreviewPanel'
import { ProjectSidebar } from './components/ProjectSidebar'
import { useDrawProject } from './hooks/useDrawProject'
import { useEngine } from './hooks/useEngine'
import { type RegisteredEngineId } from './lib/engines/registry'

export default function DrawV2Page() {
    const { engineId, adapter, source, setSource, setEngine, loadProject, handleCanvasChange, canvasApiRef } =
        useEngine()

    const project = useDrawProject({
        source,
        engine: engineId,
        onActiveProjectLoad: (p) => {
            loadProject(p.engine as RegisteredEngineId, p.source)
        },
    })

    // canvas 型：deserialize 出来的 initial data，仅首次 mount 用
    const initialCanvasData = useMemo(() => {
        if (adapter.kind !== 'canvas' || !adapter.deserialize) return undefined
        return adapter.deserialize(source)
        // 故意只在 engineId 变化时重算 —— 后续 source 更新通过 apiRef.updateFromSource 推进
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [engineId])

    const Canvas = adapter.CanvasComponent

    function handleInsertTemplate(targetEngine: RegisteredEngineId, code: string) {
        if (targetEngine !== engineId) {
            setEngine(targetEngine)
            // 切完引擎后 source 是新引擎的 defaultSource，紧接着覆盖为模板
            // setSource 是同 tick 内的，React 会合并 effect
            setTimeout(() => setSource(code), 0)
        } else {
            setSource(code)
        }
    }

    return (
        <div className="flex h-[calc(100vh-3.5rem)] bg-background text-foreground">
            {/* Far-left: project sidebar */}
            <div className="w-[220px] flex-shrink-0 border-r border-border">
                <ProjectSidebar
                    projects={project.projects}
                    activeId={project.activeId}
                    currentEngine={engineId}
                    currentSource={source}
                    onSelect={project.select}
                    onCreate={project.create}
                    onDelete={project.remove}
                    onRename={project.rename}
                />
            </div>

            {/* Right: top bar + 3 columns */}
            <div className="flex flex-1 flex-col min-w-0">
                {/* Top bar */}
                <div className="flex items-center gap-3 border-b border-border px-3 py-2">
                    <EngineSelector value={engineId} onChange={setEngine} />
                    <DiagramLibrary onInsert={handleInsertTemplate} currentEngine={engineId} />
                    <div className="ml-auto flex items-center gap-2">
                        <ExportMenu adapter={adapter} source={source} />
                        <div className="text-xs text-muted-foreground">
                            /draw V2 · {adapter.name} · {adapter.kind}
                        </div>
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
                    <div className="w-[28%] min-w-[280px]">
                        <AIChat engine={engineId} source={source} onSourceChange={setSource} />
                    </div>
                </div>
            </div>
        </div>
    )
}
