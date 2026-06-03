'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, CloudOff, Globe2, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError, type DiagramSetPublishState } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { useEngine } from '@/app/(dashboard)/workbench/draw/hooks/useEngine'
import type { RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'
import { useServerDiagramDraft, type DrawSaveStatus } from '@/app/(dashboard)/workbench/draw/hooks/useServerDiagramDraft'
import { ExportMenu } from './components/ExportMenu'
import { CanvasArea, type DrawViewMode } from './components/layout/CanvasArea'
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
type CurrentDiagramPublishState = {
    publishedVersionNo: number | null
    hasUnpublishedChanges: boolean
    loading: boolean
    busy: boolean
}

const VIEW_MODE_KEY = 'workbench.draw.viewMode'

function loadViewMode(): DrawViewMode {
    if (typeof window === 'undefined') return 'preview'
    const raw = window.localStorage.getItem(VIEW_MODE_KEY)
    return raw === 'source' || raw === 'split' ? raw : 'preview'
}

function normalizeDiagramPublishState(data: {
    published_version_no?: number | null
    has_unpublished_changes?: boolean
}): Pick<CurrentDiagramPublishState, 'publishedVersionNo' | 'hasUnpublishedChanges'> {
    return {
        publishedVersionNo: data.published_version_no ?? null,
        hasUnpublishedChanges: Boolean(data.has_unpublished_changes),
    }
}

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

    const draft = useServerDiagramDraft({
        source,
        engineId,
        loadProject,
    })

    const { state, toggleCollapsed, setCollapsed, setTheme } = useLayoutPersistence()
    const [sourceOpen, setSourceOpen] = useState(false)
    const [sourceWarm, setSourceWarm] = useState(false)
    const isCanvasEngine = adapter.kind === 'canvas'

    // 三态视图模式（仅 code 引擎生效）；localStorage 全局记忆。
    const [viewMode, setViewMode] = useState<DrawViewMode>('preview')
    useEffect(() => {
        setViewMode(loadViewMode())
    }, [])
    const changeViewMode = useCallback((mode: DrawViewMode) => {
        setViewMode(mode)
        if (typeof window !== 'undefined') window.localStorage.setItem(VIEW_MODE_KEY, mode)
    }, [])

    // Split 模式自动收起右侧 AIChat；退出 Split 恢复进入前的折叠状态。
    // 仅 code 引擎的 split 触发（canvas 引擎忽略 viewMode）。
    const chatCollapsedBeforeSplit = useRef<boolean | null>(null)
    const effectiveSplit = !isCanvasEngine && viewMode === 'split'
    useEffect(() => {
        if (effectiveSplit) {
            if (chatCollapsedBeforeSplit.current === null) {
                chatCollapsedBeforeSplit.current = state.collapsed.left
                setCollapsed('left', true)
            }
        } else if (chatCollapsedBeforeSplit.current !== null) {
            setCollapsed('left', chatCollapsedBeforeSplit.current)
            chatCollapsedBeforeSplit.current = null
        }
        // state.collapsed.left 故意不入依赖：进入 split 只快照一次，
        // 用户在 split 中手动展开/收起不应被本 effect 反复覆盖。
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [effectiveSplit, setCollapsed])

    const [publicPublishState, setPublicPublishState] = useState<CurrentDiagramPublishState>({
        publishedVersionNo: null,
        hasUnpublishedChanges: false,
        loading: false,
        busy: false,
    })
    const activeDiagramIdRef = useRef<string | null>(null)

    useEffect(() => {
        activeDiagramIdRef.current = draft.activeId
    }, [draft.activeId])

    const applyDiagramPublishState = useCallback((data: DiagramSetPublishState) => {
        const normalized = normalizeDiagramPublishState(data)
        setPublicPublishState({
            ...normalized,
            loading: false,
            busy: false,
        })
    }, [])

    useEffect(() => {
        const id = draft.activeId
        if (!id) {
            setPublicPublishState({
                publishedVersionNo: null,
                hasUnpublishedChanges: false,
                loading: false,
                busy: false,
            })
            return
        }

        let cancelled = false
        setPublicPublishState({
            publishedVersionNo: null,
            hasUnpublishedChanges: false,
            loading: true,
            busy: false,
        })

        api.diagramSets
            .get(id)
            .then((res) => {
                if (cancelled || activeDiagramIdRef.current !== id) return
                const normalized = normalizeDiagramPublishState(res)
                setPublicPublishState({
                    ...normalized,
                    loading: false,
                    busy: false,
                })
            })
            .catch(() => {
                if (cancelled || activeDiagramIdRef.current !== id) return
                setPublicPublishState((prev) => ({ ...prev, loading: false }))
                toast.error(t('workbench.publish.loadFailed'))
            })

        return () => {
            cancelled = true
        }
    }, [draft.activeId, t])

    const publishDiagramOnce = useCallback(
        async (id: string) => {
            const detail = await api.diagramSets.get(id)
            if (typeof detail.latest_version_no !== 'number') {
                throw new Error(t('workbench.publish.missingVersion'))
            }
            return api.diagramSets.publish(id, { expected_version_no: detail.latest_version_no })
        },
        [t],
    )

    const handlePublicPublish = useCallback(async () => {
        const id = draft.activeId
        if (!id) return
        setPublicPublishState((prev) => ({ ...prev, busy: true }))

        try {
            await draft.saveNow()
            let res: DiagramSetPublishState
            try {
                res = await publishDiagramOnce(id)
            } catch (e) {
                if (!(e instanceof ApiError && e.status === 409)) throw e
                res = await publishDiagramOnce(id)
            }
            if (activeDiagramIdRef.current !== id) return
            applyDiagramPublishState(res)
            toast.success(t('workbench.publish.publishSuccess'))
        } catch (e) {
            if (activeDiagramIdRef.current === id) {
                setPublicPublishState((prev) => ({ ...prev, busy: false }))
                toast.error(
                    e instanceof ApiError && e.status === 409
                        ? t('workbench.publish.conflict')
                        : e instanceof Error
                          ? e.message
                          : t('workbench.publish.publishFailed'),
                )
            }
        }
    }, [applyDiagramPublishState, draft, publishDiagramOnce, t])

    const handlePublicUnpublish = useCallback(async () => {
        const id = draft.activeId
        if (!id) return
        setPublicPublishState((prev) => ({ ...prev, busy: true }))

        try {
            const res = await api.diagramSets.unpublish(id)
            if (activeDiagramIdRef.current !== id) return
            applyDiagramPublishState(res)
            toast.success(t('workbench.publish.unpublishSuccess'))
        } catch (e) {
            if (activeDiagramIdRef.current === id) {
                setPublicPublishState((prev) => ({ ...prev, busy: false }))
                toast.error(
                    e instanceof ApiError && e.status === 409
                        ? t('workbench.publish.conflict')
                        : t('workbench.publish.unpublishFailed'),
                )
            }
        }
    }, [applyDiagramPublishState, draft.activeId, t])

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
                publishControl={
                    draft.activeId ? (
                        <DrawPublishControl
                            state={publicPublishState}
                            onPublish={() => void handlePublicPublish()}
                            onUnpublish={() => void handlePublicUnpublish()}
                        />
                    ) : null
                }
                exportControl={
                    <ExportMenu
                        adapter={adapter}
                        source={source}
                        triggerLabel="Export"
                        buttonClassName="h-[34px] px-3 py-1.5 text-sm"
                    />
                }
                onSourceClick={
                    isCanvasEngine
                        ? () => {
                              preloadCodeEditor()
                              setSourceOpen((v) => !v)
                          }
                        : undefined
                }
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
                chatCollapsed={state.collapsed.left}
                onChatExpand={() => toggleCollapsed('left')}
                main={
                    <CanvasArea
                        engineId={engineId}
                        adapter={adapter}
                        source={source}
                        onSourceChange={setSource}
                        onEngineChange={setEngine}
                        onInsertTemplate={handleInsertTemplate}
                        onCanvasChange={handleCanvasChange}
                        canvasApiRef={canvasApiRef}
                        viewMode={viewMode}
                        onViewModeChange={changeViewMode}
                    />
                }
                chat={
                    <RightPanel
                        engineId={engineId}
                        source={source}
                        onSourceChange={setSource}
                        activeProjectId={draft.activeId}
                        onCollapse={() => toggleCollapsed('left')}
                    />
                }
            />
            {sourceOpen && isCanvasEngine ? (
                <FloatingSourcePanel
                    engineId={engineId}
                    source={source}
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

function DrawPublishControl({
    state,
    onPublish,
    onUnpublish,
}: {
    state: CurrentDiagramPublishState
    onPublish: () => void
    onUnpublish: () => void
}) {
    const { t } = useI18n()
    const isPublished = state.publishedVersionNo !== null
    const label = isPublished ? t('workbench.publish.publishedAction') : t('workbench.publish.publish')

    return (
        <button
            type="button"
            onClick={isPublished ? onUnpublish : onPublish}
            disabled={state.loading || state.busy}
            title={state.hasUnpublishedChanges ? t('workbench.publish.unpublishedChanges') : label}
            className={
                isPublished
                    ? 'relative inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'relative inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300'
            }
        >
            {state.loading || state.busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
                <Globe2 className="h-4 w-4" />
            )}
            <span>{label}</span>
            {state.hasUnpublishedChanges ? (
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-background bg-amber-500" />
            ) : null}
        </button>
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
