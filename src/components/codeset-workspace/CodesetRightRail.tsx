'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Loader2, MessageSquare, Plus, Send, StickyNote, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { ChatMessage } from '@/components/cody/chat-message'
import { StreamingMessage } from '@/components/cody/streaming-message'
import { api, type CodeAnnotation, type CodyMessage } from '@/lib/api'
import { cn, formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { useAuthStore } from '@/stores/useAuthStore'
import { useCodyPageContextStore } from '@/stores/useCodyPageContextStore'

export type CodesetRightRailTab = 'annotations' | 'cody'
export type CodesetRailSurface = 'profile' | 'code' | 'space'

export interface CodeSelectionRange {
    startLine: number
    endLine: number
    selectedText: string
}

export interface CodesetCodyContext {
    surface: CodesetRailSurface
    title?: string
    subtitle?: string
    projectName?: string
    activePath?: string
    referenceKind?: 'file'
}

type CodesetCodyStreamState = {
    textDelta: string
    toolUses: Map<string, any>
    toolResults: Map<string, any>
    thinkingDelta: string
    status: 'idle' | 'connecting' | 'streaming' | 'done' | 'failed'
    result: string | null
    error: string | null
}

interface CodesetRightRailProps {
    projectId: string
    activePath: string
    selection: CodeSelectionRange | null
    activeTab: CodesetRightRailTab
    onTabChange: (tab: CodesetRightRailTab) => void
    onClose: () => void
    annotationsEnabled?: boolean
    codyContext?: CodesetCodyContext
}

const initialCodyStream: CodesetCodyStreamState = {
    textDelta: '',
    toolUses: new Map(),
    toolResults: new Map(),
    thinkingDelta: '',
    status: 'idle',
    result: null,
    error: null,
}

function rangeLabel(annotation: Pick<CodeAnnotation, 'start_line' | 'end_line'>) {
    return annotation.start_line === annotation.end_line
        ? `L${annotation.start_line}`
        : `L${annotation.start_line}-L${annotation.end_line}`
}

function selectionLabel(selection: CodeSelectionRange | null, zh: boolean) {
    if (!selection) return zh ? '未选择代码' : 'No selection'
    return selection.startLine === selection.endLine
        ? `L${selection.startLine}`
        : `L${selection.startLine}-L${selection.endLine}`
}

function CodeAnnotationsPanel({
    projectId,
    activePath,
    selection,
}: {
    projectId: string
    activePath: string
    selection: CodeSelectionRange | null
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const queryClient = useQueryClient()
    const [body, setBody] = useState('')

    const annotationsQuery = useQuery({
        queryKey: ['code-annotations', projectId, activePath],
        queryFn: () => api.codeAnnotations.list(projectId, activePath),
        enabled: !!activePath,
        staleTime: 20_000,
    })

    const annotationKey = ['code-annotations', projectId, activePath]
    const createMutation = useMutation({
        mutationFn: () => {
            if (!activePath || !selection) throw new Error(zh ? '请先选择代码范围' : 'Select a code range first')
            return api.codeAnnotations.create(projectId, {
                file_path: activePath,
                start_line: selection.startLine,
                end_line: selection.endLine,
                body_markdown: body.trim(),
            })
        },
        onSuccess: () => {
            setBody('')
            queryClient.invalidateQueries({ queryKey: annotationKey })
            toast.success(zh ? '批注已保存' : 'Annotation saved')
        },
        onError: (err) => {
            toast.error(err instanceof Error ? err.message : (zh ? '批注保存失败' : 'Failed to save annotation'))
        },
    })

    const updateMutation = useMutation({
        mutationFn: ({ annotation, status }: { annotation: CodeAnnotation; status: 'open' | 'resolved' }) =>
            api.codeAnnotations.update(projectId, annotation.id, { status }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: annotationKey })
        },
    })

    const deleteMutation = useMutation({
        mutationFn: (annotation: CodeAnnotation) => api.codeAnnotations.remove(projectId, annotation.id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: annotationKey })
            toast.success(zh ? '批注已删除' : 'Annotation deleted')
        },
    })

    const items = annotationsQuery.data?.items || []
    const openCount = items.filter((item) => item.status !== 'resolved').length
    const canCreate = !!activePath && !!selection && body.trim().length > 0 && !createMutation.isPending

    return (
        <div className="flex h-full min-h-0 flex-col bg-white">
            <div className="shrink-0 border-b border-gray-100 p-3">
                <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-950">Code Annotation</p>
                        <p className="truncate font-mono text-[11px] text-gray-400">{activePath || (zh ? '未选择文件' : 'No file selected')}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-gray-200 px-2 py-0.5 text-[11px] font-medium text-gray-500">
                        {openCount} open
                    </span>
                </div>

                <div className="mt-3 rounded-lg border border-gray-100 bg-gray-50 p-2">
                    {selection ? (
                        <>
                            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-gray-500">
                                <span>{zh ? '选中范围' : 'Selection'}</span>
                                <span>{selection.startLine === selection.endLine ? `L${selection.startLine}` : `L${selection.startLine}-L${selection.endLine}`}</span>
                            </div>
                            <pre className="mt-1 max-h-20 overflow-hidden whitespace-pre-wrap break-words rounded-md bg-white p-2 font-mono text-[11px] leading-4 text-gray-500">
                                {selection.selectedText.slice(0, 500)}
                            </pre>
                        </>
                    ) : (
                        <p className="text-xs leading-5 text-gray-500">
                            {zh ? '在代码区拖选一段源码后，可在这里创建批注。' : 'Select a source range in the editor to create an annotation here.'}
                        </p>
                    )}
                    <textarea
                        value={body}
                        onChange={(event) => setBody(event.target.value)}
                        disabled={!selection || !activePath}
                        placeholder={zh ? '写下这段代码的设计说明、风险或 TODO...' : 'Write design notes, risk, or TODO for this code range...'}
                        className="mt-2 min-h-[82px] w-full resize-none rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-sm outline-none placeholder:text-gray-400 focus:border-gray-300 focus:ring-2 focus:ring-gray-100 disabled:bg-gray-50"
                    />
                    <Button
                        type="button"
                        size="sm"
                        disabled={!canCreate}
                        onClick={() => createMutation.mutate()}
                        className="mt-2 h-8 w-full gap-1.5 rounded-lg"
                    >
                        {createMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <StickyNote className="h-3.5 w-3.5" />}
                        {zh ? '保存批注' : 'Save annotation'}
                    </Button>
                </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {annotationsQuery.isLoading ? (
                    <div className="flex h-full items-center justify-center text-xs text-gray-400">
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        {zh ? '加载批注' : 'Loading annotations'}
                    </div>
                ) : items.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center px-6 text-center text-xs leading-5 text-gray-400">
                        <StickyNote className="mb-3 h-8 w-8 text-gray-300" />
                        {zh ? '当前文件还没有代码批注。' : 'No annotations for this file yet.'}
                    </div>
                ) : (
                    <div className="space-y-2.5">
                        {items.map((annotation) => {
                            const resolved = annotation.status === 'resolved'
                            const statusPending = updateMutation.isPending && updateMutation.variables?.annotation.id === annotation.id
                            const deletePending = deleteMutation.isPending && deleteMutation.variables?.id === annotation.id
                            return (
                                <article
                                    key={annotation.id}
                                    className={cn(
                                        'rounded-lg border bg-white p-3 shadow-sm',
                                        resolved ? 'border-gray-100 opacity-70' : 'border-gray-200',
                                    )}
                                >
                                    <div className="mb-2 flex items-center gap-2">
                                        <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-gray-600">
                                            {rangeLabel(annotation)}
                                        </span>
                                        <span className={cn(
                                            'rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                                            resolved ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700',
                                        )}>
                                            {resolved ? 'resolved' : 'open'}
                                        </span>
                                        <span className="ml-auto text-[10px] text-gray-400">{formatDate(annotation.updated_at, locale)}</span>
                                    </div>
                                    <MarkdownView
                                        markdown={annotation.body_markdown}
                                        compact
                                        preview
                                        fileLinkBase={`/codesets/${projectId}/files`}
                                        className="codeset-annotation-markdown"
                                    />
                                    <div className="mt-3 flex items-center gap-1.5">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={statusPending}
                                            onClick={() => updateMutation.mutate({ annotation, status: resolved ? 'open' : 'resolved' })}
                                            className="h-7 gap-1 rounded-lg px-2 text-[11px]"
                                        >
                                            {statusPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
                                            {resolved ? (zh ? '重开' : 'Reopen') : (zh ? '解决' : 'Resolve')}
                                        </Button>
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            disabled={deletePending}
                                            onClick={() => deleteMutation.mutate(annotation)}
                                            className="ml-auto h-7 w-7 text-gray-400 hover:bg-red-50 hover:text-red-600"
                                            title={zh ? '删除批注' : 'Delete annotation'}
                                        >
                                            {deletePending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                        </Button>
                                    </div>
                                </article>
                            )
                        })}
                    </div>
                )}
            </div>
        </div>
    )
}

function CodesetCodyPanel({
    projectId,
    activePath,
    selection,
    context,
}: {
    projectId: string
    activePath: string
    selection: CodeSelectionRange | null
    context?: CodesetCodyContext
}) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const authed = useAuthStore((s) => s.isAuthenticated)
    const getPageContextSnapshot = useCodyPageContextStore((s) => s.getSnapshot)
    const requestPageAction = useCodyPageContextStore((s) => s.requestAction)
    const [conversationId, setConversationId] = useState<string | null>(null)
    const [messages, setMessages] = useState<CodyMessage[]>([])
    const [stream, setStream] = useState<CodesetCodyStreamState>(initialCodyStream)
    const [input, setInput] = useState('')
    const [lastPrompt, setLastPrompt] = useState<string | null>(null)
    const [copiedId, setCopiedId] = useState<string | null>(null)
    const runIdRef = useRef(0)
    const listRef = useRef<HTMLDivElement | null>(null)

    const surface = context?.surface || 'code'
    const title = context?.title || (surface === 'space' ? 'Space' : surface === 'profile' ? 'Profile' : 'Code')
    const contextPath = context?.activePath || activePath
    const busy = stream.status === 'connecting' || stream.status === 'streaming'

    const contextSummary = useMemo(() => {
        if (surface === 'code') {
            return contextPath
                ? `${contextPath} · ${selectionLabel(selection, zh)}`
                : (zh ? '当前代码集' : 'Current codeset')
        }
        if (surface === 'space') {
            return contextPath || (zh ? '当前 Space' : 'Current Space')
        }
        return context?.subtitle || contextPath || (zh ? '当前 Profile' : 'Current Profile')
    }, [context?.subtitle, contextPath, selection, surface, zh])

    const buildPageContext = useCallback(() => {
        let base: unknown
        try {
            base = getPageContextSnapshot()
        } catch {
            base = null
        }
        return JSON.stringify({
            base,
            codeset_rail: {
                surface,
                project_id: projectId,
                project_name: context?.projectName,
                active_path: contextPath || undefined,
                selection: selection
                    ? {
                        start_line: selection.startLine,
                        end_line: selection.endLine,
                        selected_text: selection.selectedText.slice(0, 6000),
                    }
                    : undefined,
            },
        })
    }, [context?.projectName, contextPath, getPageContextSnapshot, projectId, selection, surface])

    const references = useMemo(() => {
        const refs: Array<{ kind: string; id: string; label?: string }> = [
            { kind: 'codeset', id: projectId, label: context?.projectName || projectId },
        ]
        if (context?.referenceKind === 'file' && contextPath) {
            refs.push({ kind: 'file', id: contextPath, label: contextPath })
        }
        return refs
    }, [context?.projectName, context?.referenceKind, contextPath, projectId])

    const sendPrompt = useCallback(async (prompt: string, appendUserMessage = true) => {
        const normalized = prompt.trim()
        if (!normalized || busy) return
        const runId = Date.now()
        runIdRef.current = runId
        setLastPrompt(normalized)
        if (appendUserMessage) {
            const userMessage: CodyMessage = {
                id: `codeset-local-user-${runId}`,
                conversation_id: conversationId || '',
                role: 'user',
                content: normalized,
                metadata: JSON.stringify({
                    references: references.map((ref) => ({ kind: ref.kind, label: ref.label || ref.id })),
                    surface,
                }),
                created_at: new Date().toISOString(),
            }
            setMessages((current) => [...current, userMessage])
        }
        setStream({ ...initialCodyStream, status: 'connecting' })

        try {
            let sessionId: string
            let nextConversationId: string | undefined
            if (authed) {
                const response = await api.cody.chat({
                    message: normalized,
                    conversation_id: conversationId || undefined,
                    page_context: buildPageContext(),
                    references,
                })
                sessionId = response.session_id
                nextConversationId = response.conversation_id
            } else {
                const response = await api.cody.publicChat({
                    message: normalized,
                    page_context: buildPageContext(),
                    references,
                })
                sessionId = response.session_id
            }
            if (nextConversationId) {
                setConversationId(nextConversationId)
            }
            setStream((current) => ({ ...current, status: 'streaming' }))

            let fullText = ''
            const streamGen = authed ? api.cody.stream(sessionId) : api.cody.publicStream(sessionId)
            for await (const event of streamGen) {
                if (runIdRef.current !== runId) break
                const { data } = event
                switch (event.event) {
                    case 'text_delta': {
                        const delta = typeof data === 'object' ? (data.text ?? data.delta ?? '') : String(data)
                        fullText += delta
                        setStream((current) => ({ ...current, textDelta: fullText }))
                        break
                    }
                    case 'thinking_delta': {
                        const delta = typeof data === 'object' ? (data.text ?? data.delta ?? '') : String(data)
                        setStream((current) => ({ ...current, thinkingDelta: current.thinkingDelta + delta }))
                        break
                    }
                    case 'tool_use': {
                        setStream((current) => {
                            const toolUses = new Map(current.toolUses)
                            toolUses.set(data.tool_use_id || data.id || `${Date.now()}`, data)
                            return { ...current, toolUses }
                        })
                        if (data.tool_name === 'request_page_action') {
                            try {
                                const rawArgs = data.args
                                const args = typeof rawArgs === 'string' ? JSON.parse(rawArgs) : rawArgs || {}
                                if (typeof args.action_id === 'string' && args.action_id) {
                                    requestPageAction(
                                        args.action_id,
                                        args.params && typeof args.params === 'object' ? args.params : undefined,
                                    )
                                }
                            } catch {
                                // Ignore malformed tool args.
                            }
                        }
                        break
                    }
                    case 'tool_result': {
                        setStream((current) => {
                            const toolResults = new Map(current.toolResults)
                            toolResults.set(data.tool_use_id || data.id || `${Date.now()}`, data)
                            return { ...current, toolResults }
                        })
                        break
                    }
                    case 'session_done': {
                        fullText = data.result || fullText
                        break
                    }
                    case 'error': {
                        throw new Error(data.error || (zh ? 'Cody 响应失败' : 'Cody response failed'))
                    }
                }
            }

            if (runIdRef.current !== runId) return
            if (fullText) {
                const assistantMessage: CodyMessage = {
                    id: `codeset-local-assistant-${Date.now()}`,
                    conversation_id: conversationId || '',
                    role: 'assistant',
                    content: fullText,
                    metadata: JSON.stringify({ surface, session_id: sessionId }),
                    created_at: new Date().toISOString(),
                }
                setMessages((current) => [...current, assistantMessage])
            }
            setStream({ ...initialCodyStream, status: 'done', result: fullText || null })
        } catch (error) {
            if (runIdRef.current !== runId) return
            setStream({
                ...initialCodyStream,
                status: 'failed',
                error: error instanceof Error ? error.message : (zh ? 'Cody 响应失败' : 'Cody response failed'),
            })
        }
    }, [authed, buildPageContext, busy, conversationId, references, requestPageAction, surface, zh])

    useEffect(() => {
        const node = listRef.current
        if (!node) return
        node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' })
    }, [messages, stream.textDelta, stream.status])

    useEffect(() => {
        return () => {
            runIdRef.current += 1
        }
    }, [])

    const submit = () => {
        const prompt = input
        setInput('')
        void sendPrompt(prompt)
    }

    const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            submit()
        }
    }

    const handleCopy = async (text: string, id?: string) => {
        try {
            await navigator.clipboard.writeText(text)
            setCopiedId(id || null)
            window.setTimeout(() => setCopiedId(null), 1200)
        } catch {
            toast.error(zh ? '复制失败' : 'Copy failed')
        }
    }

    const startNew = () => {
        runIdRef.current += 1
        setConversationId(null)
        setMessages([])
        setStream(initialCodyStream)
        setLastPrompt(null)
    }

    const starters = surface === 'code'
        ? [
            zh ? '解释当前文件的核心职责' : 'Explain the current file responsibilities',
            selection ? (zh ? '审查选中代码的风险' : 'Review risks in the selected code') : (zh ? '梳理当前文件的调用关系' : 'Summarize the current file call relationships'),
        ]
        : surface === 'space'
            ? [
                zh ? '总结当前 Space 文档' : 'Summarize the current Space document',
                zh ? '指出这份文档还缺什么' : 'Point out what this document is missing',
            ]
            : [
                zh ? '总结当前 Profile 的关键结论' : 'Summarize the key Profile conclusions',
                zh ? '列出需要回看源码的段落' : 'List sections that need source review',
            ]

    return (
        <div className="flex h-full min-h-0 flex-col bg-white">
            <div className="shrink-0 border-b border-gray-100 px-3 py-3">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <MessageSquare className="h-4 w-4 text-gray-500" />
                            <p className="text-sm font-semibold text-gray-950">Cody</p>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-gray-400" title={contextSummary}>
                            {title} · {contextSummary}
                        </p>
                    </div>
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={startNew}
                        disabled={busy && messages.length === 0}
                        className="h-7 w-7 shrink-0 text-gray-400 hover:bg-gray-100 hover:text-gray-800"
                        title={zh ? '新对话' : 'New chat'}
                    >
                        <Plus className="h-3.5 w-3.5" />
                    </Button>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                    {references.map((ref) => (
                        <span key={`${ref.kind}:${ref.id}`} className="max-w-full truncate rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">
                            @{ref.label || ref.id}
                        </span>
                    ))}
                </div>
            </div>

            <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
                {messages.length === 0 && stream.status === 'idle' ? (
                    <div className="flex h-full flex-col justify-end gap-2">
                        <div className="rounded-lg border border-gray-100 bg-gray-50 p-3 text-xs leading-5 text-gray-500">
                            {zh ? '当前对话只在这个 codeset 右栏内展开。' : 'This chat stays inside the codeset rail.'}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {starters.map((starter) => (
                                <button
                                    key={starter}
                                    type="button"
                                    onClick={() => void sendPrompt(starter)}
                                    className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-500 transition-colors hover:border-gray-300 hover:text-gray-900"
                                >
                                    {starter}
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    <>
                        {messages.map((message) => (
                            <ChatMessage
                                key={message.id}
                                message={message}
                                onCopy={handleCopy}
                                copied={copiedId === message.id}
                            />
                        ))}
                        <StreamingMessage
                            stream={stream}
                            onRetry={lastPrompt ? () => sendPrompt(lastPrompt, false) : undefined}
                        />
                    </>
                )}
            </div>

            <div className="shrink-0 border-t border-gray-100 p-3">
                <div className="rounded-xl border border-gray-200 bg-white p-2 shadow-sm focus-within:border-gray-300 focus-within:ring-2 focus-within:ring-gray-100">
                    <Textarea
                        value={input}
                        onChange={(event) => setInput(event.target.value)}
                        onKeyDown={handleKeyDown}
                        disabled={busy}
                        placeholder={zh ? '问 Cody 当前上下文...' : 'Ask Cody about this context...'}
                        className="min-h-[74px] resize-none border-0 px-1 py-1 text-sm shadow-none ring-0 focus-visible:ring-0 focus-visible:ring-offset-0"
                    />
                    <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate text-[10px] text-gray-400">{selection ? selectionLabel(selection, zh) : contextSummary}</span>
                        <Button
                            type="button"
                            size="sm"
                            onClick={submit}
                            disabled={busy || input.trim().length === 0}
                            className="h-7 gap-1 rounded-lg px-2 text-[11px]"
                        >
                            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                            {zh ? '发送' : 'Send'}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    )
}

export function CodesetRightRail({
    projectId,
    activePath,
    selection,
    activeTab,
    onTabChange,
    onClose,
    annotationsEnabled = true,
    codyContext,
}: CodesetRightRailProps) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const tabs = useMemo(() => {
        const next: Array<{ key: CodesetRightRailTab; label: string; icon: typeof StickyNote }> = []
        if (annotationsEnabled) next.push({ key: 'annotations', label: zh ? '批注' : 'Notes', icon: StickyNote })
        next.push({ key: 'cody', label: 'Cody', icon: MessageSquare })
        return next
    }, [annotationsEnabled, zh])
    const selectedTab = tabs.some((tab) => tab.key === activeTab) ? activeTab : tabs[0]?.key || 'cody'

    return (
        <aside className="flex h-full w-[min(28rem,92vw)] shrink-0 flex-col border-l border-gray-100 bg-white">
            <div className="flex h-12 shrink-0 items-center gap-2 border-b border-gray-100 px-3">
                <div className="flex min-w-0 flex-1 items-center rounded-lg bg-gray-100 p-0.5">
                    {tabs.map(({ key, label, icon: Icon }) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => onTabChange(key)}
                            className={cn(
                                'inline-flex h-7 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-[12px] font-semibold transition-colors',
                                selectedTab === key
                                    ? 'bg-white text-gray-950 shadow-sm'
                                    : 'text-gray-500 hover:text-gray-900',
                            )}
                        >
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{label}</span>
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
                    aria-label={zh ? '关闭右栏' : 'Close rail'}
                >
                    <X className="h-4 w-4" />
                </button>
            </div>

            <div className="min-h-0 flex-1">
                {selectedTab === 'annotations' && annotationsEnabled ? (
                    <CodeAnnotationsPanel projectId={projectId} activePath={activePath} selection={selection} />
                ) : (
                    <CodesetCodyPanel
                        projectId={projectId}
                        activePath={activePath}
                        selection={selection}
                        context={codyContext}
                    />
                )}
            </div>
        </aside>
    )
}
