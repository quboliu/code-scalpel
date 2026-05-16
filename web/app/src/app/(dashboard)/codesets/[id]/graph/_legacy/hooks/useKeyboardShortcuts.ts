'use client'

import { useEffect, useRef } from 'react'

export type ShortcutCategory = 'General' | 'Navigation' | 'View' | 'Tour'

export interface KeyboardShortcut {
    /** 单键（不含修饰键）；区分大小写按浏览器 key 值 */
    key: string
    shiftKey?: boolean
    ctrlKey?: boolean
    metaKey?: boolean
    altKey?: boolean
    description: string
    category: ShortcutCategory
    action: () => void
}

/**
 * 把一组快捷键绑定到 window keydown。
 *
 * 设计原则（参考 Understand-Anything 原型）：
 *   - 在 input / textarea / contenteditable 内不触发（避免抢用户输入）
 *   - shortcuts 数组任何变化都重新绑定（hook 依赖项放在 shortcuts ref 里）
 *   - 多键修饰必须完全匹配（避免 Cmd+/ 误触发 /）
 */
export function useKeyboardShortcuts(shortcuts: KeyboardShortcut[]) {
    const shortcutsRef = useRef(shortcuts)
    shortcutsRef.current = shortcuts

    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            // 在表单输入控件内不拦截
            const target = e.target as HTMLElement | null
            if (target) {
                const tag = target.tagName?.toLowerCase()
                if (tag === 'input' || tag === 'textarea' || tag === 'select') return
                if (target.isContentEditable) return
            }

            for (const sc of shortcutsRef.current) {
                if (sc.key !== e.key) continue
                if (!!sc.shiftKey !== e.shiftKey) continue
                if (!!sc.ctrlKey !== e.ctrlKey) continue
                if (!!sc.metaKey !== e.metaKey) continue
                if (!!sc.altKey !== e.altKey) continue

                e.preventDefault()
                sc.action()
                return
            }
        }

        window.addEventListener('keydown', handler)
        return () => window.removeEventListener('keydown', handler)
    }, [])
}

/** 格式化快捷键 key 为可读字符串（用于 Help Modal）*/
export function formatShortcut(sc: KeyboardShortcut): string {
    const parts: string[] = []
    if (sc.metaKey) parts.push('⌘')
    if (sc.ctrlKey) parts.push('Ctrl')
    if (sc.altKey) parts.push('Alt')
    if (sc.shiftKey) parts.push('Shift')
    const keyLabel = sc.key.length === 1
        ? sc.key.toUpperCase()
        : sc.key.replace(/^Arrow/, '')
    parts.push(keyLabel)
    return parts.join(' + ')
}
