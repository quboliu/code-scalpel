'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, MessageSquare, Plus, Send, X } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Composer } from '@/components/composer'
import type { ComposerCommand, ComposerReference } from '@/components/composer'
import { buildCodyRegistry } from '@/components/cody/codyRegistry'
import { ChatMessage } from '@/components/cody/chat-message'
import { StreamingMessage } from '@/components/cody/streaming-message'
import { api, type CodyMessage } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { useAuthStore } from '@/stores/useAuthStore'
import { useCodyPageContextStore } from '@/stores/useCodyPageContextStore'

type CodesetChatStreamState = {
    textDelta: string
    toolUses: Map<string, any>
    toolResults: Map<string, any>
    thinkingDelta: string
    status: 'idle' | 'connecting' | 'streaming' | 'done' | 'failed'
    result: string | null
    error: string | null
}

interface CodesetChatSidebarProps {
    projectId: string
    projectName?: string
    onClose: () => void
}

const initialStream: CodesetChatStreamState = {
    textDelta: '',
    toolUses: new Map(),
    toolResults: new Map(),
    thinkingDelta: '',
    status: 'idle',
    result: null,
    error: null,
}

export function CodesetChatSidebar({
    projectId,
    projectName,
    onClose,
}: CodesetChatSidebarProps) {
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const authed = useAuthStore((s) => s.isAuthenticated)
    const snapshot = useCodyPageContextStore((s) => s.context)
    const getPageContextSnapshot = useCodyPageContextStore((s) => s.getSnapshot)
    const requestPageAction = useCodyPageContextStore((s) => s.requestAction)
    const [conversationId, setConversationId] = useState<string | null>(null)
    const [messages, setMessages] = useState<CodyMessage[]>([])
    const [stream, setStream] = useState<CodesetChatStreamState>(initialStream)
    const [input, setInput] = useState('')
    const [composerRefs, setComposerRefs] = useState<ComposerReference[]>([])
    const [composerCommand, setComposerCommand] = useState<ComposerCommand | null>(null)
    const [lastPrompt, setLastPrompt] = useState<string | null>(null)
    const [copiedId, setCopiedId] = useState<string | null>(null)
    const runIdRef = useRef(0)
    const listRef = useRef<HTMLDivElement | null>(null)

    const busy = stream.status === 'connecting' || stream.status === 'streaming'
    const title = snapshot.title || (zh ? '当前页面' : 'Current page')
    const resources = useMemo(() => snapshot.resources || [], [snapshot.resources])
    const contextSummary = useMemo(() => {
        const current = resources
            .filter((item) => item.type !== 'codeset')
            .map((item) => item.name || item.path || item.id)
            .filter(Boolean)
            .slice(0, 2)
            .join(' · ')
        return current || snapshot.description || projectName || projectId
    }, [projectId, projectName, resources, snapshot.description])

    const defaultReferences = useMemo((): ComposerReference[] => {
        const refs: ComposerReference[] = [
            { kind: 'codeset', id: projectId, label: projectName || projectId },
        ]
        for (const resource of resources) {
            const path = typeof resource.path === 'string' ? resource.path : undefined
            const id = typeof resource.id === 'string' ? resource.id : path
            if (resource.type === 'source_file' && id) {
                refs.push({ kind: 'file', id, label: resource.name || path || id })
            }
        }
        return refs
    }, [projectId, projectName, resources])

    useEffect(() => {
        setComposerRefs(defaultReferences)
    }, [defaultReferences])

    const buildPageContext = useCallback(() => {
        let currentSnapshot: unknown
        try {
            currentSnapshot = getPageContextSnapshot()
        } catch {
            currentSnapshot = null
        }
        return JSON.stringify({
            base: currentSnapshot,
            codeset_chat: {
                project_id: projectId,
                project_name: projectName,
            },
        })
    }, [getPageContextSnapshot, projectId, projectName])

    const sendPrompt = useCallback(async (prompt: string, appendUserMessage = true) => {
        const normalized = prompt.trim()
        if (!normalized || busy) return
        const runId = Date.now()
        runIdRef.current = runId
        setLastPrompt(normalized)
        if (appendUserMessage) {
            setMessages((current) => [
                ...current,
                {
                    id: `codeset-chat-user-${runId}`,
                    conversation_id: conversationId || '',
                    role: 'user',
                    content: normalized,
                    metadata: JSON.stringify({
                        references: composerRefs.map((ref) => ({ kind: ref.kind, label: ref.label || ref.id })),
                        surface: 'codeset-chat',
                    }),
                    created_at: new Date().toISOString(),
                },
            ])
        }
        setStream({ ...initialStream, status: 'connecting' })

        try {
            let sessionId: string
            let nextConversationId: string | undefined
            if (authed) {
                const response = await api.cody.chat({
                    message: normalized,
                    conversation_id: conversationId || undefined,
                    page_context: buildPageContext(),
                    references: composerRefs,
                })
                sessionId = response.session_id
                nextConversationId = response.conversation_id
            } else {
                const response = await api.cody.publicChat({
                    message: normalized,
                    page_context: buildPageContext(),
                    references: composerRefs,
                })
                sessionId = response.session_id
            }
            if (nextConversationId) setConversationId(nextConversationId)
            setStream((current) => ({ ...current, status: 'streaming' }))

            let fullText = ''
            const streamGen = authed ? api.cody.stream(sessionId) : api.cody.publicStream(sessionId)
            for await (const event of streamGen) {
                if (runIdRef.current !== runId) break
                const data = (event.data ?? {}) as Record<string, any>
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
                setMessages((current) => [
                    ...current,
                    {
                        id: `codeset-chat-assistant-${Date.now()}`,
                        conversation_id: conversationId || '',
                        role: 'assistant',
                        content: fullText,
                        metadata: JSON.stringify({ surface: 'codeset-chat', session_id: sessionId }),
                        created_at: new Date().toISOString(),
                    },
                ])
            }
            setStream({ ...initialStream, status: 'done', result: fullText || null })
        } catch (error) {
            if (runIdRef.current !== runId) return
            setStream({
                ...initialStream,
                status: 'failed',
                error: error instanceof Error ? error.message : (zh ? 'Cody 响应失败' : 'Cody response failed'),
            })
        }
    }, [authed, buildPageContext, busy, composerRefs, conversationId, requestPageAction, zh])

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

    const submit = useCallback(() => {
        const prompt = input
        setInput('')
        setComposerCommand(null)
        void sendPrompt(prompt)
    }, [input, sendPrompt])

    const handleCopy = async (text: string, id?: string) => {
        try {
            await navigator.clipboard.writeText(text)
            setCopiedId(id || null)
            window.setTimeout(() => setCopiedId(null), 1200)
        } catch {
            toast.error(zh ? '复制失败' : 'Copy failed')
        }
    }

    const startNewConversation = useCallback(() => {
        runIdRef.current += 1
        setConversationId(null)
        setMessages([])
        setStream(initialStream)
        setLastPrompt(null)
        setInput('')
        setComposerCommand(null)
        setComposerRefs(defaultReferences)
    }, [defaultReferences])

    const handleComposerClear = useCallback((): boolean => {
        startNewConversation()
        return true
    }, [startNewConversation])

    const codesetChatRegistry = useMemo(
        () =>
            buildCodyRegistry({
                labels: {
                    codeset: zh ? '代码集' : 'Codeset',
                    diagramSet: zh ? '图集' : 'Diagram set',
                    document: zh ? '文档' : 'Document',
                    writingParadigm: zh ? '写作范式' : 'Writing paradigm',
                    diagramParadigm: zh ? '图范式' : 'Diagram paradigm',
                    file: zh ? '文件' : 'File',
                    cmdClear: zh ? '清空对话' : 'Clear conversation',
                },
                onClear: handleComposerClear,
            }),
        [zh, handleComposerClear],
    )

    const starters = useMemo(() => {
        if (snapshot.module === 'codeset-files') {
            return [
                zh ? '解释当前打开的源码文件' : 'Explain the current source file',
                zh ? '梳理当前文件和项目其他部分的关系' : 'Map this file to the rest of the project',
            ]
        }
        if (snapshot.module === 'codeset-space') {
            return [
                zh ? '总结当前 Space 文档' : 'Summarize the current Space document',
                zh ? '指出这份文档还缺什么' : 'Point out what this document is missing',
            ]
        }
        if (snapshot.module === 'codeset-graph') {
            return [
                zh ? '解释当前图谱视图在表达什么' : 'Explain what this graph view is showing',
                zh ? '帮我找关键模块和依赖风险' : 'Find key modules and dependency risks',
            ]
        }
        return [
            zh ? '总结当前 Profile 的关键结论' : 'Summarize the key Profile conclusions',
            zh ? '列出需要回看源码的段落' : 'List sections that need source review',
        ]
    }, [snapshot.module, zh])

    return (
        <aside className="flex h-full w-[min(26rem,92vw)] shrink-0 flex-col border-l border-gray-100 bg-white">
            <header className="flex h-12 shrink-0 items-center gap-3 border-b border-gray-100 px-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-700">
                    <MessageSquare className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm font-semibold text-gray-950">Chat</h2>
                    <p className="truncate text-[11px] text-gray-400" title={`${title} · ${contextSummary}`}>
                        {title} · {contextSummary}
                    </p>
                </div>
                <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => startNewConversation()}
                    disabled={busy && messages.length === 0}
                    className="h-7 w-7 shrink-0 text-gray-400 hover:bg-gray-100 hover:text-gray-800"
                    title={zh ? '新对话' : 'New chat'}
                >
                    <Plus className="h-3.5 w-3.5" />
                </Button>
                <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={onClose}
                    className="h-7 w-7 shrink-0 text-gray-400 hover:bg-gray-100 hover:text-gray-800"
                    title={zh ? '关闭对话侧栏' : 'Close chat sidebar'}
                >
                    <X className="h-3.5 w-3.5" />
                </Button>
            </header>

            <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
                {messages.length === 0 && stream.status === 'idle' ? (
                    <div className="flex h-full flex-col justify-end gap-2">
                        <div className="flex flex-wrap gap-1.5">
                            {starters.map((starter) => (
                                <button
                                    key={starter}
                                    type="button"
                                    onClick={() => void sendPrompt(starter)}
                                    className="rounded-full bg-gray-50 px-2.5 py-1 text-[11px] font-medium text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900"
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
                    <Composer
                        registry={codesetChatRegistry}
                        value={input}
                        references={composerRefs}
                        command={composerCommand}
                        onChange={setInput}
                        onReferencesChange={setComposerRefs}
                        onCommandChange={setComposerCommand}
                        onSubmit={submit}
                        disabled={busy}
                        placeholder={zh ? '问当前页面... 输入 @ 引用资源 / 调用命令' : 'Ask about this page... Type @ to reference, / for commands'}
                        variant="compact"
                    />
                    <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate text-[10px] text-gray-400">{contextSummary}</span>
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
        </aside>
    )
}
