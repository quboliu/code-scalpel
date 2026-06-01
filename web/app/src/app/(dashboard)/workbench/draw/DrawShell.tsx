'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, CloudOff, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useEngine } from '@/app/(dashboard)/workbench/draw/hooks/useEngine'
import type { RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'
import { useServerDiagramDraft, type DrawSaveStatus } from '@/app/(dashboard)/workbench/draw/hooks/useServerDiagramDraft'
import { ExportMenu } from './components/ExportMenu'
import { CanvasArea } from './components/layout/CanvasArea'
import { FloatingSourcePanel } from './components/layout/FloatingSourcePanel'
import { ResizableShell } from './components/layout/ResizableShell'
import { RightPanel } from './components/layout/RightPanel'
import { TopToolbar } from './components/layout/TopToolbar'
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

    const draft = useServerDiagramDraft({
        source,
        engineId,
        loadProject,
    })

    const { state, toggleCollapsed, setTheme } = useLayoutPersistence()
    const [sourceOpen, setSourceOpen] = useState(false)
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
                title={draft.activeId ? draft.name : '未命名图'}
                onTitleClick={
                    draft.activeId
                        ? () => {
                              const next = window.prompt('图名', draft.name)
                              if (next !== null) draft.setName(next.trim() || '未命名图')
                          }
                        : undefined
                }
                saveBadge={<DrawSaveBadge status={draft.saveStatus} errorMessage={draft.errorMessage} />}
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
                    try {
                        await draft.saveNow()
                        toast.success('已保存当前图')
                    } catch (err) {
                        toast.error(err instanceof Error ? err.message : '保存失败')
                    }
                }}
                canSave={draft.canSave}
            />
            <ResizableShell
                leftCollapsed={state.collapsed.left}
                onLeftExpand={() => toggleCollapsed('left')}
                left={
                    <RightPanel
                        engineId={engineId}
                        source={source}
                        onSourceChange={setSource}
                        activeProjectId={draft.activeId}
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

function DrawSaveBadge({ status, errorMessage }: { status: DrawSaveStatus; errorMessage?: string | null }) {
    if (status === 'saving') {
        return (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> 保存中
            </span>
        )
    }
    if (status === 'error') {
        return (
            <span className="inline-flex items-center gap-1 text-xs text-rose-500" title={errorMessage ?? undefined}>
                <CloudOff className="h-3 w-3" /> 失败
            </span>
        )
    }
    if (status === 'saved') {
        return (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300">
                <Check className="h-3 w-3" /> 已保存
            </span>
        )
    }
    return null
}
