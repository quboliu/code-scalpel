'use client'

import { STATUS_COLORS } from './theme'

export interface StatusCell {
    key: string
    status: 'success' | 'failed' | 'running' | 'pending' | 'other'
    title?: string
}

const CELL_COLOR: Record<StatusCell['status'], string> = {
    success: STATUS_COLORS.good,
    failed: STATUS_COLORS.critical,
    running: '#2a78d6',
    pending: '#d1d5db',
    other: '#94a3b8',
}

// 运行历史色块带：一格一次运行（近 N 次），扫一眼即知成败节律。
export function StatusStrip({ cells, max = 40 }: { cells: StatusCell[]; max?: number }) {
    const shown = cells.slice(0, max)
    if (shown.length === 0) return <span className="text-[11px] text-gray-400">—</span>
    return (
        <div className="flex flex-wrap items-center gap-[3px]" role="img" aria-label={`近 ${shown.length} 次运行`}>
            {shown.map((cell) => (
                <span
                    key={cell.key}
                    title={cell.title}
                    className="h-3 w-1.5 rounded-[2px]"
                    style={{ backgroundColor: CELL_COLOR[cell.status] }}
                />
            ))}
        </div>
    )
}
