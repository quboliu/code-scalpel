'use client'

import { STATUS_COLORS } from './theme'

// 利用率条（worker pool）：busy/size 占比 + 队列深度徽标。>85% 转警示色
//（状态色永远配文字，不裸靠颜色）。
export function UtilBar({ label, busy, size, queueDepth, available = true }: { label: string; busy: number; size: number; queueDepth?: number; available?: boolean }) {
    const capacity = Math.max(size, 1)
    const ratio = Math.min(busy / capacity, 1)
    const hot = ratio > 0.85
    return (
        <div className="flex items-center gap-2" title={`${label}: ${busy}/${size} busy${queueDepth ? ` · 队列 ${queueDepth}` : ''}`}>
            <span className="w-16 truncate font-mono text-[11px] text-gray-600">{label}</span>
            <span className="relative h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-gray-100">
                <span
                    className="absolute inset-y-0 left-0 rounded-full transition-[width]"
                    style={{ width: `${ratio * 100}%`, backgroundColor: available ? (hot ? STATUS_COLORS.serious : '#2a78d6') : '#d1d5db' }}
                />
            </span>
            <span className="w-12 shrink-0 text-right font-mono text-[11px] tabular-nums text-gray-700">
                {busy}/{size}
            </span>
            {queueDepth !== undefined && queueDepth > 0 ? (
                <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">队列 {queueDepth}</span>
            ) : null}
            {!available ? <span className="shrink-0 text-[10px] text-gray-400">离线</span> : null}
        </div>
    )
}
