'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Send, Sparkles, Trash2 } from 'lucide-react'
import { useDrawingStore } from '../store/drawing-store'
import { useSyncEngine } from '../store/sync-engine'
import type { ChatMessage } from '@/app/(dashboard)/draw/_legacy/lib/drawing/types'

interface StreamState {
    isStreaming: boolean
    partialContent: string
}

export function ChatPanel() {
    const [input, setInput] = useState('')
    const [streamState, setStreamState] = useState<StreamState>({
        isStreaming: false,
        partialContent: '',
    })
    const scrollRef = useRef<HTMLDivElement>(null)
    const abortRef = useRef<AbortController | null>(null)

    const {
        chatMessages,
        addChatMessage,
        isChatLoading,
        setChatLoading,
        code,
        format,
        setCode,
    } = useDrawingStore()
    const { syncCodeToCanvas } = useSyncEngine()

    // Auto-scroll on new messages
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight
        }
    }, [chatMessages, streamState.partialContent])

    const handleToolResult = useCallback(
        (toolName: string, args: Record<string, any>) => {
            if (
                (toolName === 'create_diagram' ||
                    toolName === 'edit_diagram' ||
                    toolName === 'style_diagram') &&
                args.mermaid_code
            ) {
                setCode(args.mermaid_code)
                void syncCodeToCanvas(args.mermaid_code)
            } else if (toolName === 'convert_format' && args.target_format === 'mermaid') {
                setCode(args.output)
                void syncCodeToCanvas(args.output)
            }
        },
        [setCode, syncCodeToCanvas],
    )

    const handleSend = useCallback(async () => {
        const trimmed = input.trim()
        if (!trimmed || isChatLoading) return

        const userMsg: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'user',
            content: trimmed,
            timestamp: Date.now(),
        }
        addChatMessage(userMsg)
        setInput('')
        setChatLoading(true)
        setStreamState({ isStreaming: true, partialContent: '' })

        // Build messages for the API (convert our ChatMessage[] to the format expected by Vercel AI SDK)
        const apiMessages = [
            ...chatMessages.map((m) => ({ role: m.role, content: m.content })),
            { role: 'user' as const, content: trimmed },
        ]

        const controller = new AbortController()
        abortRef.current = controller

        try {
            const res = await fetch('/api/draw/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    messages: apiMessages,
                    currentDiagramCode: format === 'mermaid' ? code : null,
                }),
                signal: controller.signal,
            })

            if (!res.ok) {
                throw new Error(`API error: ${res.status}`)
            }

            const reader = res.body?.getReader()
            if (!reader) throw new Error('No response body')

            const decoder = new TextDecoder()
            let fullContent = ''
            let buffer = ''

            while (true) {
                const { done, value } = await reader.read()
                if (done) break

                buffer += decoder.decode(value, { stream: true })

                // Parse Vercel AI SDK data stream format
                const lines = buffer.split('\n')
                buffer = lines.pop() || '' // Keep incomplete line in buffer

                for (const line of lines) {
                    if (!line.trim()) continue

                    // Vercel AI SDK data stream protocol:
                    // 0: text chunk
                    // 9: tool call
                    // a: tool result
                    const typeCode = line.charAt(0)
                    const colonIdx = line.indexOf(':')
                    if (colonIdx === -1) continue

                    const payload = line.slice(colonIdx + 1)

                    if (typeCode === '0') {
                        // Text delta
                        try {
                            const text = JSON.parse(payload) as string
                            fullContent += text
                            setStreamState({ isStreaming: true, partialContent: fullContent })
                        } catch {
                            // Not valid JSON text chunk
                        }
                    } else if (typeCode === '9') {
                        // Tool call — parse and handle
                        try {
                            const toolCall = JSON.parse(payload) as {
                                toolCallId: string
                                toolName: string
                                args: Record<string, any>
                            }
                            handleToolResult(toolCall.toolName, toolCall.args)
                        } catch {
                            // Ignore parse errors
                        }
                    }
                }
            }

            // Add the assistant message
            const assistantMsg: ChatMessage = {
                id: crypto.randomUUID(),
                role: 'assistant',
                content: fullContent || '(Diagram updated)',
                timestamp: Date.now(),
            }
            addChatMessage(assistantMsg)
        } catch (err: any) {
            if (err.name === 'AbortError') return

            // Fallback: if API is not configured, provide helpful message
            const errorMsg: ChatMessage = {
                id: crypto.randomUUID(),
                role: 'assistant',
                content: isApiConfigError(err)
                    ? 'AI is not configured yet. Set `DRAW_AI_API_KEY` and `DRAW_AI_BASE_URL` in your .env file.\n\n' +
                      'Supported providers: OpenAI, DeepSeek, Ollama, or any OpenAI-compatible API.\n\n' +
                      'You can still edit diagrams using the Mermaid code editor or drag elements on the canvas.'
                    : `Error: ${err.message}`,
                timestamp: Date.now(),
            }
            addChatMessage(errorMsg)
        } finally {
            setChatLoading(false)
            setStreamState({ isStreaming: false, partialContent: '' })
            abortRef.current = null
        }
    }, [
        input,
        isChatLoading,
        chatMessages,
        code,
        format,
        addChatMessage,
        setChatLoading,
        handleToolResult,
    ])

    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSend()
            }
        },
        [handleSend],
    )

    const handleStop = useCallback(() => {
        abortRef.current?.abort()
        setChatLoading(false)
        setStreamState({ isStreaming: false, partialContent: '' })
    }, [setChatLoading])

    const handleClearChat = useCallback(() => {
        useDrawingStore.setState({ chatMessages: [] })
    }, [])

    return (
        <div className="flex h-full flex-col border-l border-border bg-background">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
                <div>
                    <h3 className="flex items-center gap-1 text-xs font-semibold text-foreground">
                        <Sparkles className="h-3 w-3" />
                        AI Assistant
                    </h3>
                    <p className="text-[10px] text-muted-foreground">Describe what you want to draw</p>
                </div>
                {chatMessages.length > 0 && (
                    <button
                        onClick={handleClearChat}
                        title="Clear chat"
                        className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <Trash2 className="h-3 w-3" />
                    </button>
                )}
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3">
                {chatMessages.length === 0 && !streamState.isStreaming && (
                    <div className="space-y-3 pt-8">
                        <p className="text-center text-xs text-muted-foreground">
                            Describe a diagram and I&apos;ll create it for you
                        </p>
                        <div className="space-y-1.5">
                            {SUGGESTIONS.map((s) => (
                                <button
                                    key={s}
                                    onClick={() => setInput(s)}
                                    className="block w-full rounded-lg border border-border px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground"
                                >
                                    {s}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {chatMessages.map((msg) => (
                    <MessageBubble key={msg.id} message={msg} />
                ))}

                {/* Streaming content */}
                {streamState.isStreaming && streamState.partialContent && (
                    <div className="flex justify-start">
                        <div className="max-w-[85%] rounded-lg bg-muted px-3 py-2 text-sm text-foreground">
                            <p className="whitespace-pre-wrap">{streamState.partialContent}</p>
                            <span className="inline-block h-3 w-1 animate-pulse bg-foreground" />
                        </div>
                    </div>
                )}

                {isChatLoading && !streamState.partialContent && (
                    <div className="flex justify-start">
                        <div className="rounded-lg bg-muted px-3 py-2">
                            <div className="flex gap-1">
                                <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground" />
                                <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:0.2s]" />
                                <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:0.4s]" />
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Input */}
            <div className="border-t border-border p-3">
                <div className="flex items-end gap-2">
                    <textarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Describe a diagram..."
                        rows={2}
                        className="flex-1 resize-none rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
                    />
                    {isChatLoading ? (
                        <button
                            onClick={handleStop}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-muted"
                        >
                            <div className="h-3 w-3 rounded-sm bg-current" />
                        </button>
                    ) : (
                        <button
                            onClick={handleSend}
                            disabled={!input.trim()}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-foreground text-background transition-opacity disabled:opacity-30"
                        >
                            <Send className="h-4 w-4" />
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}

function MessageBubble({ message }: { message: ChatMessage }) {
    const isUser = message.role === 'user'
    return (
        <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
            <div
                className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                    isUser
                        ? 'bg-foreground text-background'
                        : 'bg-muted text-foreground'
                }`}
            >
                <p className="whitespace-pre-wrap">{message.content}</p>
            </div>
        </div>
    )
}

function isApiConfigError(err: any): boolean {
    const msg = String(err?.message || '')
    return (
        msg.includes('401') ||
        msg.includes('403') ||
        msg.includes('API error') ||
        msg.includes('fetch failed') ||
        msg.includes('ECONNREFUSED')
    )
}

const SUGGESTIONS = [
    'Draw a user login flow diagram',
    'Create an architecture diagram for a microservice system',
    'Design a database ER diagram for an e-commerce app',
    'Show a CI/CD pipeline flow',
]
