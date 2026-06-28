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
        <button type="button" onClick={onClick} className={cn('tag', active ? 'tag-active' : 'tag-white')}>
            {dot && <span className="h-2 w-2 flex-none rounded-full" style={{ backgroundColor: dot }} />}
            <span>{children}</span>
            {count != null && <span className="opacity-60">{count}</span>}
        </button>
    )
}
