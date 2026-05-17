'use client'

import { Maximize2, Minimize2, Moon, PanelLeftClose, PanelRightClose, Sun } from 'lucide-react'
import type { LayoutState } from '../../hooks/useLayoutPersistence'

type Props = {
    state: LayoutState
    onToggleLeft: () => void
    onToggleRight: () => void
    onToggleFullscreen: () => void
    onSetTheme: (theme: LayoutState['theme']) => void
    engineLabel?: string
}

/**
 * Draw V3 顶部工具条。本阶段（P3）刻意保持窄：只暴露与布局 / 主题直接相关
 * 的控件。模型切换、引擎切换、模板抽屉这些跟内容相关的入口仍住在中栏 /
 * 左栏的子组件内，让顶部专注于「窗口管理」。
 *
 * 后续 P6 可在 ml-auto 之后插入「模型 ▾」与「帮助」按钮；P5 引入路由跳转
 * 到 /diagram-sets 管理页时再加「图集库 ↗」。
 */
export function TopToolbar({
    state,
    onToggleLeft,
    onToggleRight,
    onToggleFullscreen,
    onSetTheme,
    engineLabel,
}: Props) {
    const isDark =
        state.theme === 'dark' ||
        (state.theme === 'system' &&
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-color-scheme: dark)').matches)

    return (
        <div className="flex h-10 items-center gap-2 border-b border-border bg-background px-3 text-sm">
            <div className="flex items-center gap-2">
                <span className="font-semibold tracking-tight">Draw V3</span>
                {engineLabel ? (
                    <span className="text-xs text-muted-foreground">· {engineLabel}</span>
                ) : null}
            </div>

            <div className="ml-auto flex items-center gap-1">
                <button
                    type="button"
                    aria-label={state.collapsed.left ? '展开左栏' : '折叠左栏'}
                    title={state.collapsed.left ? '展开左栏' : '折叠左栏'}
                    onClick={onToggleLeft}
                    disabled={state.fullscreen}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                >
                    <PanelLeftClose size={16} />
                </button>
                <button
                    type="button"
                    aria-label={state.collapsed.right ? '展开右栏' : '折叠右栏'}
                    title={state.collapsed.right ? '展开右栏' : '折叠右栏'}
                    onClick={onToggleRight}
                    disabled={state.fullscreen}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                >
                    <PanelRightClose size={16} />
                </button>
                <button
                    type="button"
                    aria-label={state.fullscreen ? '退出全屏画布' : '全屏画布'}
                    title={state.fullscreen ? '退出全屏画布' : '全屏画布'}
                    onClick={onToggleFullscreen}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                    {state.fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
                <button
                    type="button"
                    aria-label="切换主题"
                    title={`当前：${state.theme}（点击循环 light / dark / system）`}
                    onClick={() => {
                        const next: LayoutState['theme'] =
                            state.theme === 'light'
                                ? 'dark'
                                : state.theme === 'dark'
                                  ? 'system'
                                  : 'light'
                        onSetTheme(next)
                    }}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                    {isDark ? <Sun size={16} /> : <Moon size={16} />}
                </button>
            </div>
        </div>
    )
}
