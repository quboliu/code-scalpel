'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, Loader2, MessageSquarePlus, Send, Sparkles, X } from 'lucide-react'
import type { DocCreationProposal } from '@/lib/api'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { DocContextTray, type DocContextValue } from './DocContextTray'
import { useDocCreationChat, type DocChatMessage } from './useDocCreationChat'

/**
 * AI 创作助手副栏（S-3）。
 *
 * 对话流接入 doc-creation 闭环：下达创作指令 → 助手返回 proposal →
 * 卡内 preview + Accept/Reject。接受即 applyProposal 回写文档。
 * 说明：S-3 的 proposal 评审在副栏内预览整段套用；S-5 升级为文档内行内 diff。
 */

export interface DocAiRailProps {
    documentId: string | null
    onDocumentUpdated?: (markdown: string) => void
}

export function DocAiRail({ documentId, onDocumentUpdated }: DocAiRailProps) {
    const [context, setContext] = useState<DocContextValue>({ projects: [], template: null })
    const { messages, busy, send, accept, reject } = useDocCreationChat({
        documentId,
        onDocumentUpdated,
        sourceProjectIds: context.projects.map((p) => p.id),
        templateVersionId: context.template?.id,
    })
    const [draft, setDraft] = useState('')
    const listRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
    }, [messages])

    const submit = () => {
        if (!draft.trim() || busy || !documentId) return
        void send(draft)
        setDraft('')
    }

    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 border-b border-black/[0.06] px-4 py-3">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-semibold text-neutral-800">AI 创作助手</span>
            </div>

            <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-auto px-3 py-4">
                {messages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                        <MessageSquarePlus className="h-8 w-8 text-neutral-300" />
                        <p className="text-sm text-neutral-400">描述你想创作或修改的内容</p>
                        <p className="text-xs text-neutral-300">例如「为这个文档写一段项目简介」</p>
                    </div>
                ) : (
                    messages.map((m) => (
                        <MessageRow key={m.id} message={m} onAccept={accept} onReject={reject} />
                    ))
                )}
            </div>

            <div className="border-t border-black/[0.06] p-3">
                {!documentId && (
                    <p className="mb-2 text-center text-xs text-amber-600">尚未选择文档，无法创作</p>
                )}
                <DocContextTray value={context} onChange={setContext} />
                <div className="mt-2 flex items-end gap-2 rounded-xl border border-black/10 bg-white p-2 focus-within:border-blue-300">
                    <textarea
                        rows={2}
                        value={draft}
                        disabled={!documentId || busy}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                submit()
                            }
                        }}
                        placeholder="描述你想创作或修改的内容…（Enter 发送，Shift+Enter 换行）"
                        className="min-h-0 flex-1 resize-none bg-transparent px-1 text-sm text-neutral-700 placeholder:text-neutral-300 focus:outline-none disabled:opacity-50"
                    />
                    <button
                        type="button"
                        onClick={submit}
                        disabled={!draft.trim() || busy || !documentId}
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
                    {message.status === 'applying' ? '处理中…' : message.content}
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
                            采纳
                        </button>
                        <button
                            type="button"
                            onClick={() => onReject(message.id, message.proposal!)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-50"
                        >
                            <X className="h-3.5 w-3.5" />
                            拒绝
                        </button>
                    </div>
                    {message.error && <p className="text-xs text-rose-600">{message.error}</p>}
                </div>
            )}

            {message.status === 'applied' && (
                <p className="inline-flex items-center gap-1.5 text-sm text-emerald-600">
                    <Check className="h-4 w-4" />
                    已采纳，文档已更新
                </p>
            )}
            {message.status === 'rejected' && <p className="text-sm text-neutral-400">已拒绝该提案</p>}
            {message.status === 'conflicted' && (
                <p className="inline-flex items-center gap-1.5 text-sm text-amber-600">
                    <AlertTriangle className="h-4 w-4" />
                    {message.content || '提案已失效，请重新生成'}
                </p>
            )}
            {message.status === 'error' && (
                <p className="text-sm text-rose-600">生成失败：{message.error}</p>
            )}
        </div>
    )
}

export default DocAiRail
