'use client'

// 迷你趋势线（StatTile 内嵌）：2px 线 + 末点标记；无轴无网格（上下文由宿主提供）。
export function Sparkline({ points, color = '#2a78d6', width = 96, height = 28 }: { points: number[]; color?: string; width?: number; height?: number }) {
    if (points.length < 2) return null
    const max = Math.max(...points, 1)
    const min = Math.min(...points, 0)
    const range = Math.max(max - min, 1)
    const stepX = width / (points.length - 1)
    const toY = (value: number) => height - 3 - ((value - min) / range) * (height - 6)
    const path = points.map((value, index) => `${index === 0 ? 'M' : 'L'}${(index * stepX).toFixed(1)},${toY(value).toFixed(1)}`).join(' ')
    const lastX = (points.length - 1) * stepX
    const lastY = toY(points[points.length - 1])
    return (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="shrink-0">
            <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={lastX} cy={lastY} r={2.5} fill={color} />
        </svg>
    )
}
