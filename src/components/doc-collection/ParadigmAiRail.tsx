'use client'

import { useEffect, useRef, useState } from 'react'
import {
    Check,
    ChevronDown,
    ChevronRight,
    Loader2,
    MessageSquarePlus,
    Send,
    Sparkles,
} from 'lucide-react'
import {
    api,
    type ParadigmTurnSelectedSource,
    type SourceDocumentItem,
} from '@/lib/api'
import { Button } from '@/components/ui/button'
import { SourceDocumentPickerDialog } from '@/components/doc-collection/SourceDocumentPickerDialog'
import { errorMessage } from './paradigmMarkdown'

type ParadigmChatMessage = {
    id: string
    role: 'user' | 'assistant'
    content: string
    status?: 'generating' | 'ready' | 'error'
    selectedSources?: ParadigmTurnSelectedSource[]
    error?: string
}

export function ParadigmAiRail({
    currentMarkdown,
    hasCandidate,
    onCandidate,
    onAcceptCandidate,
    onDiscardCandidate,
}: {
    currentMarkdown: string
    hasCandidate: boolean
    onCandidate: (markdown: string) => void
    onAcceptCandidate: () => void
    onDiscardCandidate: () => void
}) {
    const [messages, setMessages] = useState<ParadigmChatMessage[]>([])
    const [draft, setDraft] = useState('')
    const [selectedDocs, setSelectedDocs] = useState<SourceDocumentItem[]>([])
    const [autoSelect, setAutoSelect] = useState(false)
    const [busy, setBusy] = useState(false)
    const listRef = useRef<HTMLDivElement | null>(null)
    const seq = useRef(0)
    const nextId = () => `p${++seq.current}`

    useEffect(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
    }, [messages])

    const patchMessage = (id: string, patch: Partial<ParadigmChatMessage>) => {
        setMessages((prev) => prev.map((message) => (message.id === id ? { ...message, ...patch } : message)))
    }

    const submit = async () => {
        const text = draft.trim()
        if (!text || busy) return
        const userId = nextId()
        const assistantId = nextId()
        const selectedIds = selectedDocs.map((doc) => doc.id)
        setMessages((prev) => [
            ...prev,
            { id: userId, role: 'user', content: text },
            { id: assistantId, role: 'assistant', content: '正在生成候选范式，LLM 调用可能需要 30-90 秒。', status: 'generating' },
        ])
        setDraft('')
        setBusy(true)

        try {
            const response = await api.docCreation.paradigmTurn({
                current_markdown: currentMarkdown,
                message: text,
                ...(selectedIds.length > 0 ? { source_document_ids: selectedIds } : {}),
                ...(selectedIds.length === 0 && autoSelect ? { mode: 'auto' as const } : {}),
            })
            const candidateMarkdown = response.candidate_markdown?.trim()
            if (candidateMarkdown) {
                onCandidate(candidateMarkdown)
            }
            patchMessage(assistantId, {
                status: 'ready',
                content: response.assistant_text || (candidateMarkdown ? '已生成候选范式。' : '本轮没有生成新的候选范式。'),
                selectedSources: response.selected_sources ?? [],
            })
        } catch (error) {
            patchMessage(assistantId, { status: 'error', error: errorMessage(error, '蒸馏失败') })
        } finally {
            setBusy(false)
        }
    }

    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 border-b border-black/[0.06] px-4 py-3">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-semibold text-neutral-800">范式蒸馏对话</span>
            </div>

            {hasCandidate ? (
                <div className="border-b border-amber-200 bg-amber-50 px-3 py-3">
                    <p className="text-sm font-semibold text-amber-900">候选范式待评审</p>
                    <div className="mt-2 flex items-center gap-2">
                        <Button type="button" size="sm" onClick={onAcceptCandidate} className="gap-1.5">
                            <Check className="h-3.5 w-3.5" />
                            采纳
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={onDiscardCandidate}>
                            丢弃
                        </Button>
                    </div>
                </div>
            ) : null}

            <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-auto px-3 py-4">
                {messages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                        <MessageSquarePlus className="h-8 w-8 text-neutral-300" />
                        <p className="text-sm text-neutral-400">用对话蒸馏或精修写作范式</p>
                    </div>
                ) : (
                    messages.map((message) => <ParadigmMessageRow key={message.id} message={message} />)
                )}
            </div>

            <div className="border-t border-black/[0.06] p-3">
                <SourceDocumentPickerDialog value={selectedDocs} onChange={setSelectedDocs} />
                <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-neutral-400">
                    <span>
                        {selectedDocs.length > 0
                            ? `按已选 ${selectedDocs.length} 篇文档蒸馏`
                            : autoSelect
                                ? '未勾选时让 agent 自选文档'
                                : '未勾选时精修当前 Markdown'}
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-neutral-500">
                        <input
                            type="checkbox"
                            checked={autoSelect}
                            disabled={selectedDocs.length > 0 || busy}
                            onChange={(event) => setAutoSelect(event.target.checked)}
                            className="h-3.5 w-3.5 rounded border-border"
                        />
                        自动选材
                    </label>
                </div>
                <div className="mt-2 flex items-end gap-2 rounded-xl border border-black/10 bg-white p-2 focus-within:border-blue-300">
                    <textarea
                        rows={3}
                        value={draft}
                        disabled={busy}
                        onChange={(event) => setDraft(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.shiftKey) {
                                event.preventDefault()
                                void submit()
                            }
                        }}
                        placeholder="描述要提炼、改写或加强的范式方向"
                        className="min-h-0 flex-1 resize-none bg-transparent px-1 text-sm text-neutral-700 placeholder:text-neutral-300 focus:outline-none disabled:opacity-50"
                    />
                    <button
                        type="button"
                        onClick={() => void submit()}
                        disabled={!draft.trim() || busy}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white transition hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400"
                    >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </button>
                </div>
            </div>
        </div>
    )
}

function ParadigmMessageRow({ message }: { message: ParadigmChatMessage }) {
    const [sourcesOpen, setSourcesOpen] = useState(false)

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
            {message.status === 'generating' ? (
                <div className="flex items-center gap-2 text-sm text-neutral-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {message.content}
                </div>
            ) : null}
            {message.status === 'ready' ? (
                <div className="space-y-2.5">
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-800">{message.content}</p>
                    {message.selectedSources?.length ? (
                        <div className="border-t border-black/[0.04] pt-2">
                            <button
                                type="button"
                                onClick={() => setSourcesOpen((value) => !value)}
                                className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-700"
                            >
                                {sourcesOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                自动选用的文档：{message.selectedSources.length}
                            </button>
                            {sourcesOpen ? (
                                <div className="mt-2 space-y-2">
                                    {message.selectedSources.map((source) => (
                                        <div key={source.id} className="rounded-lg bg-neutral-50 p-2">
                                            <p className="line-clamp-1 text-xs font-medium text-neutral-700">{source.title}</p>
                                            {source.reason ? (
                                                <p className="mt-1 text-xs leading-relaxed text-neutral-500">{source.reason}</p>
                                            ) : null}
                                        </div>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            ) : null}
            {message.status === 'error' ? (
                <p className="text-sm text-rose-600">{message.error || '蒸馏失败'}</p>
            ) : null}
        </div>
    )
}
