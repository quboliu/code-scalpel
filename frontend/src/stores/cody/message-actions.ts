'use client'

import { api, type CodyMessage } from '@/lib/api'
import { useAuthStore } from '../useAuthStore'
import { useCodyPageContextStore } from '../useCodyPageContextStore'
import type { ComposerCommand, ComposerReference } from '@/components/composer'
import { initialStream, type CodyGetState, type CodySetState, type CodyState } from './types'

const STREAM_IDLE_TIMEOUT_MS = 45_000

type StreamWaitResult = {
    timedOut: boolean
    result?: IteratorResult<{ event: string; data: any }>
}

function buildDisplayMetadata(
    references?: ComposerReference[],
    command?: ComposerCommand | null,
) {
    const meta: {
        references?: Array<{ kind: string; label: string }>
        command?: { skill_slug?: string; builtin?: string }
    } = {}
    if (references && references.length > 0) {
        meta.references = references.map((r) => ({ kind: r.kind, label: r.label || r.id }))
    }
    if (command && (command.skillSlug || command.builtin)) {
        meta.command = { skill_slug: command.skillSlug, builtin: command.builtin }
    }
    return Object.keys(meta).length > 0 ? JSON.stringify(meta) : '{}'
}

// 消息与流切片：sendMessage / retryLastMessage / cancelSession。
// 接受 store 的 set/get，不直接依赖 zustand `create` 调用点，方便单测与复用。
export function createMessageActions(
    set: CodySetState,
    get: CodyGetState,
): Pick<CodyState, 'sendMessage' | 'retryLastMessage' | 'cancelSession'> {
    const cancelSession = async () => {
        const { conversationId, currentSessionId } = get()
        if (conversationId && currentSessionId) {
            try {
                await api.cody.cancel(conversationId, currentSessionId)
            } catch {
                // Silently fail
            }
        }
        set({
            stream: { ...initialStream, status: 'idle' },
            currentSessionId: null,
        })
    }

    const sendMessageInternal = async (
        content: string,
        options?: {
            appendUserMessage?: boolean
            references?: ComposerReference[]
            command?: ComposerCommand | null
        },
    ) => {
        const normalizedContent = content.trim() || content
        const { conversationId } = get()

        // 归一共享 Composer 负载到后端契约（snake_case；空数组/空命令视为不带）。
        const refsPayload =
            options?.references && options.references.length > 0
                ? options.references.map((r) => ({ kind: r.kind, id: r.id, label: r.label }))
                : undefined
        const cmdPayload =
            options?.command && (options.command.skillSlug || options.command.builtin)
                ? {
                      skill_slug: options.command.skillSlug,
                      builtin: options.command.builtin,
                  }
                : undefined

        if (options?.appendUserMessage !== false) {
            const userMsg: CodyMessage = {
                id: `temp-${Date.now()}`,
                conversation_id: conversationId || '',
                role: 'user',
                content: normalizedContent,
                metadata: buildDisplayMetadata(options?.references, options?.command),
                created_at: new Date().toISOString(),
            }
            set((s) => ({
                messages: [...s.messages, userMsg],
                lastUserMessage: normalizedContent,
            }))
        } else {
            set({ lastUserMessage: normalizedContent })
        }

        // Reset stream state
        set({
            stream: {
                ...initialStream,
                status: 'connecting',
            },
        })

        try {
            // 页面感知：把当前页面上下文快照随请求带给 Cody，使 Cody 能答
            // 「当前页面」相关问题并触发页面动作（登录/公共链路都带）。
            let pageContextJSON: string | undefined
            try {
                const snap = useCodyPageContextStore.getState().getSnapshot()
                pageContextJSON = JSON.stringify(snap)
            } catch {
                pageContextJSON = undefined
            }

            // 认证态分支：登录走 /cody/chat（专属管家），未登录走
            // /cody/public/chat（公共客服，无项目工具、不持久化会话）
            const authed = useAuthStore.getState().isAuthenticated
            let sessionId: string
            let streamGen: AsyncGenerator<{ event: string; data: any }>
            if (authed) {
                const resp = await api.cody.chat({
                    message: normalizedContent,
                    conversation_id: conversationId || undefined,
                    page_context: pageContextJSON,
                    references: refsPayload,
                    command: cmdPayload,
                })
                set({
                    conversationId: resp.conversation_id,
                    currentSessionId: resp.session_id,
                    stream: { ...get().stream, status: 'streaming' },
                })
                sessionId = resp.session_id
                streamGen = api.cody.stream(resp.session_id)
            } else {
                const resp = await api.cody.publicChat({
                    message: normalizedContent,
                    page_context: pageContextJSON,
                    references: refsPayload,
                    command: cmdPayload,
                })
                set({
                    currentSessionId: resp.session_id,
                    stream: { ...get().stream, status: 'streaming' },
                })
                sessionId = resp.session_id
                streamGen = api.cody.publicStream(resp.session_id)
            }

            // Stream SSE events
            let fullText = ''
            let lastEventAt = Date.now()
            while (true) {
                const timeoutLeft = Math.max(1, STREAM_IDLE_TIMEOUT_MS - (Date.now() - lastEventAt))
                let timeoutTimer: ReturnType<typeof setTimeout> | null = null
                const next = await Promise.race([
                    streamGen.next().then((result) => ({ timedOut: false, result })),
                    new Promise<StreamWaitResult>((resolve) => {
                        timeoutTimer = setTimeout(() => resolve({ timedOut: true }), timeoutLeft)
                    }),
                ])
                if (timeoutTimer) clearTimeout(timeoutTimer)

                if (next.timedOut) {
                    try {
                        await streamGen.return?.(undefined)
                    } catch {
                        // Ignore generator cleanup errors
                    }
                    await cancelSession()
                    set({
                        stream: {
                            ...get().stream,
                            status: 'failed',
                            error: '响应超时，请重试',
                        },
                        currentSessionId: null,
                    })
                    break
                }

                if (!next.result || next.result.done) break
                lastEventAt = Date.now()

                const current = get().stream
                if (current.status !== 'streaming') break

                const { event, data } = next.result.value
                switch (event) {
                    case 'text_delta': {
                        const delta = typeof data === 'object' ? (data.text ?? data.delta ?? '') : String(data)
                        fullText += delta
                        set({ stream: { ...get().stream, textDelta: fullText } })
                        break
                    }
                    case 'thinking_delta': {
                        const delta = typeof data === 'object' ? (data.text ?? data.delta ?? '') : String(data)
                        set((s) => ({
                            stream: { ...s.stream, thinkingDelta: s.stream.thinkingDelta + delta },
                        }))
                        break
                    }
                    case 'tool_use': {
                        const newUses = new Map(get().stream.toolUses)
                        newUses.set(data.tool_use_id || data.id, data)
                        set({ stream: { ...get().stream, toolUses: newUses } })

                        // 动作桥：Cody 调用 request_page_action 工具时，从
                        // tool_use 事件的 args 里取 action_id + params，交给
                        // 页面上下文 store（Cody 组件在白名单校验后执行）。
                        if (data.tool_name === 'request_page_action') {
                            try {
                                const rawArgs = data.args
                                const args = typeof rawArgs === 'string' ? JSON.parse(rawArgs) : rawArgs || {}
                                const actionId = args.action_id
                                if (typeof actionId === 'string' && actionId) {
                                    const params =
                                        args.params && typeof args.params === 'object' ? args.params : undefined
                                    useCodyPageContextStore.getState().requestAction(actionId, params)
                                }
                            } catch {
                                // 忽略解析失败，不影响主流
                            }
                        }
                        break
                    }
                    case 'tool_result': {
                        const newResults = new Map(get().stream.toolResults)
                        newResults.set(data.tool_use_id || data.id, data)
                        set({ stream: { ...get().stream, toolResults: newResults } })
                        break
                    }
                    case 'session_done': {
                        const result = data.result || fullText
                        const assistantMsg: CodyMessage = {
                            id: `assistant-${Date.now()}`,
                            conversation_id: get().conversationId || '',
                            role: 'assistant',
                            content: result,
                            metadata: JSON.stringify({ session_id: sessionId }),
                            created_at: new Date().toISOString(),
                        }
                        set((s) => ({
                            messages: [...s.messages, assistantMsg],
                            stream: { ...s.stream, status: 'done', result },
                            currentSessionId: null,
                        }))
                        break
                    }
                    case 'error': {
                        set({
                            stream: {
                                ...get().stream,
                                status: 'failed',
                                error: data.error || 'Unknown error',
                            },
                            currentSessionId: null,
                        })
                        break
                    }
                }
            }

            // If stream ended without session_done, finalize
            if (get().stream.status === 'streaming') {
                if (fullText) {
                    const assistantMsg: CodyMessage = {
                        id: `assistant-${Date.now()}`,
                        conversation_id: get().conversationId || '',
                        role: 'assistant',
                        content: fullText,
                        metadata: '{}',
                        created_at: new Date().toISOString(),
                    }
                    set((s) => ({
                        messages: [...s.messages, assistantMsg],
                        stream: { ...s.stream, status: 'done', result: fullText },
                        currentSessionId: null,
                    }))
                } else {
                    set({ stream: { ...get().stream, status: 'done' }, currentSessionId: null })
                }
            }
        } catch (err) {
            set({
                stream: {
                    ...get().stream,
                    status: 'failed',
                    error: err instanceof Error ? err.message : 'Unknown error',
                },
                currentSessionId: null,
            })
        }
    }

    return {
        sendMessage: async (content, references, command) =>
            sendMessageInternal(content, { references, command }),

        retryLastMessage: async () => {
            const { lastUserMessage, messages } = get()
            const fallback =
                lastUserMessage?.trim() ||
                messages
                    .slice()
                    .reverse()
                    .find((message) => message.role === 'user' && message.content.trim().length > 0)?.content
            if (!fallback) return
            await sendMessageInternal(fallback, { appendUserMessage: false })
        },

        cancelSession,
    }
}
