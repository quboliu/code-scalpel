'use client'

import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface SelectionActionBarProps {
    count: number
    /** 领域主操作位：容纳消费者的 Button/Link，组件本身不写死任何业务动作。 */
    primaryAction: ReactNode
    onClear: () => void
    /** region 的可访问名（必填，消费者按 locale 提供，组件不设英文默认）。 */
    label: string
    /** 清除按钮文案（必填，消费者按 locale 提供，组件不设英文默认）。 */
    clearLabel: string
    /** 计数文案格式化（必填）：live 区只渲染其返回值，保证收到真实 count。 */
    formatCount: (count: number) => ReactNode
    className?: string
}

// 选中批量操作底座：只做 chrome（region/count/清除），不做 fixed/sticky 定位决策——由页面消费者决定挂点。
export function SelectionActionBar({
    count,
    primaryAction,
    onClear,
    label,
    clearLabel,
    formatCount,
    className,
}: SelectionActionBarProps) {
    return (
        <div
            role="region"
            aria-label={label}
            className={cn(
                'flex w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-background px-3 py-2 shadow-sm',
                className
            )}
        >
            <span aria-live="polite" className="flex-none text-sm font-medium text-foreground">
                {formatCount(count)}
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{primaryAction}</div>
            <Button type="button" variant="ghost" size="sm" onClick={onClear} className="flex-none">
                {clearLabel}
            </Button>
        </div>
    )
}
