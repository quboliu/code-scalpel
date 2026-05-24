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
    return `dc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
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
