'use client'

import { STATUS_COLORS } from './theme'

export interface StatusCell {
    key: string
    status: 'success' | 'failed' | 'running' | 'pending' | 'other'
    title?: string
}

// 分布统计：读屏拿到成功/失败/运行中分布而非只有计数。
export interface StatusSummary {
    total: number
    success: number
    failed: number
    running: number
    pending: number
    other: number
}

const CELL_COLOR: Record<StatusCell['status'], string> = {
    success: STATUS_COLORS.good,
    failed: STATUS_COLORS.critical,
    running: '#2a78d6',
    pending: '#d1d5db',
    other: '#94a3b8',
}

export function summarizeCells(cells: StatusCell[]): StatusSummary {
    const summary: StatusSummary = { total: cells.length, success: 0, failed: 0, running: 0, pending: 0, other: 0 }
    for (const cell of cells) summary[cell.status] += 1
    return summary
}

// 默认中文汇总（共享件无 i18n 上下文的兜底）；消费方经 label 注入本地化文案。
function defaultLabel(summary: StatusSummary): string {
    const parts: string[] = []
    if (summary.success > 0) parts.push(`${summary.success} 成功`)
    if (summary.failed > 0) parts.push(`${summary.failed} 失败`)
    if (summary.running > 0) parts.push(`${summary.running} 运行中`)
    if (summary.pending > 0) parts.push(`${summary.pending} 等待中`)
    if (summary.other > 0) parts.push(`${summary.other} 其他`)
    return `近 ${summary.total} 次运行：${parts.join('，')}`
}

// 运行历史色块带：一格一次运行（近 N 次），扫一眼即知成败节律。
// aria-label 含分布摘要；label 可注入本地化格式，title 供消费方写明数据口径。
export function StatusStrip({
    cells,
    max = 40,
    label = defaultLabel,
    title,
}: {
    cells: StatusCell[]
    max?: number
    label?: (summary: StatusSummary) => string
    title?: string
}) {
    const shown = cells.slice(0, max)
    if (shown.length === 0) return <span className="text-[11px] text-gray-400">—</span>
    return (
        <div className="flex flex-wrap items-center gap-[3px]" role="img" aria-label={label(summarizeCells(shown))} title={title}>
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
