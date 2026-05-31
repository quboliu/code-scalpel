'use client'

import { useState, type ReactNode } from 'react'
import { ChevronDown, Clock, Share2, Sparkles, UploadCloud } from 'lucide-react'
import { DocCanvas, type CanvasViewMode } from './DocCanvas'
import { DocAiRail } from './DocAiRail'
import type { DocContextValue } from './DocContextTray'
import { useDocCreationChat } from './useDocCreationChat'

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
    /** 顶栏保存状态徽标（占位，S-3 接 saveStatus）。 */
    saveBadge?: ReactNode
}

export function DocWorkbenchShell({
    title,
    value,
    onChange,
    documentId = null,
    onDocumentUpdated,
    saveBadge,
}: DocWorkbenchShellProps) {
    const [mode, setMode] = useState<CanvasViewMode>('live')
    const [railOpen, setRailOpen] = useState(true)
    const [context, setContext] = useState<DocContextValue>({ projects: [], template: null })

    const chat = useDocCreationChat({
        documentId,
        onDocumentUpdated,
        sourceProjectIds: context.projects.map((p) => p.id),
        templateVersionId: context.template?.id,
    })

    // S-5：最近一个待评审 proposal 驱动主区行内 diff（当前 ↔ 提案）
    // 单 active proposal（hasPendingReview 已禁发新指令）；并校验 document_id 防跨文档 diff
    const reviewMsg = [...chat.messages].reverse().find((m) => m.status === 'ready' && m.proposal)
    const review =
        reviewMsg?.proposal && reviewMsg.proposal.document_id === documentId
            ? { original: value, proposed: reviewMsg.proposal.preview_markdown }
            : null

    return (
        <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-white">
            {/* 顶栏 */}
            <header className="flex h-12 shrink-0 items-center justify-between border-b border-black/[0.08] px-4">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-neutral-800 hover:bg-neutral-100"
                    >
                        {title || '未命名文档'}
                        <ChevronDown className="h-4 w-4 text-neutral-400" />
                    </button>
                    {saveBadge}
                </div>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        title="版本历史"
                        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-neutral-600 hover:bg-neutral-100"
                    >
                        <Clock className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        title="协作 / 分享"
                        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-neutral-600 hover:bg-neutral-100"
                    >
                        <Share2 className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-800"
                    >
                        <UploadCloud className="h-4 w-4" />
                        发布
                    </button>
                    <button
                        type="button"
                        onClick={() => setRailOpen((v) => !v)}
                        title="AI 助手"
                        className={
                            railOpen
                                ? 'inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-2.5 py-1.5 text-sm text-blue-700'
                                : 'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-neutral-600 hover:bg-neutral-100'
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
                    />
                </main>

                {railOpen && (
                    <aside className="flex w-[360px] shrink-0 flex-col border-l border-black/[0.08] bg-[#fcfcfb]">
                        <DocAiRail
                            documentId={documentId}
                            messages={chat.messages}
                            busy={chat.busy}
                            hasPendingReview={chat.hasPendingReview}
                            onSend={chat.send}
                            onAccept={chat.accept}
                            onReject={chat.reject}
                            context={context}
                            onContextChange={setContext}
                        />
                    </aside>
                )}
            </div>
        </div>
    )
}

export default DocWorkbenchShell
