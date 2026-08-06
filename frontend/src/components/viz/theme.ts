// 图表色板（dataviz 方法论：分类色定序不轮转、状态色保留、文字永远用墨色 token）。
// 已用 validate_palette.js 对 v1 白色表面校验：CVD 最差相邻 ΔE 47.2（≥12 达标）；
// aqua/yellow 对白面 <3:1 → 图表处处配直接标签补济（relief 规则）。
export const SERIES_COLORS = ['#2a78d6', '#1baf7a', '#eda100', '#4a3aa7', '#e34948'] as const

export const STATUS_COLORS = {
    good: '#0ca30c',
    warning: '#fab219',
    serious: '#ec835a',
    critical: '#d03b3b',
} as const

export const INK = {
    primary: '#0b0b0b',
    secondary: '#52514e',
    muted: '#898781',
    grid: '#e5e7eb',
    baseline: '#d1d5db',
} as const

export function seriesColor(index: number): string {
    // 超过 5 个系列折叠为 Other（灰），绝不生成新色相。
    return index < SERIES_COLORS.length ? SERIES_COLORS[index] : '#94a3b8'
}

export function formatNumber(value: number): string {
    if (!Number.isFinite(value)) return '—'
    if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
    if (Math.abs(value) >= 10_000) return `${(value / 1_000).toFixed(1)}k`
    return value.toLocaleString()
}

export function formatDurationMs(ms: number): string {
    if (!Number.isFinite(ms) || ms <= 0) return '—'
    if (ms < 1000) return `${Math.round(ms)}ms`
    if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
    return `${(ms / 60_000).toFixed(1)}m`
}
