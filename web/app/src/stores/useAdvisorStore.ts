'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api, ApiError, type AdvisorConversation, type AdvisorMessage } from '@/lib/api'
import { useAuthStore } from './useAuthStore'

export type CodyForm = 'inline' | 'bar' | 'panel' | 'fullscreen'

export interface AdvisorStreamState {
    textDelta: string
    toolUses: Map<string, any>
    toolResults: Map<string, any>
    thinkingDelta: string
    status: 'idle' | 'connecting' | 'streaming' | 'done' | 'failed'
    result: string | null
    error: string | null
}

interface AdvisorState {
    // Conversation
    conversationId: string | null
    conversations: AdvisorConversation[]
    messages: AdvisorMessage[]
    currentSessionId: string | null

    // Streaming
    stream: AdvisorStreamState

    // UI —— Cody 形态机 + 悬浮位置
    form: CodyForm
    position: { x: number; y: number } | null

    // Actions
    sendMessage: (content: string) => Promise<void>
    loadConversations: () => Promise<void>
    loadConversation: (id: string) => Promise<void>
    setForm: (form: CodyForm) => void
    summon: () => void
    recall: () => void
    expand: () => void
    toggleFullscreen: () => void
    setPosition: (pos: { x: number; y: number }) => void
    deleteConversation: (id: string) => Promise<void>
    newConversation: () => void
    cancelSession: () => Promise<void>
}

const initialStream: AdvisorStreamState = {
    textDelta: '',
    toolUses: new Map(),
    toolResults: new Map(),
    thinkingDelta: '',
    status: 'idle',
    result: null,
    error: null,
}

export const useAdvisorStore = create<AdvisorState>()(
    persist(
        (set, get) => ({
            conversationId: null,
            conversations: [],
            messages: [],
            currentSessionId: null,
            stream: { ...initialStream },
            form: 'inline',
            position: null,

            sendMessage: async (content: string) => {
                const { conversationId } = get()

                // Add optimistic user message
                const userMsg: AdvisorMessage = {
                    id: `temp-${Date.now()}`,
                    conversation_id: conversationId || '',
                    role: 'user',
                    content,
                    metadata: '{}',
                    created_at: new Date().toISOString(),
                }
                set((s) => ({ messages: [...s.messages, userMsg] }))

                // Reset stream state
                set({
                    stream: {
                        ...initialStream,
                        status: 'connecting',
                    },
                })

                try {
                    // 认证态分支：登录走 /advisor/chat（专属管家），未登录走
                    // /advisor/public/chat（公共客服，无项目工具、不持久化会话）
                    const authed = useAuthStore.getState().isAuthenticated
                    let sessionId: string
                    let streamGen: AsyncGenerator<{ event: string; data: any }>
                    if (authed) {
                        const resp = await api.advisor.chat({
                            message: content,
                            conversation_id: conversationId || undefined,
                        })
                        set({
                            conversationId: resp.conversation_id,
                            currentSessionId: resp.session_id,
                            stream: { ...get().stream, status: 'streaming' },
                        })
                        sessionId = resp.session_id
                        streamGen = api.advisor.stream(resp.session_id)
                    } else {
                        const resp = await api.advisor.publicChat({ message: content })
                        set({
                            currentSessionId: resp.session_id,
                            stream: { ...get().stream, status: 'streaming' },
                        })
                        sessionId = resp.session_id
                        streamGen = api.advisor.publicStream(resp.session_id)
                    }

                    // Stream SSE events
                    let fullText = ''
                    for await (const { event, data } of streamGen) {
                        const current = get().stream
                        if (current.status !== 'streaming') break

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
                                const assistantMsg: AdvisorMessage = {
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
                            const assistantMsg: AdvisorMessage = {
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
            },

            loadConversations: async () => {
                try {
                    const resp = await api.advisor.listConversations()
                    set({ conversations: resp.conversations || [] })
                } catch {
                    // Silently fail
                }
            },

            loadConversation: async (id: string) => {
                try {
                    const resp = await api.advisor.getConversation(id)
                    set({
                        conversationId: id,
                        messages: resp.messages || [],
                    })
                } catch (err) {
                    // 对话已不存在（数据库重建 / 清理导致）：清掉持久化的失效
                    // conversationId，退回「新对话」状态，避免用户被一个死对话
                    // ID 永久卡住。其他错误（网络等）保持静默、不动当前状态。
                    if (err instanceof ApiError && err.status === 404) {
                        set({ conversationId: null, messages: [] })
                    }
                }
            },

            setForm: (form: CodyForm) => set({ form }),

            summon: () => set({ form: 'bar' }),

            // 回收 = 最小化：飞回栖木，会话与消息保留
            recall: () => set({ form: 'inline' }),

            expand: () => set((s) => (s.form === 'bar' ? { form: 'panel' } : {})),

            toggleFullscreen: () =>
                set((s) => ({
                    form: s.form === 'fullscreen' ? (s.messages.length ? 'panel' : 'bar') : 'fullscreen',
                })),

            setPosition: (pos: { x: number; y: number }) => set({ position: pos }),

            deleteConversation: async (id: string) => {
                try {
                    await api.advisor.deleteConversation(id)
                    set((s) => ({
                        conversations: s.conversations.filter((c) => c.id !== id),
                        ...(s.conversationId === id
                            ? { conversationId: null, messages: [] }
                            : {}),
                    }))
                } catch {
                    // Silently fail
                }
            },

            newConversation: () =>
                set({
                    conversationId: null,
                    messages: [],
                    stream: { ...initialStream },
                    currentSessionId: null,
                }),

            cancelSession: async () => {
                const { conversationId, currentSessionId } = get()
                if (conversationId && currentSessionId) {
                    try {
                        await api.advisor.cancel(conversationId, currentSessionId)
                    } catch {
                        // Silently fail
                    }
                }
                set({
                    stream: { ...initialStream, status: 'idle' },
                    currentSessionId: null,
                })
            },
        }),
        {
            name: 'advisor-storage',
            partialize: (state) => ({
                conversationId: state.conversationId,
                position: state.position,
            }),
        },
    ),
)
