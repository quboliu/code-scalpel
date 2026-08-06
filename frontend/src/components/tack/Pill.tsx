'use client'

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function Pill({
    active,
    count,
    dot,
    onClick,
    children,
}: {
    active: boolean
    count?: number
    dot?: string
    onClick: () => void
    children: ReactNode
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            className={cn('tag', active ? 'tag-active' : 'tag-white')}
        >
            {/* 装饰点仅作视觉提示，选中语义由 aria-pressed 表达，对读屏隐藏 */}
            {dot && <span aria-hidden="true" className="h-2 w-2 flex-none rounded-full" style={{ backgroundColor: dot }} />}
            <span>{children}</span>
            {count != null && <span className="opacity-60">{count}</span>}
        </button>
    )
}
