'use client'

import { Scissors } from 'lucide-react'
import type { ContextCompactEventData } from '@/lib/types/agent'

interface CompactIndicatorProps {
    events: ContextCompactEventData[]
}

export function CompactIndicator({ events }: CompactIndicatorProps) {
    if (events.length === 0) return null

    const latest = events[events.length - 1]

    return (
        <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 dark:bg-amber-950 dark:text-amber-300 px-3 py-1.5 rounded-md border border-amber-200 dark:border-amber-800">
            <Scissors className="h-3 w-3 shrink-0" />
            <span>
                上下文压缩（{latest.strategy}）：
                {latest.before_tokens.toLocaleString()} → {latest.after_tokens.toLocaleString()} tokens
            </span>
        </div>
    )
}
