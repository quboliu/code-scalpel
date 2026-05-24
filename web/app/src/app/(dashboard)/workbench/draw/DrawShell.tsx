'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { useDrawProject } from '@/app/(dashboard)/workbench/draw/hooks/useDrawProject'
import { useEngine } from '@/app/(dashboard)/workbench/draw/hooks/useEngine'
import type { RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'
import { ExportMenu } from './components/ExportMenu'
import { CanvasArea } from './components/layout/CanvasArea'
import { FloatingSourcePanel } from './components/layout/FloatingSourcePanel'
import { ResizableShell } from './components/layout/ResizableShell'
import { RightPanel } from './components/layout/RightPanel'
import { TopToolbar } from './components/layout/TopToolbar'
import { SaveAsDialog } from './components/SaveAsDialog'
import { CodeEditorPanel, preloadCodeEditor } from './components/CodeEditorPanel'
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
    const { t } = useI18n()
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

    const { state, toggleCollapsed, setTheme } = useLayoutPersistence()
    const [sourceOpen, setSourceOpen] = useState(false)
    const [saveAsOpen, setSaveAsOpen] = useState(false)
    const [sourceWarm, setSourceWarm] = useState(false)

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

    /**
     * Activate the #load-diagram=<uuid> hash protocol that DiagramDetailDrawer
     * has been emitting all along (web/app/src/app/(dashboard)/diagram-sets/
     * _components/DiagramDetailDrawer.tsx → "在 Draw 中打开"). The receiver
     * end was missing — clicking the link landed users on a blank canvas.
     *
     * Behavior:
     *   - On mount: parse hash; if `load-diagram=<uuid>` present, GET the
     *     diagram, call loadProject(engine, source) which atomically swaps
     *     both, and clear the hash so reload doesn't re-trigger.
     *   - On hashchange (rare; users navigate within /draw): same path.
     *
     * task 202605190252-draw-hash-thumbnail-drawer-fixes A.
     */
    useEffect(() => {
        const apply = () => {
            const hash = window.location.hash.replace(/^#/, '')
            if (!hash) return
            const params = new URLSearchParams(hash)
            const id = params.get('load-diagram')
            if (!id) return

            api.diagramSets
                .get(id)
                .then((d) => {
                    if (!d || !d.engine || !d.source) {
                        toast.error(t('draw.emptyDiagram'))
                        return
                    }
                    loadProject(d.engine as RegisteredEngineId, d.source)
                    toast.success(t('draw.loadedDiagram', { name: d.name }))
                    // Clear hash so a refresh doesn't re-load.
                    history.replaceState(null, '', window.location.pathname + window.location.search)
                })
                .catch((err) => {
                    toast.error(err instanceof Error ? err.message : t('draw.loadFailed'))
                })
        }
        apply()
        window.addEventListener('hashchange', apply)
        return () => window.removeEventListener('hashchange', apply)
        // loadProject identity stable from useEngine — no need to depend.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (typeof window === 'undefined') return
        const idle = (window as Window & {
            requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number
            cancelIdleCallback?: (id: number) => void
        }).requestIdleCallback
        const cancelIdle = (window as Window & {
            cancelIdleCallback?: (id: number) => void
        }).cancelIdleCallback
        if (idle) {
            const id = idle(() => {
                preloadCodeEditor()
                setSourceWarm(true)
            }, { timeout: 2500 })
            return () => cancelIdle?.(id)
        }
        const id = window.setTimeout(() => {
            preloadCodeEditor()
            setSourceWarm(true)
        }, 1200)
        return () => window.clearTimeout(id)
    }, [])

    return (
        <div className="flex flex-1 min-h-0 flex-col bg-background text-foreground">
            <TopToolbar
                state={state}
                onSetTheme={setTheme}
                engineId={engineId}
                title={project.activeId ? 'Diagram' : 'Untitled'}
                exportControl={
                    <ExportMenu
                        adapter={adapter}
                        source={source}
                        triggerLabel="Export"
                        buttonClassName="h-[34px] px-3 py-1.5 text-sm"
                    />
                }
                onSourceClick={() => {
                    preloadCodeEditor()
                    setSourceOpen((v) => !v)
                }}
                onSaveClick={async () => {
                    if (!project.activeId) {
                        setSaveAsOpen(true)
                        return
                    }
                    try {
                        const saved = await project.saveNow()
                        if (saved) toast.success('已保存当前图')
                        else toast.error('保存失败：项目不存在')
                    } catch (err) {
                        toast.error(err instanceof Error ? err.message : '保存失败')
                    }
                }}
                canSave={true}
            />
            <ResizableShell
                leftCollapsed={state.collapsed.left}
                onLeftExpand={() => toggleCollapsed('left')}
                left={
                    <RightPanel
                        engineId={engineId}
                        source={source}
                        onSourceChange={setSource}
                        activeProjectId={project.activeId}
                        onCollapse={() => toggleCollapsed('left')}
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
            <SaveAsDialog
                open={saveAsOpen}
                onOpenChange={setSaveAsOpen}
                engineId={engineId}
                source={source}
                onSaved={() => toast.success('已另存为图集')}
            />
            {sourceWarm && !sourceOpen ? (
                <div
                    aria-hidden="true"
                    className="pointer-events-none fixed -left-[10000px] top-0 h-px w-px overflow-hidden opacity-0"
                >
                    <CodeEditorPanel
                        value={source}
                        language={adapter.monacoLanguage}
                        onChange={() => {}}
                    />
                </div>
            ) : null}
        </div>
    )
}
