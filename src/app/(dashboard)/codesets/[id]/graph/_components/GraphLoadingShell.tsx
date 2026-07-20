'use client'

// GraphLoadingShell —— 图谱路由与 dynamic chunk 共用的唯一加载壳。
//
// 单一 shared source：route loading.tsx 与 page.tsx 里三个 next/dynamic
// 的 loading fallback 都渲染本组件，只用 variant 区分画布内部的轻量轮廓，
// 不再让深链 ?view=map / ?view=cards 先看到错误的形状。
// 所有 variant 共用一个中性亮色壳：顶部工具条轮廓 + 全宽画布，
// 不假设任何 280px 固定左轨；动效仅 motion-safe:animate-pulse。

import { useI18n } from '@/lib/i18n'

export type GraphLoadingVariant = 'shell' | 'graph' | 'map' | 'cards'

type GraphLoadingShellProps = {
    variant?: GraphLoadingVariant
}

function ShellCanvas() {
    return (
        <div className="absolute inset-6 rounded-lg border border-border bg-muted/30" />
    )
}

function GraphCanvas() {
    return (
        <div className="absolute inset-6 rounded-lg border border-border bg-muted/20">
            <svg className="h-full w-full" viewBox="0 0 640 360" fill="none" aria-hidden="true">
                <path d="M180 180 L320 120 M320 120 L460 200 M180 180 L300 260 M300 260 L460 200" className="stroke-muted-foreground/20" strokeWidth="2" />
                <circle cx="180" cy="180" r="18" className="fill-muted" />
                <circle cx="320" cy="120" r="22" className="fill-muted" />
                <circle cx="460" cy="200" r="18" className="fill-muted/80" />
                <circle cx="300" cy="260" r="14" className="fill-muted/70" />
            </svg>
        </div>
    )
}

function MapCanvas() {
    return (
        <div className="absolute inset-6 rounded-lg border border-border bg-muted/20">
            <svg className="h-full w-full" viewBox="0 0 640 360" fill="none" aria-hidden="true">
                <path d="M0 120 C160 100 320 160 640 110" className="stroke-muted-foreground/20" strokeWidth="3" />
                <path d="M80 0 C120 140 60 240 140 360" className="stroke-muted-foreground/15" strokeWidth="3" />
                <path d="M320 0 C300 120 380 220 340 360" className="stroke-muted-foreground/15" strokeWidth="3" />
                <path d="M520 0 C560 120 500 260 580 360" className="stroke-muted-foreground/15" strokeWidth="3" />
                <rect x="180" y="150" width="90" height="60" rx="6" className="fill-muted/70" />
                <rect x="400" y="60" width="70" height="50" rx="6" className="fill-muted/60" />
                <rect x="420" y="230" width="100" height="70" rx="6" className="fill-muted/70" />
            </svg>
        </div>
    )
}

function CardsCanvas() {
    return (
        <div className="absolute inset-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="rounded-lg border border-border bg-muted/30 p-3">
                    <div className="h-3 w-2/3 rounded bg-muted" />
                    <div className="mt-3 h-2.5 w-full rounded bg-muted/70" />
                    <div className="mt-2 h-2.5 w-4/5 rounded bg-muted/60" />
                </div>
            ))}
        </div>
    )
}

const CANVAS_BY_VARIANT: Record<GraphLoadingVariant, () => JSX.Element> = {
    shell: ShellCanvas,
    graph: GraphCanvas,
    map: MapCanvas,
    cards: CardsCanvas,
}

export function GraphLoadingShell({ variant = 'shell' }: GraphLoadingShellProps) {
    const { t } = useI18n()
    const Canvas = CANVAS_BY_VARIANT[variant]

    return (
        <div
            className="flex h-full min-h-[520px] flex-1 flex-col bg-background"
            data-testid="codeset-graph-loading"
            data-loading-variant={variant}
            role="status"
            aria-busy="true"
            aria-label={t('graph.loadingAriaLabel')}
        >
            <div className="flex h-12 items-center gap-3 border-b border-border px-4" aria-hidden="true">
                <div className="h-4 w-28 rounded bg-muted motion-safe:animate-pulse" />
                <div className="h-4 w-20 rounded bg-muted/70 motion-safe:animate-pulse" />
                <div className="h-4 w-20 rounded bg-muted/70 motion-safe:animate-pulse" />
            </div>
            <div className="relative min-h-0 flex-1 overflow-hidden" aria-hidden="true">
                <div className="absolute inset-0 motion-safe:animate-pulse">
                    <Canvas />
                </div>
            </div>
        </div>
    )
}
