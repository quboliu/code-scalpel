import { fetchApi, resolveApiBase } from '../_client'
import { parseSseStream } from '@/lib/sse'
import type { CodyConversation, CodyMessage } from '../types'

export const codyApi = {
    // references[]/command 是切片 3（Cody）携带的共享 Composer 结构化负载
    // （ADR 0015 §三-bis）。kind 字符串 = ReferenceKind 枚举；command 用后端
    // snake_case（skill_slug / builtin）。两者均加法式可选，老调用不传不破坏。
    chat: (data: {
        message: string
        conversation_id?: string
        page_context?: string
        references?: Array<{ kind: string; id: string; label?: string }>
        command?: { skill_slug?: string; builtin?: string }
    }) =>
        fetchApi<{ session_id: string; conversation_id: string; status: string }>('/cody/chat', {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    listConversations: () =>
        fetchApi<{ conversations: CodyConversation[] }>('/cody/conversations'),

    getConversation: (id: string) =>
        fetchApi<{ conversation: CodyConversation; messages: CodyMessage[] }>(`/cody/conversations/${id}`),

    deleteConversation: (id: string) =>
        fetchApi<{ status: string }>(`/cody/conversations/${id}`, { method: 'DELETE' }),

    cancel: (convId: string, sessionId: string) =>
        fetchApi<{ status: string }>(`/cody/conversations/${convId}/cancel/${sessionId}`, { method: 'POST' }),

    stream: async function* (sessionId: string) {
        const base = resolveApiBase();
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        const resp = await fetch(`${base}/cody/stream/${sessionId}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!resp.ok || !resp.body) return;
        yield* parseSseStream(resp.body);
    },

    // —— 公共/匿名链路（未登录"公共客服"，后端 /cody/public/*，无需鉴权）——
    publicChat: (data: {
        message: string
        page_context?: string
        references?: Array<{ kind: string; id: string; label?: string }>
        command?: { skill_slug?: string; builtin?: string }
    }) =>
        fetchApi<{ session_id: string; status: string }>('/cody/public/chat', {
            method: 'POST',
            body: JSON.stringify(data),
        }),

    publicStream: async function* (sessionId: string) {
        const base = resolveApiBase();
        const resp = await fetch(`${base}/cody/public/stream/${sessionId}`, {});
        if (!resp.ok || !resp.body) return;
        yield* parseSseStream(resp.body);
    },
}
