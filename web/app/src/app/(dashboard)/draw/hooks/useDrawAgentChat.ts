'use client'

import { useCallback, useRef, useState } from 'react'
import { resolveApiBase } from '@/lib/api'
import type { AgentEvent, ChatMessage, SubmitPayload } from '../lib/types'

/**
 * useDrawAgentChat — V3 chat thread + send logic for AIChat.
 *
 * P6 connects to the Go-side V3 endpoint at /api/v1/draw-agent/chat which
 * streams `event: <type>\ndata: <json>\n\n` SSE frames. We parse them into:
 *   - chat.delta            → append to assistant message.content
 *   - source.delta / .final → emit via onSourceDelta to push into Monaco / Canvas
 *   - agent.{thought,tool_use,tool_result} → push to message.events for the
 *     AgentInspector timeline
 *   - error                 → push as an error event + surface in inspector
 *
 * P6.5 will swap the backend Service to drive a real ReAct loop through
 * pkg/agent.Engine; the SSE event names already match Engine's vocabulary
 * so the frontend code here will not need to change.
 */
type Options = {
    onSourceDelta?: (chunk: string, final: boolean) => void
}

export function useDrawAgentChat(opts: Options = {}) {
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [sending, setSending] = useState(false)
    const idCounter = useRef(0)

    const nextId = useCallback(() => {
        idCounter.current += 1
        return `m${idCounter.current}-${Date.now()}`
    }, [])

    const reset = useCallback(() => setMessages([]), [])

    const send = useCallback(
        async (payload: SubmitPayload) => {
            if (sending) return
            const userMsg: ChatMessage = {
                id: nextId(),
                role: 'user',
                content: payload.text,
                attachments: payload.attachments,
                createdAt: Date.now(),
            }
            const asstId = nextId()
            const asstMsg: ChatMessage = {
                id: asstId,
                role: 'assistant',
                content: '',
                events: [],
                createdAt: Date.now(),
            }
            setMessages((prev) => [...prev, userMsg, asstMsg])
            setSending(true)

            try {
                // 与 useDiagramSets / lib/api.ts::fetchRaw 一致：仅用 Bearer token，不使用 cookie credentials。
                // 之前 `credentials: 'include'` + server CORS 默认 AllowCredentials=false →
                // 浏览器 CORS preflight 阶段抛 "Failed to fetch"（CORS spec 强制要求 ACAC=true），
                // 请求根本到不了 backend handler。见 docs/change/202605181134-fix-drawchat-unknown-error。
                const token =
                    typeof window !== 'undefined' ? window.localStorage.getItem('token') : null
                const res = await fetch(`${resolveApiBase()}/draw-agent/chat`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    },
                    body: JSON.stringify({
                        engine: payload.engine,
                        message: payload.text,
                        source: payload.source,
                    }),
                })
                if (!res.ok || !res.body) {
                    throw new Error(`chat HTTP ${res.status}`)
                }

                const reader = res.body.getReader()
                const decoder = new TextDecoder()
                let buffer = ''

                while (true) {
                    const { value, done } = await reader.read()
                    if (done) break
                    buffer += decoder.decode(value, { stream: true })

                    // SSE frames terminate with \n\n; parse complete frames out of buffer.
                    let frameEnd: number
                    while ((frameEnd = buffer.indexOf('\n\n')) >= 0) {
                        const frame = buffer.slice(0, frameEnd)
                        buffer = buffer.slice(frameEnd + 2)
                        const parsed = parseSSEFrame(frame)
                        if (!parsed) continue
                        applyEvent(parsed, asstId, setMessages, opts)
                        if (parsed.type === 'done' || parsed.type === 'error') {
                            return // server-driven termination
                        }
                    }
                }
            } catch (err) {
                setMessages((prev) =>
                    prev.map((m) =>
                        m.id === asstId
                            ? {
                                  ...m,
                                  events: [
                                      ...(m.events ?? []),
                                      {
                                          type: 'error',
                                          message: err instanceof Error ? err.message : String(err),
                                          at: Date.now(),
                                      },
                                  ],
                              }
                            : m,
                    ),
                )
            } finally {
                setSending(false)
            }
        },
        [sending, nextId, opts],
    )

    return { messages, sending, send, reset }
}

// --- SSE parsing helpers ---

type ParsedSSE = { type: string; data: unknown }

function parseSSEFrame(frame: string): ParsedSSE | null {
    // A frame is a sequence of "event: X" and "data: Y" lines.
    let eventType = ''
    let dataLines: string[] = []
    for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) {
            eventType = line.slice(6).trim()
        } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim())
        }
    }
    if (!eventType) return null
    let data: unknown = null
    if (dataLines.length > 0) {
        try {
            data = JSON.parse(dataLines.join('\n'))
        } catch {
            data = dataLines.join('\n')
        }
    }
    return { type: eventType, data }
}

function applyEvent(
    parsed: ParsedSSE,
    asstId: string,
    setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>,
    opts: Options,
) {
    const data = (parsed.data ?? {}) as Record<string, unknown>
    const now = Date.now()
    switch (parsed.type) {
        case 'chat.delta':
            setMessages((prev) =>
                prev.map((m) =>
                    m.id === asstId
                        ? { ...m, content: m.content + String(data.text ?? '') }
                        : m,
                ),
            )
            break
        case 'source.delta':
            if (opts.onSourceDelta) opts.onSourceDelta(String(data.chunk ?? ''), false)
            pushEvent(setMessages, asstId, { type: 'source_delta', chunk: String(data.chunk ?? ''), at: now })
            break
        case 'source.final':
            if (opts.onSourceDelta) opts.onSourceDelta(String(data.source ?? ''), true)
            break
        case 'agent.thought':
            pushEvent(setMessages, asstId, { type: 'thought', text: String(data.text ?? ''), at: now })
            break
        case 'agent.tool_use':
            pushEvent(setMessages, asstId, {
                type: 'tool_use',
                id: String(data.id ?? ''),
                name: String(data.name ?? 'unknown'),
                args: data.args ?? null,
                at: now,
            })
            break
        case 'agent.tool_result':
            pushEvent(setMessages, asstId, {
                type: 'tool_result',
                id: String(data.id ?? ''),
                summary: String(data.summary ?? ''),
                at: now,
            })
            break
        case 'error':
            pushEvent(setMessages, asstId, { type: 'error', message: String(data.message ?? 'unknown'), at: now })
            break
        case 'done':
            // server-side completion signal; no UI mutation needed beyond stopping the stream loop
            break
    }
}

function pushEvent(
    setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>,
    asstId: string,
    ev: AgentEvent,
) {
    setMessages((prev) =>
        prev.map((m) =>
            m.id === asstId ? { ...m, events: [...(m.events ?? []), ev] } : m,
        ),
    )
}
