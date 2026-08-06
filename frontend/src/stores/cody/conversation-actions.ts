'use client'

import { api, ApiError } from '@/lib/api'
import { initialStream, type CodyGetState, type CodySetState, type CodyState } from './types'

// 会话管理切片：conversations 列表的加载 / 切换 / 新建 / 删除。
export function createConversationActions(
    set: CodySetState,
    get: CodyGetState,
): Pick<CodyState, 'loadConversations' | 'loadConversation' | 'deleteConversation' | 'newConversation'> {
    return {
        loadConversations: async () => {
            try {
                const resp = await api.cody.listConversations()
                set({ conversations: resp.conversations || [] })
            } catch {
                // Silently fail
            }
        },

        loadConversation: async (id: string) => {
            try {
                const resp = await api.cody.getConversation(id)
                const lastUserMessage =
                    resp.messages
                        ?.slice()
                        .reverse()
                        .find((message) => message.role === 'user')?.content || null
                set({
                    conversationId: id,
                    messages: resp.messages || [],
                    lastUserMessage,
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

        deleteConversation: async (id: string) => {
            try {
                await api.cody.deleteConversation(id)
                set((s) => ({
                    conversations: s.conversations.filter((c) => c.id !== id),
                    ...(s.conversationId === id ? { conversationId: null, messages: [] } : {}),
                }))
            } catch {
                // Silently fail
            }
        },

        newConversation: () =>
            set({
                conversationId: null,
                messages: [],
                lastUserMessage: null,
                stream: { ...initialStream },
                currentSessionId: null,
            }),
    }
}
