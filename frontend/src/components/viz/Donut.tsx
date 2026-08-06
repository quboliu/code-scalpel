'use client'

import { formatNumber } from './theme'

export interface DonutDatum {
    label: string
    value: number
    color: string
}

// 环形分布图：≤5 类的构成占比（超出折叠 Other）。中心放合计（hero number），
// 右侧图例永远在（≥2 系列必有图例规则），值用墨色。段间 2px 白缝。
export function Donut({ data, size = 120, centerLabel }: { data: DonutDatum[]; size?: number; centerLabel?: string }) {
    const total = data.reduce((sum, d) => sum + d.value, 0)
    if (total <= 0) return <p className="py-6 text-center text-xs text-gray-400">—</p>
    // 可访问名必须自包含：总量 + 每项 label/value/百分比；不硬编码英文兜底词，
    // centerLabel 缺失时以 `<total> — ...` 开头，不得退化。
    const percent = (value: number) => Math.round((value / total) * 100)
    const items = data.map((d) => `${d.label}: ${formatNumber(d.value)} (${percent(d.value)}%)`).join(', ')
    const accessibleLabel = centerLabel ? `${centerLabel}: ${formatNumber(total)} — ${items}` : `${formatNumber(total)} — ${items}`
    const radius = size / 2 - 6
    const circumference = 2 * Math.PI * radius
    let offset = 0
    return (
        <div className="flex items-center gap-4">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={accessibleLabel}>
                <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
                    {data.map((datum) => {
                        const fraction = datum.value / total
                        const dash = Math.max(fraction * circumference - 2, 0.5) // 2px 段间白缝
                        const element = (
                            <circle
                                key={datum.label}
                                cx={size / 2}
                                cy={size / 2}
                                r={radius}
                                fill="none"
                                stroke={datum.color}
                                strokeWidth={12}
                                strokeDasharray={`${dash} ${circumference - dash}`}
                                strokeDashoffset={-offset}
                            >
                                <title>{`${datum.label}: ${formatNumber(datum.value)} (${Math.round(fraction * 100)}%)`}</title>
                            </circle>
                        )
                        offset += fraction * circumference
                        return element
                    })}
                </g>
                <text x="50%" y="47%" textAnchor="middle" className="fill-gray-950 text-lg font-semibold">{formatNumber(total)}</text>
                {centerLabel ? <text x="50%" y="62%" textAnchor="middle" className="fill-gray-400 text-[9px]">{centerLabel}</text> : null}
            </svg>
            <ul className="min-w-0 flex-1 space-y-1">
                {data.map((datum) => (
                    <li key={datum.label} className="flex items-center gap-1.5 text-[11px]">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: datum.color }} />
                        <span className="min-w-0 flex-1 truncate text-gray-600">{datum.label}</span>
                        <span className="font-mono tabular-nums text-gray-700">{formatNumber(datum.value)}</span>
                        <span className="w-9 text-right text-[10px] text-gray-400">{Math.round((datum.value / total) * 100)}%</span>
                    </li>
                ))}
            </ul>
        </div>
    )
}
