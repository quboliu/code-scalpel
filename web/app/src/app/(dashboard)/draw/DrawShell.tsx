'use client'

import { useCallback, useState } from 'react'
import { useDrawProject } from '@/app/(dashboard)/draw/hooks/useDrawProject'
import { useEngine } from '@/app/(dashboard)/draw/hooks/useEngine'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/lib/engines/registry'
import { CanvasArea } from './components/layout/CanvasArea'
import { FloatingSourcePanel } from './components/layout/FloatingSourcePanel'
import { ResizableShell } from './components/layout/ResizableShell'
import { RightPanel } from './components/layout/RightPanel'
import { TopToolbar } from './components/layout/TopToolbar'
import { useLayoutPersistence } from './hooks/useLayoutPersistence'

/**
 * Draw shell —— 两栏架构（视觉对齐 ai-draw-nexus）。
 *
 * 左栏：AIChat（RightPanel 复用——名字偏旧，但内容已经是 AIChat 组件）
 * 右栏：CanvasArea（顶 toolbar + 中 Canvas + 底 status hint）
 * 浮窗：FloatingSourcePanel（点 TopToolbar 的 Source 按钮触发，右下角浮起）
 *
 * 三 Tab（模板库 / 我的图集 / 项目）将下放到左侧细 dock + slide-over drawer
 * （后续 commit 5 落地）。当前先保证「两栏 + Source 浮窗」主视觉成立。
 */
export default function DrawShell() {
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

    const { state, setTheme } = useLayoutPersistence()
    const [sourceOpen, setSourceOpen] = useState(false)

    const handleInsertTemplate = useCallback(
        (target: RegisteredEngineId, code: string) => {
            if (target !== engineId) {
                setEngine(target)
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
                onSetTheme={setTheme}
                engineId={engineId}
                title={project.activeId ? 'Diagram' : 'Untitled'}
                onSourceClick={() => setSourceOpen((v) => !v)}
                canSave={!!project.activeId}
            />
            <ResizableShell
                left={
                    <RightPanel
                        engineId={engineId}
                        source={source}
                        onSourceChange={setSource}
                        activeProjectId={project.activeId}
                    />
                }
                right={
                    <CanvasArea
                        engineId={engineId}
                        adapter={adapter}
                        source={source}
                        onSourceChange={setSource}
                        onEngineChange={setEngine}
                        onInsertTemplate={handleInsertTemplate}
                        onCanvasChange={handleCanvasChange}
                        canvasApiRef={canvasApiRef}
                    />
                }
            />
            {sourceOpen ? (
                <FloatingSourcePanel
                    engineId={engineId}
                    source={source}
                    onChange={setSource}
                    onClose={() => setSourceOpen(false)}
                />
            ) : null}
        </div>
    )
}
