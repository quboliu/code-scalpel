'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createMessageActions } from './cody/message-actions'
import { createConversationActions } from './cody/conversation-actions'
import {
    DEFAULT_CODY_SIZE,
    initialStream,
    type CodyForm,
    type CodyLaunchAnchor,
    type CodySize,
    type CodyState,
    type CodyStreamState,
} from './cody/types'

// 类型透传：消费方（Cody.tsx / top-navbar.tsx / streaming-message.tsx 等）
// 一律从本文件 import，拆分只是内部实现细节，公开接口保持不变。
export type { CodyForm, CodyLaunchAnchor, CodyStreamState }

const MIN_GLASS_OPACITY = 0.4
const DEFAULT_GLASS_OPACITY = 0.8

export const useCodyStore = create<CodyState>()(
    persist(
        (set, get) => ({
            // Conversation / streaming 初始状态
            conversationId: null,
            conversations: [],
            messages: [],
            currentSessionId: null,
            lastUserMessage: null,
            glassOpacity: DEFAULT_GLASS_OPACITY,
            stream: { ...initialStream },
            form: 'inline',
            position: null,
            size: null,
            launchAnchor: null,

            // 消息与流（sendMessage / retryLastMessage / cancelSession）
            ...createMessageActions(set, get),

            // 会话管理（loadConversations / loadConversation / deleteConversation / newConversation）
            ...createConversationActions(set, get),

            // UI —— Cody 形态机 + 悬浮位置
            setForm: (form: CodyForm) => set({ form }),

            summon: () => set({ form: 'bar' }),

            // 回收 = 最小化：飞回栖木，会话与消息保留
            recall: () => set({ form: 'inline' }),

            expand: () => set((s) => (s.form === 'bar' ? { form: 'panel' } : {})),

            collapse: () => set({ form: 'bar' }),

            toggleFullscreen: () =>
                set((s) => ({
                    form: s.form === 'fullscreen' ? (s.messages.length ? 'panel' : 'bar') : 'fullscreen',
                })),

            setSize: (size: Partial<CodySize>) =>
                set((s) => {
                    const base = s.size ?? DEFAULT_CODY_SIZE
                    return {
                        size: {
                            barWidth: size.barWidth ?? base.barWidth ?? DEFAULT_CODY_SIZE.barWidth,
                            panelWidth: size.panelWidth ?? base.panelWidth ?? DEFAULT_CODY_SIZE.panelWidth,
                            panelHeight: size.panelHeight ?? base.panelHeight ?? DEFAULT_CODY_SIZE.panelHeight,
                        },
                    }
                }),

            setPosition: (pos: { x: number; y: number }) => set({ position: pos }),

            setLaunchAnchor: (anchor: CodyLaunchAnchor | null) => set({ launchAnchor: anchor }),

            setGlassOpacity: (glassOpacity: number) =>
                set({ glassOpacity: Math.min(1, Math.max(MIN_GLASS_OPACITY, glassOpacity)) }),
        }),
        {
            name: 'cody-storage',
            partialize: (state) => ({
                conversationId: state.conversationId,
                position: state.position,
                size: state.size,
                glassOpacity: state.glassOpacity,
            }),
        },
    ),
)
