'use client'

import { useCallback } from 'react'
import { useDrawProject } from '@/app/(dashboard)/draw/_v3/_internal/hooks/useDrawProject'
import { useEngine } from '@/app/(dashboard)/draw/_v3/_internal/hooks/useEngine'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/_v3/_internal/lib/engines/registry'
import { CenterPanel } from './components/layout/CenterPanel'
import { LeftPanel } from './components/layout/LeftPanel'
import { ResizableShell } from './components/layout/ResizableShell'
import { RightPanel } from './components/layout/RightPanel'
import { TopToolbar } from './components/layout/TopToolbar'
import { useLayoutPersistence } from './hooks/useLayoutPersistence'

/**
 * Draw V3 顶层页面。
 *
 * 职责：
 *   - 编排 useEngine / useDrawProject / useLayoutPersistence
 *   - 把状态向下注入 TopToolbar / 三栏组件
 *   - 不持有任何 DOM —— 所有可见 UI 都在子组件里
 *
 * 引擎层（hooks + engines + canvas components）整体复用 V2，V3 只换 shell。
 */
export default function DrawV3Page() {
    const {
        engineId,
        adapter,
        source,
        setSource,
        setEngine,
        loadProject,
        handleCanvasChange,
        canvasApiRef,
    } = useEngine()

    const project = useDrawProject({
        source,
        engine: engineId,
        onActiveProjectLoad: (p) => {
            loadProject(p.engine as RegisteredEngineId, p.source)
        },
    })

    const { state, toggleCollapsed, toggleFullscreen, setTheme } = useLayoutPersistence()

    const handleInsertTemplate = useCallback(
        (target: RegisteredEngineId, code: string) => {
            if (target !== engineId) {
                setEngine(target)
                // setSource 与 setEngine 同 tick，让 React 在 effect 阶段合并
                setTimeout(() => setSource(code), 0)
            } else {
                setSource(code)
            }
        },
        [engineId, setEngine, setSource],
    )

    return (
        <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-background text-foreground">
            <TopToolbar
                state={state}
                onToggleLeft={() => toggleCollapsed('left')}
                onToggleRight={() => toggleCollapsed('right')}
                onToggleFullscreen={toggleFullscreen}
                onSetTheme={setTheme}
                engineLabel={`${adapter.name} · ${adapter.kind}`}
            />
            <ResizableShell
                state={state}
                left={
                    <LeftPanel
                        currentEngine={engineId}
                        currentSource={source}
                        project={project}
                        onInsertTemplate={handleInsertTemplate}
                    />
                }
                center={
                    <CenterPanel
                        engineId={engineId}
                        adapter={adapter}
                        source={source}
                        onSourceChange={setSource}
                        onEngineChange={setEngine}
                        onInsertTemplate={handleInsertTemplate}
                        onCanvasChange={handleCanvasChange}
                        canvasApiRef={canvasApiRef}
                        codeCollapsed={state.collapsed.code}
                        onToggleCode={() => toggleCollapsed('code')}
                    />
                }
                right={
                    <RightPanel
                        engineId={engineId}
                        source={source}
                        onSourceChange={setSource}
                        activeProjectId={project.activeId}
                    />
                }
            />
        </div>
    )
}
