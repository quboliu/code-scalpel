'use client'

import { useEffect, useRef, useState } from 'react'
import {
    AlertTriangle,
    Check,
    ChevronDown,
    ChevronRight,
    Loader2,
    ListTree,
    MessageSquarePlus,
    Quote,
    Send,
    Sparkles,
    X,
} from 'lucide-react'
import { api, type DocCreationProposal, type DocCreationTraceStep } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { DocContextTray, type DocContextValue } from './DocContextTray'
import { DocTraceTimeline } from './DocTraceTimeline'
import type { DocChatMessage, SelectionAnchor } from './useDocCreationChat'

/**
 * AI 创作助手副栏（S-3 + S-5）。纯展示组件——对话状态与 doc-creation 闭环由
 * DocWorkbenchShell 持有的 useDocCreationChat 统一编排（shell 据 ready proposal
 * 驱动主区行内 diff），rail 只负责消息流 + composer + @ 上下文托盘。
 * S-3 助手卡内仍保留 preview/采纳/拒绝；S-5 起主区同时显示行内 diff（整体采纳）。
 */

export interface DocAiRailProps {
    documentId: string | null
    messages: DocChatMessage[]
    busy: boolean
    /** 有未处理的 ready proposal——composer 仍可发送，发送即基于上一版细修。 */
    hasPendingReview?: boolean
    /** 当前 pending proposal 可按整文细修语义继续发送。 */
    hasRefinablePendingReview?: boolean
    onSend: (goal: string, selection?: SelectionAnchor) => void
    onAccept: (msgId: string, proposal: DocCreationProposal) => void
    onReject: (msgId: string, proposal: DocCreationProposal) => void
    context: DocContextValue
    onContextChange: (c: DocContextValue) => void
    /** F2：选区引用（含上下文锚点），显示在 composer 上方；发送时走 replace_range。 */
    quotedContext?: SelectionAnchor | null
    onClearQuote?: () => void
}

export function DocAiRail({
    documentId,
    messages,
    busy,
    hasPendingReview = false,
    hasRefinablePendingReview = false,
    onSend,
    onAccept,
    onReject,
    context,
    onContextChange,
    quotedContext,
    onClearQuote,
}: DocAiRailProps) {
    const { locale, t } = useI18n()
    const [draft, setDraft] = useState('')
    const listRef = useRef<HTMLDivElement | null>(null)
    const composerDisabled = !documentId || busy || (hasPendingReview && (!hasRefinablePendingReview || !!quotedContext))
    const pendingReviewHint =
        hasRefinablePendingReview && !quotedContext
            ? locale === 'zh'
                ? '发送将基于上一版继续调整'
                : 'Send to continue refining the previous version'
            : t('workbench.doc.rail.pendingReview')

    useEffect(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
    }, [messages])

    const submit = () => {
        if (!draft.trim() || composerDisabled) return
        // F2：有选区 → 作为锚点走 replace_range 精准编辑（不再把引用拼进 goal 文本）
        onSend(draft, quotedContext ?? undefined)
        setDraft('')
        onClearQuote?.()
    }

    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 border-b border-black/[0.06] px-4 py-3">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-semibold text-neutral-800">{t('workbench.doc.rail.title')}</span>
            </div>

            <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-auto px-3 py-4">
                {messages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                        <MessageSquarePlus className="h-8 w-8 text-neutral-300" />
                        <p className="text-sm text-neutral-400">{t('workbench.doc.rail.emptyTitle')}</p>
                        <p className="text-xs text-neutral-300">{t('workbench.doc.rail.emptyHint')}</p>
                    </div>
                ) : (
                    messages.map((m) => (
                        <MessageRow key={m.id} message={m} onAccept={onAccept} onReject={onReject} />
                    ))
                )}
            </div>

            <div className="border-t border-black/[0.06] p-3">
                {!documentId && (
                    <p className="mb-2 text-center text-xs text-amber-600">{t('workbench.doc.rail.noDocSelected')}</p>
                )}
                {documentId && hasPendingReview && (
                    <p className="mb-2 text-center text-xs text-amber-600">{pendingReviewHint}</p>
                )}
                <DocContextTray value={context} onChange={onContextChange} />
                {quotedContext && (
                    <div className="mt-2 flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-2.5 py-1.5">
                        <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" />
                        <span className="line-clamp-2 flex-1 text-xs leading-5 text-neutral-600">{quotedContext.text}</span>
                        <button
                            type="button"
                            onClick={onClearQuote}
                            className="shrink-0 text-neutral-400 hover:text-neutral-600"
                            title={t('workbench.doc.rail.clearQuote')}
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                )}
                <div className="mt-2 flex items-end gap-2 rounded-xl border border-black/10 bg-white p-2 focus-within:border-blue-300">
                    <textarea
                        rows={2}
                        value={draft}
                        disabled={composerDisabled}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                submit()
                            }
                        }}
                        placeholder={t('workbench.doc.rail.composerPlaceholder')}
                        className="min-h-0 flex-1 resize-none bg-transparent px-1 text-sm text-neutral-700 placeholder:text-neutral-300 focus:outline-none disabled:opacity-50"
                    />
                    <button
                        type="button"
                        onClick={submit}
                        disabled={!draft.trim() || composerDisabled}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white transition hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400"
                    >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </button>
                </div>
            </div>
        </div>
    )
}

function MessageRow({
    message,
    onAccept,
    onReject,
}: {
    message: DocChatMessage
    onAccept: (msgId: string, proposal: DocCreationProposal) => void
    onReject: (msgId: string, proposal: DocCreationProposal) => void
}) {
    const { t } = useI18n()
    // S-6：内联 agent 过程（lazy 拉 trace）
    const [traceOpen, setTraceOpen] = useState(false)
    const [steps, setSteps] = useState<DocCreationTraceStep[] | null>(null)
    const [loadingTrace, setLoadingTrace] = useState(false)
    const [traceError, setTraceError] = useState<string | null>(null)
    const mountedRow = useRef(true)
    useEffect(() => {
        mountedRow.current = true
        return () => {
            mountedRow.current = false
        }
    }, [])
    const proposalId = message.proposal?.id

    // 失败不缓存空 steps（保持 null 可重试）+ mounted guard（codex S-6 复审 #1/#2）
    const loadTrace = async () => {
        if (!proposalId || loadingTrace) return
        setLoadingTrace(true)
        setTraceError(null)
        try {
            const trace = await api.docCreation.getProposalTrace(proposalId)
            if (mountedRow.current) setSteps(trace.steps)
        } catch (e) {
            if (mountedRow.current) setTraceError(e instanceof Error ? e.message : String(e))
        } finally {
            if (mountedRow.current) setLoadingTrace(false)
        }
    }

    const toggleTrace = () => {
        const next = !traceOpen
        setTraceOpen(next)
        if (next && steps === null && !loadingTrace) void loadTrace()
    }

    if (message.role === 'user') {
        return (
            <div className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-neutral-900 px-3.5 py-2 text-sm text-white">
                    {message.content}
                </div>
            </div>
        )
    }

    return (
        <div className="rounded-2xl rounded-bl-sm border border-black/[0.06] bg-white px-3.5 py-3">
            {(message.status === 'generating' || message.status === 'applying') && (
                <div className="flex items-center gap-2 text-sm text-neutral-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {message.status === 'applying' ? t('workbench.doc.rail.processing') : message.content}
                </div>
            )}

            {message.status === 'ready' && message.proposal && (
                <div className="space-y-2.5">
                    <p className="text-sm font-medium text-neutral-800">{message.content}</p>
                    <div className="max-h-56 overflow-auto rounded-lg border border-black/[0.06] bg-neutral-50 p-3">
                        <MarkdownView markdown={message.proposal.preview_markdown} theme="things" compact />
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => onAccept(message.id, message.proposal!)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                            <Check className="h-3.5 w-3.5" />
                            {t('workbench.doc.rail.accept')}
                        </button>
                        <button
                            type="button"
                            onClick={() => onReject(message.id, message.proposal!)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-50"
                        >
                            <X className="h-3.5 w-3.5" />
                            {t('workbench.doc.rail.reject')}
                        </button>
                    </div>
                    {message.error && <p className="text-xs text-rose-600">{message.error}</p>}
                </div>
            )}

            {message.status === 'applied' && (
                <p className="inline-flex items-center gap-1.5 text-sm text-emerald-600">
                    <Check className="h-4 w-4" />
                    {t('workbench.doc.rail.applied')}
                </p>
            )}
            {message.status === 'rejected' && <p className="text-sm text-neutral-400">{t('workbench.doc.rail.rejected')}</p>}
            {message.status === 'conflicted' && (
                <p className="inline-flex items-center gap-1.5 text-sm text-amber-600">
                    <AlertTriangle className="h-4 w-4" />
                    {message.content || t('workbench.doc.rail.conflictedFallback')}
                </p>
            )}
            {message.status === 'error' && (
                <p className="text-sm text-rose-600">{t('workbench.doc.rail.genFailed')}{message.error}</p>
            )}

            {/* S-6：内联 agent 过程（DLP/搜索/分析等 tool 在此以活动露出，无面板）*/}
            {proposalId && message.status !== 'generating' && (
                <div className="mt-2 border-t border-black/[0.04] pt-2">
                    <button
                        type="button"
                        onClick={toggleTrace}
                        className="inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-600"
                    >
                        {traceOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                        <ListTree className="h-3 w-3" />
                        {t('workbench.doc.rail.viewProcess')}
                    </button>
                    {traceOpen && (
                        <div className="mt-2 max-h-60 overflow-auto rounded-lg bg-neutral-50 p-2">
                            {loadingTrace ? (
                                <div className="flex items-center gap-2 px-1 py-2 text-xs text-neutral-400">
                                    <Loader2 className="h-3 w-3 animate-spin" /> {t('workbench.doc.rail.loadingProcess')}
                                </div>
                            ) : traceError ? (
                                <div className="px-1 py-2 text-xs text-rose-600">
                                    {t('workbench.doc.rail.processLoadFailed')}
                                    <button
                                        type="button"
                                        onClick={() => void loadTrace()}
                                        className="ml-2 rounded border border-rose-200 px-2 py-0.5 hover:bg-rose-50"
                                    >
                                        {t('common.retry')}
                                    </button>
                                </div>
                            ) : (
                                <DocTraceTimeline steps={steps ?? []} />
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export default DocAiRail
