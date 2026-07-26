'use client'

import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface PaneRailChromeProps {
    side: 'left' | 'right'
    /** 面板标题：折叠时在轨道内旋转展示，展开时在面板头部展示。 */
    title: string
    expanded: boolean
    onToggle: (expanded: boolean) => void
    /** 被控面板 id；组件把该 id 赋给内部面板容器，保证 aria-controls 始终有效。 */
    'aria-controls': string
    /** toggle 的可访问名（必填）：由消费者按 locale 提供，组件不拼接英文默认，也不把 title 单独当可访问名。 */
    toggleLabel: string
    /** 自定义 toggle 图标；缺省按 side/expanded 给方向箭头（装饰性，aria-hidden）。 */
    toggleIcon?: ReactNode
    children?: ReactNode
    className?: string
}

export function PaneRailChrome({
    side,
    title,
    expanded,
    onToggle,
    'aria-controls': ariaControls,
    toggleLabel,
    toggleIcon,
    children,
    className,
}: PaneRailChromeProps) {
    const CollapseIcon = side === 'left' ? ChevronLeft : ChevronRight
    const ExpandIcon = side === 'left' ? ChevronRight : ChevronLeft
    const Icon = expanded ? CollapseIcon : ExpandIcon

    return (
        <div data-side={side} className={cn('flex h-full min-h-0', side === 'right' && 'flex-row-reverse', className)}>
            {/* 折叠轨：始终可见，承载 toggle 与折叠态的旋转标题 */}
            <div
                className={cn(
                    'flex w-9 flex-none flex-col items-center gap-2 border-border bg-background py-2',
                    side === 'left' ? 'border-r' : 'border-l'
                )}
            >
                <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={ariaControls}
                    aria-label={toggleLabel}
                    onClick={() => onToggle(!expanded)}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    {toggleIcon ?? <Icon className="h-4 w-4" aria-hidden="true" />}
                </button>
                {!expanded && (
                    <span aria-hidden="true" className="select-none text-xs font-medium text-muted-foreground [writing-mode:vertical-rl]">
                        {title}
                    </span>
                )}
            </div>
            {/* 被控面板：始终挂载（保住消费者内部状态），折叠时 hidden 脱离 a11y 树与 tab 序 */}
            <div id={ariaControls} hidden={!expanded} className="min-w-0 flex-1 overflow-y-auto">
                {expanded && (
                    <div className="border-b border-border px-3 py-2 text-sm font-semibold text-foreground">{title}</div>
                )}
                {children}
            </div>
        </div>
    )
}
