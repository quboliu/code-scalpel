'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { resolveApiBase } from '@/lib/api'
import type { RegisteredEngineId } from '../lib/engines/registry'
import {
    loadDrawChatConversations,
    makeConversationId,
    saveDrawChatConversations,
    titleFromMessage,
    type DrawChatConversation,
} from '../lib/chat-history'
import type { AgentEvent, ChatMessage, SubmitPayload } from '../lib/types'

/**
 * useDrawAgentChat — V3 chat thread + send logic for AIChat.
 *
 * P6 connects to the Go-side V3 endpoint at /api/v1/draw-agent/chat which
 * streams `event: <type>\ndata: <json>\n\n` SSE frames. We parse them into:
 *   - chat.delta            → append to assistant message.content
 *   - source.delta / .final → emit via onSourceDelta to push into Monaco / Canvas
 *   - agent.{thought,tool_use,tool_result} → push to message.events for
 *     downstream timeline rendering
 *   - error                 → push as an error event + surface in inspector
 *
 * P6.5 will swap the backend Service to drive a real ReAct loop through
 * pkg/agent.Engine; the SSE event names already match Engine's vocabulary
 * so the frontend code here will not need to change.
 */
type Options = {
    onSourceDelta?: (chunk: string, final: boolean) => void
    engineId: RegisteredEngineId
    activeProjectId?: string | null
}

export function useDrawAgentChat(opts: Options) {
    const { onSourceDelta, engineId, activeProjectId } = opts
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [conversations, setConversations] = useState<DrawChatConversation[]>([])
    const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
    const [sending, setSending] = useState(false)
    const idCounter = useRef(0)
    const messagesRef = useRef<ChatMessage[]>([])

    useEffect(() => {
        setConversations(loadDrawChatConversations())
    }, [])

    useEffect(() => {
        messagesRef.current = messages
        if (!activeConversationId || messages.length === 0) return
        setConversations((prev) => {
            const now = Date.now()
            const existing = prev.find((c) => c.id === activeConversationId)
            const next: DrawChatConversation = {
                id: activeConversationId,
                title: existing?.title ?? titleFromMessage(messages[0]?.content ?? ''),
                engine: existing?.engine ?? engineId,
                projectId: existing?.projectId ?? activeProjectId ?? null,
                messages,
                createdAt: existing?.createdAt ?? now,
                updatedAt: now,
            }
            const merged = [next, ...prev.filter((c) => c.id !== activeConversationId)]
            saveDrawChatConversations(merged)
            return loadDrawChatConversations()
        })
    }, [activeConversationId, activeProjectId, engineId, messages])

    const nextId = useCallback(() => {
        idCounter.current += 1
        return `m${idCounter.current}-${Date.now()}`
    }, [])

    const startNewConversation = useCallback(() => {
        setMessages([])
        setActiveConversationId(null)
    }, [])

    const loadConversation = useCallback((conversationId: string) => {
        const conversation = loadDrawChatConversations().find((c) => c.id === conversationId)
        if (!conversation) return
        setActiveConversationId(conversation.id)
        setMessages(conversation.messages)
        setConversations(loadDrawChatConversations())
    }, [])

    const send = useCallback(
        async (payload: SubmitPayload) => {
            if (sending) return
            let conversationId = activeConversationId
            if (!conversationId) {
                conversationId = makeConversationId()
                setActiveConversationId(conversationId)
                const now = Date.now()
                const nextConversation: DrawChatConversation = {
                    id: conversationId,
                    title: titleFromMessage(payload.text),
                    engine: payload.engine,
                    projectId: activeProjectId ?? null,
                    messages: [],
                    createdAt: now,
                    updatedAt: now,
                }
                setConversations((prev) => {
                    const merged = [nextConversation, ...prev]
                    saveDrawChatConversations(merged)
                    return loadDrawChatConversations()
                })
            }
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
            setMessages([...messagesRef.current, userMsg, asstMsg])
            setSending(true)

            try {
                // 与 useDiagramSets / lib/api.ts::fetchRaw 一致：仅用 Bearer token，不使用 cookie credentials。
                // 之前 `credentials: 'include'` + server CORS 默认 AllowCredentials=false →
                // 浏览器 CORS preflight 阶段抛 "Failed to fetch"（CORS spec 强制要求 ACAC=true），
                // 请求根本到不了 backend handler。见 tasks/202605181134-fix-drawchat-unknown-error。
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
                        // ADR 0016 Step 1：会话身份。conversationId 已是真 UUID
                        // （makeConversationId），后端据此路由进统一循环并加载/持久化
                        // 跨轮历史（修失忆）。旧路径忽略此字段，向后兼容。
                        ...(conversationId ? { conversation_id: conversationId } : {}),
                        // ADR 0014 §三：图范式消费（Slice 3）
                        // 两者均可选；后端按引擎一致性决定是否注入（防漂移）
                        ...(payload.paradigmVersionId ? { paradigm_version_id: payload.paradigmVersionId } : {}),
                        ...(payload.diagramSetId ? { diagram_set_id: payload.diagramSetId } : {}),
                        // ADR 0015：结构化 @ 引用 + arm 的 / 命令（JSON keys 见 03-design §A.2）。
                        // references: [{kind, id, label?}]；command: {skill_slug?, builtin?}。
                        // 后端按 kind 分类水合（Track B）；旧裸 token 路径保留正则兜底。
                        ...(payload.references && payload.references.length
                            ? { references: payload.references.map((r) => ({ kind: r.kind, id: r.id, label: r.label })) }
                            : {}),
                        ...(payload.command
                            ? {
                                  command: {
                                      ...(payload.command.skillSlug ? { skill_slug: payload.command.skillSlug } : {}),
                                      ...(payload.command.builtin ? { builtin: payload.command.builtin } : {}),
                                  },
                              }
                            : {}),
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
                        applyEvent(parsed, asstId, setMessages, onSourceDelta)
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
        [activeConversationId, activeProjectId, nextId, onSourceDelta, sending],
    )

    return {
        messages,
        conversations,
        activeConversationId,
        sending,
        send,
        reset: startNewConversation,
        startNewConversation,
        loadConversation,
    }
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
    onSourceDelta: Options['onSourceDelta'],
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
            if (onSourceDelta) onSourceDelta(String(data.chunk ?? ''), false)
            pushEvent(setMessages, asstId, { type: 'source_delta', chunk: String(data.chunk ?? ''), at: now })
            break
        case 'source.final':
            if (onSourceDelta) onSourceDelta(String(data.source ?? ''), true)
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
        case 'error': {
            // Task 202605240059：后端 ValidateSource 失败时发结构化 error event
            // （含 code / reason / hint / snippet / engine / message），前端解析后
            // 既塞 events 流给 inspector 看，也写到 message.meta 让重新生成按钮
            // 拿到 hint 拼到下一次 user prompt。老的 error event 只有 message 字段
            // 也兼容（其他几个字段 optional）。
            const code = typeof data.code === 'string' ? data.code : undefined
            const reason = typeof data.reason === 'string' ? data.reason : undefined
            const hint = typeof data.hint === 'string' ? data.hint : undefined
            const snippet = typeof data.snippet === 'string' ? data.snippet : undefined
            const message = String(data.message ?? reason ?? 'unknown')
            setMessages((prev) =>
                prev.map((m) =>
                    m.id === asstId
                        ? {
                              ...m,
                              events: [
                                  ...(m.events ?? []),
                                  { type: 'error', message, code, hint, snippet, at: now },
                              ],
                              meta: {
                                  ...m.meta,
                                  generationFailed: true,
                                  lastError: { code, reason, hint, snippet },
                              },
                          }
                        : m,
                ),
            )
            break
        }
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
