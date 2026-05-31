'use client'

/**
 * Cody 页面感知 store。
 *
 * - 持有当前 PageContext 快照（由 Cody 组件根据 usePathname 同步写入）。
 * - 持有页面可选注入的动态资源（extraResources）。
 * - 动作桥：advisor 经 request_page_action 工具发来的动作落到 pendingAction，
 *   Cody 组件在 React 上下文里消费并执行（router.push 等），执行后清空。
 *   store 本身不 import next/navigation，保持纯净。
 */

import { create } from 'zustand'
import {
    derivePageContext,
    type PageContext,
    type PageResource,
} from '@/lib/cody/page-context'

export interface PendingPageAction {
    actionId: string
    params?: Record<string, unknown>
    /** 去重用：同一 tool_use 事件只执行一次。 */
    nonce: string
}

interface CodyPageContextState {
    pathname: string
    extraResources: PageResource[]
    context: PageContext
    pendingAction: PendingPageAction | null

    /** Cody 组件在路由变化时调用，重算 context 快照。 */
    syncPath: (pathname: string) => void
    /** 页面可选注入/清空动态资源（如当前 codeset 名、选中节点）。 */
    setExtraResources: (resources: PageResource[]) => void
    /** 取当前快照（sendMessage 时序列化进请求）。 */
    getSnapshot: () => PageContext
    /** 动作桥入口：advisor 请求执行某个页面动作。 */
    requestAction: (actionId: string, params?: Record<string, unknown>) => void
    /** Cody 消费完 pendingAction 后清空。 */
    clearPendingAction: () => void
}

const initialPath = typeof window !== 'undefined' ? window.location.pathname : '/'

export const useCodyPageContextStore = create<CodyPageContextState>((set, get) => ({
    pathname: initialPath,
    extraResources: [],
    context: derivePageContext(initialPath, []),
    pendingAction: null,

    syncPath: (pathname: string) => {
        if (pathname === get().pathname) return
        set({
            pathname,
            // 路由切换：清掉上一页注入的动态资源，避免串台
            extraResources: [],
            context: derivePageContext(pathname, []),
        })
    },

    setExtraResources: (resources: PageResource[]) => {
        const { pathname } = get()
        set({
            extraResources: resources,
            context: derivePageContext(pathname, resources),
        })
    },

    getSnapshot: () => get().context,

    requestAction: (actionId: string, params?: Record<string, unknown>) => {
        set({
            pendingAction: {
                actionId,
                params,
                nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            },
        })
    },

    clearPendingAction: () => set({ pendingAction: null }),
}))
