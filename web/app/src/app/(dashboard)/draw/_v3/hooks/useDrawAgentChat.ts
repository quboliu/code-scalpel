'use client'

import { useCallback, useRef, useState } from 'react'
import type { ChatMessage, SubmitPayload } from '../lib/types'

/**
 * useDrawAgentChat: chat thread + send logic for AIChatV3.
 *
 * P4-α posts to the V2 /api/draw/chat endpoint with the V2 payload shape so
 * the chat is functional immediately. P6 will:
 *   - switch to the V3 protocol (`v: 3`, `engine`, `message`, `attachments`)
 *   - parse SSE events (agent.thought / tool_use / tool_result / source.delta)
 *     into `events` on the assistant message and into the editor via onSourceDelta.
 *
 * The hook is shaped to make that swap a body change, not an API change:
 * `send` already accepts a SubmitPayload with attachments, and the assistant
 * ChatMessage carries an `events` array consumers (AgentInspector) read.
 */
type Options = {
    /** Called with assistant source chunks for live Monaco / Canvas update.
     *  P4-α: invoked once with the final source if a code fence is detected.
     *  P6: invoked progressively for every source.delta event. */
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
                const res = await fetch('/api/draw/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        // V2 protocol — P6 swaps to V3.
                        engine: payload.engine,
                        currentDiagramCode: payload.source,
                        messages: [{ role: 'user', content: payload.text }],
                    }),
                })
                if (!res.ok || !res.body) {
                    throw new Error(`chat HTTP ${res.status}`)
                }

                const reader = res.body.getReader()
                const decoder = new TextDecoder()
                let accumulated = ''

                while (true) {
                    const { value, done } = await reader.read()
                    if (done) break
                    const chunk = decoder.decode(value, { stream: true })
                    accumulated += chunk
                    // V2 stream is `<channel>:<json>\n` lines. We strip channel
                    // prefix and concatenate text payloads. P6 replaces this
                    // with proper SSE event parsing.
                    const decoded = decodeV2Stream(chunk)
                    if (decoded) {
                        setMessages((prev) =>
                            prev.map((m) =>
                                m.id === asstId ? { ...m, content: m.content + decoded } : m,
                            ),
                        )
                    }
                }

                // Post-stream: if the assistant output contained a fenced code
                // block, hand the inner content to the canvas. P6 will do this
                // progressively per source.delta event.
                const final = extractFencedSource(accumulated)
                if (final && opts.onSourceDelta) {
                    opts.onSourceDelta(final, true)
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

// --- V2 stream helpers (temporary, P6 replaces with SSE event parser) ----

function decodeV2Stream(raw: string): string {
    // Lines are "0:" followed by JSON-encoded string for text chunks, "e:" for errors.
    let out = ''
    for (const line of raw.split('\n')) {
        const trimmed = line.trim()
        if (!trimmed) continue
        const colon = trimmed.indexOf(':')
        if (colon < 0) continue
        const channel = trimmed.slice(0, colon)
        const json = trimmed.slice(colon + 1)
        if (channel !== '0') continue
        try {
            const parsed = JSON.parse(json)
            if (typeof parsed === 'string') out += parsed
        } catch {
            // tolerate partial chunks; the next read should complete the line
        }
    }
    return out
}

function extractFencedSource(text: string): string | null {
    const m = text.match(/```[a-zA-Z0-9_+-]*\n([\s\S]*?)```/)
    return m ? m[1] : null
}
