'use client'

import { useState } from 'react'

import { formatNumber, INK } from './theme'

export interface TrendSeries {
    key: string
    label: string
    color: string
    points: number[]
}

// 每日堆叠柱：吞吐趋势的默认形态。细柱 + 2px 段间白缝 + 悬停十字提示
//（hover 层默认必备）；≥2 系列图例常在；网格线退居极浅。
export function ColumnTrend({ days, series, height = 140 }: { days: string[]; series: TrendSeries[]; height?: number }) {
    const [hover, setHover] = useState<number | null>(null)
    const count = days.length
    if (count === 0 || series.length === 0) return <p className="py-8 text-center text-xs text-gray-400">—</p>
    const totals = days.map((_, index) => series.reduce((sum, s) => sum + (s.points[index] ?? 0), 0))
    const max = Math.max(...totals, 1)
    const plotH = height - 22

    return (
        <div>
            <div className="relative">
                {/* 网格：仅两条极浅参考线 */}
                <div className="pointer-events-none absolute inset-x-0" style={{ top: 0, height: plotH }}>
                    {[0.5, 1].map((fraction) => (
                        <div key={fraction} className="absolute inset-x-0 border-t" style={{ top: plotH * (1 - fraction), borderColor: INK.grid }} />
                    ))}
                </div>
                <div className="flex items-end gap-px" style={{ height: plotH }} onMouseLeave={() => setHover(null)}>
                    {days.map((day, index) => (
                        <div
                            key={day}
                            className="group relative flex h-full flex-1 cursor-default flex-col-reverse items-stretch"
                            onMouseEnter={() => setHover(index)}
                        >
                            {series.map((s) => {
                                const value = s.points[index] ?? 0
                                if (value <= 0) return null
                                return (
                                    <div
                                        key={s.key}
                                        className="mx-auto w-[62%] rounded-[2px]"
                                        style={{ height: `${(value / max) * 100}%`, backgroundColor: s.color, marginTop: 2, opacity: hover === null || hover === index ? 1 : 0.45 }}
                                    />
                                )
                            })}
                            {hover === index ? (
                                <div className="pointer-events-none absolute -top-1 left-1/2 z-10 w-max -translate-x-1/2 -translate-y-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-[10px] shadow-md">
                                    <p className="font-semibold text-gray-900">{day.slice(5)}</p>
                                    {series.map((s) => (
                                        <p key={s.key} className="flex items-center gap-1 text-gray-600">
                                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                                            {s.label} <span className="ml-auto pl-2 font-mono tabular-nums">{formatNumber(s.points[index] ?? 0)}</span>
                                        </p>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                    ))}
                </div>
                <div className="border-t" style={{ borderColor: INK.baseline }} />
            </div>
            <div className="mt-1 flex items-center justify-between">
                <span className="text-[10px] text-gray-400">{days[0]?.slice(5)}</span>
                <div className="flex flex-wrap items-center gap-2.5">
                    {series.map((s) => (
                        <span key={s.key} className="flex items-center gap-1 text-[10px] text-gray-500">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                            {s.label}
                        </span>
                    ))}
                </div>
                <span className="text-[10px] text-gray-400">{days[count - 1]?.slice(5)}</span>
            </div>
        </div>
    )
}
