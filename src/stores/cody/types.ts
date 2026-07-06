'use client'

import type { StoreApi } from 'zustand'
import type { CodyConversation, CodyMessage } from '@/lib/api'
import type { ComposerCommand, ComposerReference } from '@/components/composer'

export type CodyForm = 'inline' | 'bar' | 'panel' | 'fullscreen'
export type CodyLaunchAnchor = { left: number; top: number }

export interface CodySize {
    barWidth: number
    panelWidth: number
    panelHeight: number
}

export interface CodyStreamState {
    textDelta: string
    toolUses: Map<string, any>
    toolResults: Map<string, any>
    thinkingDelta: string
    status: 'idle' | 'connecting' | 'streaming' | 'done' | 'failed'
    result: string | null
    error: string | null
}

export interface CodyState {
    // Conversation
    conversationId: string | null
    conversations: CodyConversation[]
    messages: CodyMessage[]
    currentSessionId: string | null
    lastUserMessage: string | null
    glassOpacity: number
    form: CodyForm
    position: { x: number; y: number } | null
    size: CodySize | null
    launchAnchor: CodyLaunchAnchor | null

    // Streaming
    stream: CodyStreamState

    // UI —— Cody 形态机 + 悬浮位置
    // references/command 为切片 3（Cody）共享 Composer 的结构化 @ 引用 / 命令负载，
    // 加法式可选——不传时退化为纯文本消息（向后兼容）。
    sendMessage: (
        content: string,
        references?: ComposerReference[],
        command?: ComposerCommand | null,
    ) => Promise<void>
    retryLastMessage: () => Promise<void>
    loadConversations: () => Promise<void>
    loadConversation: (id: string) => Promise<void>
    setForm: (form: CodyForm) => void
    summon: () => void
    recall: () => void
    expand: () => void
    collapse: () => void
    toggleFullscreen: () => void
    setSize: (size: Partial<CodySize>) => void
    setPosition: (pos: { x: number; y: number }) => void
    setLaunchAnchor: (anchor: CodyLaunchAnchor | null) => void
    deleteConversation: (id: string) => Promise<void>
    newConversation: () => void
    setGlassOpacity: (glassOpacity: number) => void
    cancelSession: () => Promise<void>
}

// set/get 的类型别名，供各切片 helper 模块（message-actions / conversation-actions）
// 复用，避免每个文件各自重复 zustand 泛型拼装。
export type CodySetState = StoreApi<CodyState>['setState']
export type CodyGetState = StoreApi<CodyState>['getState']

export const initialStream: CodyStreamState = {
    textDelta: '',
    toolUses: new Map(),
    toolResults: new Map(),
    thinkingDelta: '',
    status: 'idle',
    result: null,
    error: null,
}

export const DEFAULT_CODY_SIZE: CodySize = {
    barWidth: 640,
    panelWidth: 640,
    panelHeight: 560,
}
