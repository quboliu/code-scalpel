'use client'

import { Pencil, RefreshCw, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Button } from '@/components/ui/button'
import { getPromptPack } from '../lib/engines/prompts'
import { postprocessSource } from '../lib/postprocess'
import type { EngineId } from '../lib/engines/types'

interface ChatMessage {
    role: 'user' | 'assistant'
    text: string
    /** assistant 消息：postprocess 后的源码（已写回 source）*/
    appliedSource?: string
}

interface Props {
    engine: EngineId
    source: string
    onSourceChange: (next: string) => void
}

export function AIChat({ engine, source, onSourceChange }: Props) {
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [input, setInput] = useState('')
    const [streaming, setStreaming] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [editingIdx, setEditingIdx] = useState<number | null>(null)
    const [editValue, setEditValue] = useState('')
    const messageListRef = useRef<HTMLDivElement | null>(null)

    const hasSource = source.trim().length > 0

    // 自动滚到最底部
    useEffect(() => {
        const el = messageListRef.current
        if (el) el.scrollTop = el.scrollHeight
    }, [messages, streaming])

    async function send(textOverride?: string, replaceFromIdx?: number) {
        const userMessage = (textOverride ?? input).trim()
        if (!userMessage || streaming) return
        if (textOverride === undefined) setInput('')
        setError(null)

        const baseMessages: ChatMessage[] =
            replaceFromIdx !== undefined
                ? [...messages.slice(0, replaceFromIdx), { role: 'user', text: userMessage }]
                : [...messages, { role: 'user', text: userMessage }]
        setMessages([...baseMessages, { role: 'assistant', text: '' }])
        setStreaming(true)

        try {
            const res = await fetch('/api/draw/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ engine, currentSource: source, userMessage }),
            })
            if (!res.ok || !res.body) {
                throw new Error(`HTTP ${res.status}: ${await res.text().catch(() => '')}`)
            }

            const reader = res.body.getReader()
            const decoder = new TextDecoder()
            let buffer = ''
            let accumulated = ''

            while (true) {
                const { value, done } = await reader.read()
                if (done) break
                buffer += decoder.decode(value, { stream: true })

                // SSE-style: 每行 `<channel>:<json>\n`
                let nl: number
                while ((nl = buffer.indexOf('\n')) !== -1) {
                    const line = buffer.slice(0, nl)
                    buffer = buffer.slice(nl + 1)
                    if (!line.trim()) continue
                    const colon = line.indexOf(':')
                    if (colon < 0) continue
                    const channel = line.slice(0, colon)
                    const payload = line.slice(colon + 1)
                    if (channel === '0') {
                        try {
                            const chunk = JSON.parse(payload) as string
                            accumulated += chunk
                            // 流式更新最后一条 assistant 消息
                            setMessages((prev) => {
                                const next = [...prev]
                                next[next.length - 1] = { role: 'assistant', text: accumulated }
                                return next
                            })
                        } catch {
                            /* ignore parse */
                        }
                    } else if (channel === 'e') {
                        try {
                            const obj = JSON.parse(payload) as { error?: string }
                            setError(obj.error ?? 'Unknown error')
                        } catch {
                            setError(payload)
                        }
                    }
                }
            }

            // 收完了：postprocess + 写回 source
            const pack = getPromptPack(engine)
            // 两层 postprocess：先 stripCodeFence (markdown 围栏)，再结构修复 (JSON/XML 自动闭合)
            const stripped = pack?.postprocess ? pack.postprocess(accumulated) : accumulated
            const clean = postprocessSource(engine, stripped)
            if (clean) {
                onSourceChange(clean)
                setMessages((prev) => {
                    const next = [...prev]
                    next[next.length - 1] = { role: 'assistant', text: accumulated, appliedSource: clean }
                    return next
                })
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : String(err))
        } finally {
            setStreaming(false)
        }
    }

    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-border px-3 py-1.5 text-xs text-muted-foreground">
                <span>AI Chat</span>
                <span className="text-[10px]">{hasSource ? 'modify' : 'generate'} 模式</span>
            </div>

            <div ref={messageListRef} className="flex-1 overflow-auto p-3 text-xs">
                {messages.length === 0 && (
                    <div className="text-muted-foreground">
                        描述你想要的图，AI 会基于当前源码增量修改。Cmd/Ctrl+Enter 发送。
                    </div>
                )}
                {messages.map((m, i) => {
                    const isLast = i === messages.length - 1
                    const isLastAssistant = m.role === 'assistant' && isLast && !streaming
                    const userPrevIdx = m.role === 'assistant' && i > 0 ? i - 1 : -1
                    return (
                        <div
                            key={i}
                            className={`group mb-2 rounded px-2 py-1.5 ${
                                m.role === 'user'
                                    ? 'ml-auto max-w-[88%] bg-primary/10 text-foreground'
                                    : 'mr-auto max-w-[88%] bg-muted text-foreground'
                            }`}
                        >
                            <div className="flex items-center justify-between text-[10px] uppercase text-muted-foreground">
                                <span>{m.role}</span>
                                {m.role === 'user' && !streaming && editingIdx !== i && (
                                    <button
                                        onClick={() => { setEditingIdx(i); setEditValue(m.text) }}
                                        title="编辑并重发"
                                        className="invisible group-hover:visible flex h-5 w-5 items-center justify-center rounded hover:bg-background"
                                    >
                                        <Pencil className="h-3 w-3" />
                                    </button>
                                )}
                                {isLastAssistant && userPrevIdx >= 0 && (
                                    <button
                                        onClick={() => send(messages[userPrevIdx].text, userPrevIdx)}
                                        title="重新生成"
                                        className="invisible group-hover:visible flex h-5 w-5 items-center justify-center rounded hover:bg-background"
                                    >
                                        <RefreshCw className="h-3 w-3" />
                                    </button>
                                )}
                            </div>
                            {editingIdx === i ? (
                                <div className="mt-1 space-y-1">
                                    <textarea
                                        value={editValue}
                                        onChange={(e) => setEditValue(e.target.value)}
                                        autoFocus
                                        className="h-16 w-full resize-none rounded border border-border bg-background px-2 py-1 text-xs"
                                    />
                                    <div className="flex gap-1">
                                        <Button
                                            size="sm"
                                            className="h-6 text-[10px]"
                                            onClick={() => {
                                                setEditingIdx(null)
                                                send(editValue, i)
                                            }}
                                            disabled={!editValue.trim()}
                                        >
                                            重发
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-6 text-[10px]"
                                            onClick={() => setEditingIdx(null)}
                                        >
                                            取消
                                        </Button>
                                    </div>
                                </div>
                            ) : m.role === 'assistant' && m.text ? (
                                <div className="mt-1 prose prose-xs max-w-none [&_pre]:my-1 [&_pre]:bg-background/60 [&_pre]:p-2 [&_pre]:text-[10px] [&_code]:text-[10px]">
                                    <ReactMarkdown>{m.text}</ReactMarkdown>
                                </div>
                            ) : (
                                <pre className="mt-1 whitespace-pre-wrap break-words font-sans">
                                    {m.text || (streaming && isLast ? '…' : '')}
                                </pre>
                            )}
                            {m.appliedSource && (
                                <div className="mt-1 text-[10px] text-emerald-600">
                                    ✓ 已写回源码 ({m.appliedSource.length} 字符)
                                </div>
                            )}
                        </div>
                    )
                })}
                {error && (
                    <pre className="mt-2 whitespace-pre-wrap rounded border border-destructive/40 bg-destructive/5 p-2 text-[11px] text-destructive">
                        {error}
                    </pre>
                )}
            </div>

            <div className="flex items-end gap-2 border-t border-border p-2">
                <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                            e.preventDefault()
                            void send()
                        }
                    }}
                    placeholder={`描述你想要的图… (Cmd/Ctrl+Enter 发送)`}
                    className="h-16 flex-1 resize-none rounded border border-border bg-background px-2 py-1.5 text-xs"
                    disabled={streaming}
                />
                <Button size="sm" onClick={() => send()} disabled={streaming || !input.trim()}>
                    <Send className="h-3.5 w-3.5" />
                </Button>
            </div>
        </div>
    )
}
