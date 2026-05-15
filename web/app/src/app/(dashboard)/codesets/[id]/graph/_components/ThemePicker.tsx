'use client'

import { useCallback, useEffect, useState } from 'react'
import { Moon, Sun, Check } from 'lucide-react'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export type GraphTheme = 'dark-luxury' | 'light'

const STORAGE_KEY = 'graph-theme'
const DEFAULT_THEME: GraphTheme = 'dark-luxury'

/** Resolve the initial theme: ?legacy=1 forces light; otherwise read localStorage; otherwise default. */
export function resolveInitialGraphTheme(): GraphTheme {
    if (typeof window === 'undefined') return DEFAULT_THEME
    const params = new URLSearchParams(window.location.search)
    if (params.get('legacy') === '1') return 'light'
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'dark-luxury' || saved === 'light') return saved
    return DEFAULT_THEME
}

interface ThemePickerProps {
    theme: GraphTheme
    onThemeChange: (theme: GraphTheme) => void
    locale?: string
}

/**
 * 图谱模块专用主题切换器。
 * - dark-luxury：原型黑金奢华
 * - light：HuggingFace 亮色（fallback / 回滚）
 * 切换写入 localStorage，下次进入沿用上次选择。
 */
export function ThemePicker({ theme, onThemeChange, locale }: ThemePickerProps) {
    const handleSelect = useCallback(
        (next: GraphTheme) => {
            onThemeChange(next)
            try {
                window.localStorage.setItem(STORAGE_KEY, next)
            } catch {
                // Storage 不可用时静默——主题仍然在本次会话生效
            }
        },
        [onThemeChange],
    )

    const isZh = locale === 'zh'
    const Icon = theme === 'dark-luxury' ? Moon : Sun

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    title={isZh ? '主题' : 'Theme'}
                    className="inline-flex items-center rounded border p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                    <Icon className="h-3.5 w-3.5" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[180px]">
                <DropdownMenuItem onSelect={() => handleSelect('dark-luxury')}>
                    <Moon className="mr-2 h-3.5 w-3.5" />
                    <span className="flex-1">{isZh ? '深色 · 奢华' : 'Dark · Luxury'}</span>
                    {theme === 'dark-luxury' && <Check className="ml-2 h-3.5 w-3.5 text-primary" />}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleSelect('light')}>
                    <Sun className="mr-2 h-3.5 w-3.5" />
                    <span className="flex-1">{isZh ? '亮色' : 'Light'}</span>
                    {theme === 'light' && <Check className="ml-2 h-3.5 w-3.5 text-primary" />}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}

/**
 * 把 graph theme 应用到 <html> 根元素（仅图谱路由生效，离开时 cleanup 自动恢复）。
 *
 * 为什么挂在 <html> 而不是 wrapper div：
 *   只挂在 wrapper 上时，dashboard layout 的 TopNavbar / codeset layout 的 breadcrumb +
 *   tab 区位于 wrapper 之外，依然是亮色 token，跟黑金的图谱卡片形成强烈视觉断层。
 *   把 data-theme 注入 <html> 后，整个视口在图谱路由内全部走黑金主题；
 *   离开图谱路由时 useEffect 的 cleanup 立即移除该属性，其他页面回到亮色。
 *
 * 用法：在 graph/page.tsx 最外层调用 useGraphTheme()，无需把返回值绑到 DOM —— 副作用已生效。
 */
export function useGraphTheme() {
    const [theme, setTheme] = useState<GraphTheme>(DEFAULT_THEME)

    // 首次挂载后从 URL / localStorage 解析（避免 SSR 时访问 window）
    useEffect(() => {
        setTheme(resolveInitialGraphTheme())
    }, [])

    // 把 theme 写入 <html data-theme="...">；卸载时恢复
    useEffect(() => {
        if (typeof document === 'undefined') return
        const root = document.documentElement
        const previous = root.getAttribute('data-theme')
        root.setAttribute('data-theme', theme)
        return () => {
            if (previous === null) {
                root.removeAttribute('data-theme')
            } else {
                root.setAttribute('data-theme', previous)
            }
        }
    }, [theme])

    return { theme, setTheme }
}
