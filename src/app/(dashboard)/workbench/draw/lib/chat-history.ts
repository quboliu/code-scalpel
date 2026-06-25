'use client'

import type { RegisteredEngineId } from '@/app/(dashboard)/workbench/draw/lib/engines/registry'
import type { ChatMessage } from './types'

export type DrawChatConversation = {
    id: string
    title: string
    engine: RegisteredEngineId
    projectId?: string | null
    messages: ChatMessage[]
    createdAt: number
    updatedAt: number
}

const STORAGE_KEY = 'drawV3ChatConversationsV1'
const MAX_CONVERSATIONS = 20

export function makeConversationId(): string {
    // ADR 0016 Step 1：必须是真 UUID。统一循环以 conversation_id 为会话身份键，
    // 后端 uuid.Parse 解析失败（如旧的 `dc_xxx` 前缀）则记忆永不开启——这是失忆
    // 修复的硬前提。优先用 crypto.randomUUID()，老环境回落手写 v4。
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID()
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        const v = c === 'x' ? r : (r & 0x3) | 0x8
        return v.toString(16)
    })
}

export function titleFromMessage(text: string): string {
    const compact = text.replace(/\s+/g, ' ').trim()
    return compact.length > 28 ? `${compact.slice(0, 28)}...` : compact || '新对话'
}

export function loadDrawChatConversations(): DrawChatConversation[] {
    if (typeof window === 'undefined') return []
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        if (!raw) return []
        const parsed = JSON.parse(raw)
        if (!Array.isArray(parsed)) return []
        return parsed
            .filter(isConversation)
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .slice(0, MAX_CONVERSATIONS)
    } catch {
        return []
    }
}

export function saveDrawChatConversations(conversations: DrawChatConversation[]) {
    if (typeof window === 'undefined') return
    const normalized = conversations
        .filter(isConversation)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, MAX_CONVERSATIONS)
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized))
    } catch {
        // Ignore quota/private-mode failures; chat still works in-memory.
    }
}

function isConversation(value: unknown): value is DrawChatConversation {
    if (!value || typeof value !== 'object') return false
    const c = value as Partial<DrawChatConversation>
    return (
        typeof c.id === 'string' &&
        typeof c.title === 'string' &&
        typeof c.engine === 'string' &&
        Array.isArray(c.messages) &&
        typeof c.createdAt === 'number' &&
        typeof c.updatedAt === 'number'
    )
}
