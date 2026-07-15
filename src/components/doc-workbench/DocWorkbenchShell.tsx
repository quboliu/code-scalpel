'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Clock, FileText, Globe2, Loader2, Plus, Sparkles, UploadCloud } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import type { ComposerReference } from '@/components/composer'
import { ResolvedReferencesIndicator } from '@/components/paradigms/ResolvedReferencesIndicator'
import { DocCanvas, type CanvasViewMode } from './DocCanvas'
import { DocAiRail } from './DocAiRail'
import { DocRevisionsDrawer } from './DocRevisionsDrawer'
import type { DocContextValue } from './DocContextTray'
import { useDocCreationChat, type DocChatCommand, type SelectionAnchor } from './useDocCreationChat'

/**
 * Doc Workbench 外壳（IA-1，S-2）。
 *
 * 把旧的「3 栏 10 面板」坍缩为：
 *   - 顶栏：文档切换 + 保存状态 + Publish + 抽屉触发（Revisions 等）
 *   - 中央：DocCanvas（文档主角，占最大空间）
 *   - 右栏：AI 创作助手（S-3 接对话流；此处为占位骨架）
 *   - 次要项（Revisions / 协作 / 评论 …）：抽屉宿主，按需唤出（S-6/S-7 接入）
 *
 * 本切片只立骨架与布局，业务逻辑（doc-creation API、对话、proposal）在后续切片接入。
 */

export interface DocWorkbenchShellProps {
    title: string
    value: string
    onChange: (value: string) => void
    /** 当前文档 id，传给 AI 副栏做创作上下文。 */
    documentId?: string | null
    /** AI proposal 被采纳、文档更新后回调（带新 markdown）。 */
    onDocumentUpdated?: (markdown: string) => void
    /** 顶栏保存状态徽标。 */
    saveBadge?: ReactNode
    /** 文档切换器：可选文档列表 + 选择/新建回调。 */
    documents?: Array<{ id: string; title: string }>
    onSelectDocument?: (id: string) => void
    onNewDocument?: () => void
    /** 导出到 Space 文件树。 */
    onExportToSpace?: () => void
    /** 公共库发布态与操作。 */
    publicPublishState?: {
        isPublished: boolean
        hasUnpublishedChanges: boolean
        loading?: boolean
        busy?: boolean
    }
    onPublicPublish?: () => void
    onPublicUnpublish?: () => void
    /** 发送 AI 指令前 flush 待保存（防 agent 基于旧文档生成）。 */
    onFlushBeforeSend?: () => Promise<void>
}

export function DocWorkbenchShell({
    title,
    value,
    onChange,
    documentId = null,
    onDocumentUpdated,
    saveBadge,
    documents,
    onSelectDocument,
    onNewDocument,
    onExportToSpace,
    publicPublishState,
    onPublicPublish,
    onPublicUnpublish,
    onFlushBeforeSend,
}: DocWorkbenchShellProps) {
    const { t } = useI18n()
    const [mode, setMode] = useState<CanvasViewMode>('live')
    const [railOpen, setRailOpen] = useState(true)
    const [switcherOpen, setSwitcherOpen] = useState(false)
    // S-6：版本历史抽屉（Clock 触发）；仅在有 documentId 时可开
    const [revisionsOpen, setRevisionsOpen] = useState(false)
    const [context, setContext] = useState<DocContextValue>({ projects: [], diagramSets: [], template: null })
    const [paradigmReferences, setParadigmReferences] = useState<ComposerReference[]>([])
    // F2：选区加入对话——quotedContext 显示在 composer 上方；replace_range 时作选区锚点
    const [quotedContext, setQuotedContext] = useState<SelectionAnchor | null>(null)
    const QUOTE_MAX = 4000
    const handleAddToChat = (selection: SelectionAnchor) => {
        if (!selection.text.trim()) return
        // 超长选区拒绝（不截断——截断会让后端 selected_text 锚点失配）（codex 复审 P2）
        if (selection.text.length > QUOTE_MAX) return
        // 存原始 text/prefix/suffix 供后端精确锚定；chip 显示用 CSS 截断
        setQuotedContext(selection)
        setRailOpen(true)
    }
    // 切换文档时清空引用，避免跨文档串上下文（codex 复审 P1）
    useEffect(() => {
        setQuotedContext(null)
        setRevisionsOpen(false)
        setParadigmReferences([])
    }, [documentId])

    const chat = useDocCreationChat({
        documentId,
        onDocumentUpdated,
        sourceProjectIds: context.projects.map((p) => p.id),
        templateVersionId: context.template?.id,
        diagramSetIds: context.diagramSets.map((d) => d.id),
        paradigmReferences,
    })

    // 发送前先 flush 待保存，再走 chat.send：保证 agent 读到的是用户最新文档而非防抖窗口内的旧版
    const chatSend = chat.send
    const handleSend = useCallback(
        async (goal: string, selection?: SelectionAnchor, command?: DocChatCommand) => {
            if (onFlushBeforeSend) {
                try {
                    await onFlushBeforeSend()
                } catch {
                    // flush 失败不阻断发送（保存错误已由 saveBadge 反映）；agent 仍按服务端现状生成
                }
            }
            await chatSend(goal, selection, command)
        },
        [onFlushBeforeSend, chatSend],
    )

    // S-5：最近一个待评审 proposal 驱动主区行内 diff（当前 ↔ 提案）
    // 多轮细修会先 reject 旧 proposal 再生成新版；这里继续校验 document_id 防跨文档 diff
    const reviewMsg = [...chat.messages].reverse().find((m) => m.status === 'ready' && m.proposal)
    const review =
        reviewMsg?.proposal && reviewMsg.proposal.document_id === documentId
            ? { original: value, proposed: reviewMsg.proposal.preview_markdown }
            : null

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col bg-white">
            {/* 顶栏 */}
            <header className="flex h-12 shrink-0 items-center justify-between border-b border-black/[0.08] bg-white px-4">
                <div className="flex items-center gap-2">
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setSwitcherOpen((v) => !v)}
                            onBlur={() => setTimeout(() => setSwitcherOpen(false), 150)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
                        >
                            {title || t('workbench.doc.shell.untitled')}
                            <ChevronDown className="h-4 w-4 text-neutral-400" />
                        </button>
                        {switcherOpen && (
                            <div className="absolute left-0 top-full z-30 mt-1 w-64 overflow-hidden rounded-xl border border-black/10 bg-white py-1 shadow-lg">
                                <button
                                    type="button"
                                    onMouseDown={(e) => {
                                        e.preventDefault()
                                        onNewDocument?.()
                                        setSwitcherOpen(false)
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-neutral-900 hover:bg-neutral-50"
                                >
                                    <Plus className="h-4 w-4" />
                                    {t('workbench.doc.shell.newDoc')}
                                </button>
                                <div className="my-1 border-t border-black/[0.06]" />
                                <div className="max-h-72 overflow-auto">
                                    {(documents ?? []).map((d) => (
                                        <button
                                            key={d.id}
                                            type="button"
                                            onMouseDown={(e) => {
                                                e.preventDefault()
                                                onSelectDocument?.(d.id)
                                                setSwitcherOpen(false)
                                            }}
                                            className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-neutral-50 ${d.id === documentId ? 'bg-neutral-50 text-neutral-950' : 'text-neutral-700'}`}
                                        >
                                            <FileText className="h-3.5 w-3.5 shrink-0" />
                                            <span className="flex-1 truncate" title={d.title}>{d.title || t('workbench.doc.shell.untitled')}</span>
                                            {d.id === documentId && <Check className="h-3.5 w-3.5 text-neutral-900" />}
                                        </button>
                                    ))}
                                    {(documents ?? []).length === 0 && (
                                        <p className="px-3 py-2 text-xs text-neutral-400">{t('workbench.doc.shell.noDocs')}</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                    {saveBadge}
                    <ResolvedReferencesIndicator
                        active={chat.busy}
                        selectedReferences={chat.activeParadigmReferences}
                        resolvedReferences={chat.resolvedReferences}
                        className="max-w-[300px]"
                    />
                </div>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        title={t('workbench.doc.shell.versionHistory')}
                        onClick={() => documentId && setRevisionsOpen(true)}
                        disabled={!documentId}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm text-neutral-600 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        <Clock className="h-4 w-4" />
                    </button>
                    {publicPublishState && (onPublicPublish || onPublicUnpublish) && (
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={publicPublishState.isPublished ? onPublicUnpublish : onPublicPublish}
                                disabled={!documentId || publicPublishState.loading || publicPublishState.busy}
                                title={publicPublishState.hasUnpublishedChanges ? t('workbench.publish.unpublishedChanges') : undefined}
                                className={
                                    publicPublishState.isPublished
                                        ? 'relative inline-flex h-8 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-sm font-medium text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50'
                                        : 'relative inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-sm font-medium text-primary-foreground hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50'
                                }
                            >
                                {publicPublishState.busy || publicPublishState.loading ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Globe2 className="h-4 w-4" />
                                )}
                                {publicPublishState.isPublished
                                    ? t('workbench.publish.publishedAction')
                                    : t('workbench.publish.publish')}
                                {publicPublishState.hasUnpublishedChanges ? (
                                    <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-white bg-destructive" />
                                ) : null}
                            </button>
                            {publicPublishState.hasUnpublishedChanges ? (
                                <span className="hidden text-xs font-medium text-neutral-500 xl:inline">
                                    {t('workbench.publish.unpublishedChanges')}
                                </span>
                            ) : null}
                        </div>
                    )}
                    {onExportToSpace && (
                        <button
                            type="button"
                            onClick={onExportToSpace}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-sm font-medium text-primary-foreground hover:brightness-95"
                        >
                            <UploadCloud className="h-4 w-4" />
                            {t('workbench.doc.shell.exportToSpace')}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setRailOpen((v) => !v)}
                        title={t('workbench.doc.shell.aiAssistant')}
                        className={
                            railOpen
                                ? 'inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-2.5 text-sm text-primary-foreground'
                                : 'inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm text-neutral-600 hover:bg-neutral-100'
                        }
                    >
                        <Sparkles className="h-4 w-4" />
                    </button>
                </div>
            </header>

            {/* 主体：文档主角 + AI 副栏 */}
            <div className="flex min-h-0 flex-1">
                <main className="min-w-0 flex-1">
                    <DocCanvas
                        value={value}
                        onChange={onChange}
                        mode={mode}
                        onModeChange={setMode}
                        review={review}
                        onAddToChat={handleAddToChat}
                    />
                </main>

                {railOpen && (
                    <aside className="flex w-[360px] shrink-0 flex-col border-l border-black/[0.08] bg-neutral-50/70">
                        <DocAiRail
                            documentId={documentId}
                            messages={chat.messages}
                            busy={chat.busy}
                            hasPendingReview={chat.hasPendingReview}
                            hasRefinablePendingReview={chat.hasRefinablePendingReview}
                            onSend={handleSend}
                            onAccept={chat.accept}
                            onReject={chat.reject}
                            context={context}
                            onContextChange={setContext}
                            paradigmReferences={paradigmReferences}
                            onParadigmReferencesChange={setParadigmReferences}
                            quotedContext={quotedContext}
                            onClearQuote={() => setQuotedContext(null)}
                        />
                    </aside>
                )}
            </div>

            {documentId && (
                <DocRevisionsDrawer
                    documentId={documentId}
                    open={revisionsOpen}
                    onClose={() => setRevisionsOpen(false)}
                    onRecovered={(markdown) => onDocumentUpdated?.(markdown)}
                />
            )}
        </div>
    )
}

export default DocWorkbenchShell
