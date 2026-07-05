'use client'

import { formatNumber } from './theme'

export interface BarRowDatum {
    label: string
    value: number
    color: string
    /** 右侧附注（如错误率），可选 */
    note?: string
}

// 横向条形组：类目对比的默认形态（工具热点/类型分布）。细条 + 圆角端 +
// 永远直接标签（值不上色，用墨色 —— 文字穿文字 token 规则）。
export function BarRow({ data, maxItems = 8, unit }: { data: BarRowDatum[]; maxItems?: number; unit?: string }) {
    const shown = data.slice(0, maxItems)
    const max = Math.max(...shown.map((d) => d.value), 1)
    if (shown.length === 0) return <p className="py-6 text-center text-xs text-gray-400">—</p>
    return (
        <div className="space-y-1.5">
            {shown.map((datum) => (
                <div key={datum.label} className="group flex items-center gap-2" title={`${datum.label}: ${formatNumber(datum.value)}${unit ? ` ${unit}` : ''}${datum.note ? ` · ${datum.note}` : ''}`}>
                    <span className="w-[38%] truncate text-right text-[11px] text-gray-600">{datum.label}</span>
                    <span className="relative h-3.5 min-w-0 flex-1 overflow-hidden rounded-sm bg-gray-100">
                        <span
                            className="absolute inset-y-0 left-0 rounded-sm transition-[width]"
                            style={{ width: `${Math.max((datum.value / max) * 100, 2)}%`, backgroundColor: datum.color }}
                        />
                    </span>
                    <span className="w-14 shrink-0 font-mono text-[11px] tabular-nums text-gray-700">{formatNumber(datum.value)}</span>
                    {datum.note ? <span className="w-12 shrink-0 text-right text-[10px] text-gray-400">{datum.note}</span> : null}
                </div>
            ))}
        </div>
    )
}
