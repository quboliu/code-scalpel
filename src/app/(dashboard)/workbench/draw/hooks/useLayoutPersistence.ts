'use client'

import { useCallback, useEffect, useState } from 'react'
import { LAYOUT_STORAGE_KEY, type PanelKey } from '../lib/layout-defaults'

/**
 * Persisted layout state for the three-pane shell.
 *
 * react-resizable-panels owns panel sizes (via its own autoSaveId mechanism),
 * so this hook only needs to track:
 *   - which panels the user has explicitly collapsed (toggle buttons)
 *   - whether full-screen mode is engaged (collapses left + right)
 *   - active theme ('light' | 'dark' | 'system')
 *
 * Persisted under a single localStorage key so layout migrates atomically.
 */
export type LayoutState = {
    collapsed: Record<PanelKey, boolean>
    fullscreen: boolean
    theme: 'light' | 'dark' | 'system'
}

const DEFAULT_STATE: LayoutState = {
    collapsed: { left: false, right: false, code: true }, // code 默认收起到状态条
    fullscreen: false,
    theme: 'system',
}

function loadFromStorage(): LayoutState {
    if (typeof window === 'undefined') return DEFAULT_STATE
    try {
        const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY)
        if (!raw) return DEFAULT_STATE
        const parsed = JSON.parse(raw)
        // Lenient merge: 缺字段走默认值，多余字段忽略。
        return {
            collapsed: { ...DEFAULT_STATE.collapsed, ...(parsed.collapsed ?? {}) },
            fullscreen: !!parsed.fullscreen,
            theme: parsed.theme ?? DEFAULT_STATE.theme,
        }
    } catch {
        return DEFAULT_STATE
    }
}

function saveToStorage(state: LayoutState) {
    if (typeof window === 'undefined') return
    try {
        window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(state))
    } catch {
        // ignore quota / privacy-mode errors
    }
}

export function useLayoutPersistence() {
    const [state, setState] = useState<LayoutState>(DEFAULT_STATE)

    // 客户端水合：第一次渲染读 localStorage，避免 SSR / hydration 不一致。
    useEffect(() => {
        setState(loadFromStorage())
    }, [])

    // 每次状态变化即持久化（不防抖 —— 写 localStorage 是微秒级，且不在热路径）。
    useEffect(() => {
        saveToStorage(state)
    }, [state])

    // 把 theme 同步到 <html> 的 data-theme 与 class，使 Tailwind 暗色 selector 生效。
    useEffect(() => {
        if (typeof document === 'undefined') return
        const html = document.documentElement
        const effective =
            state.theme === 'system'
                ? window.matchMedia?.('(prefers-color-scheme: dark)').matches
                    ? 'dark'
                    : 'light'
                : state.theme
        html.dataset.theme = effective
        html.classList.toggle('dark', effective === 'dark')
    }, [state.theme])

    const toggleCollapsed = useCallback((key: PanelKey) => {
        setState((s) => ({ ...s, collapsed: { ...s.collapsed, [key]: !s.collapsed[key] } }))
    }, [])

    // 幂等设值（区别于 toggle）；Split 模式自动收起 / 恢复 AIChat 用。
    const setCollapsed = useCallback((key: PanelKey, value: boolean) => {
        setState((s) => (s.collapsed[key] === value ? s : { ...s, collapsed: { ...s.collapsed, [key]: value } }))
    }, [])

    const toggleFullscreen = useCallback(() => {
        setState((s) => ({ ...s, fullscreen: !s.fullscreen }))
    }, [])

    const setTheme = useCallback((theme: LayoutState['theme']) => {
        setState((s) => ({ ...s, theme }))
    }, [])

    return { state, toggleCollapsed, setCollapsed, toggleFullscreen, setTheme }
}
