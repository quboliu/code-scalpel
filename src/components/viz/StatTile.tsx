'use client'

import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

import { Sparkline } from './Sparkline'
import { INK } from './theme'

export interface StatTileProps {
    label: string
    value: string
    icon?: LucideIcon
    /** 状态语气：影响数值颜色（默认墨色；danger/warn 用状态色） */
    tone?: 'default' | 'good' | 'warning' | 'critical'
    hint?: string
    spark?: number[]
    sparkColor?: string
    href?: string
    testId?: string
    /** 初次加载骨架态：占位等尺寸，不用 0/— 冒充最终值 */
    loading?: boolean
}

const TONE_TEXT: Record<NonNullable<StatTileProps['tone']>, string> = {
    default: 'text-gray-950',
    good: 'text-emerald-700',
    warning: 'text-amber-600',
    critical: 'text-red-600',
}

// KPI 磁贴：大数字主角 + 次要行（hint / spark）。指标注册表的渲染目标。
// loading 时渲染等尺寸骨架并置 aria-busy，不渲染 value/hint（避免用 0/— 说谎）。
export function StatTile({ label, value, icon: Icon, tone = 'default', hint, spark, sparkColor, href, testId, loading = false }: StatTileProps) {
    const body = (
        <div
            className={cn(
                'flex h-full flex-col justify-between rounded-xl border border-gray-200 bg-white px-4 py-3 transition-colors',
                href && 'hover:border-gray-400',
            )}
            data-testid={testId}
            aria-busy={loading || undefined}
        >
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
                {Icon ? <Icon className="h-3.5 w-3.5 text-gray-400" /> : null}
                <span className="truncate">{label}</span>
            </div>
            {loading ? (
                <div className="mt-1.5 space-y-1.5" data-testid={testId ? `${testId}-skeleton` : 'stat-tile-skeleton'} aria-hidden="true">
                    <div className="h-6 w-2/3 animate-pulse rounded bg-gray-100" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-gray-100" />
                </div>
            ) : (
                <>
                    <div className="mt-1.5 flex items-end justify-between gap-2">
                        <span className={cn('text-2xl font-semibold leading-none tracking-tight', TONE_TEXT[tone])}>{value}</span>
                        {spark && spark.length > 1 ? <Sparkline points={spark} color={sparkColor ?? INK.baseline} /> : null}
                    </div>
                    {hint ? <p className="mt-1 truncate text-[11px] text-gray-400">{hint}</p> : null}
                </>
            )}
        </div>
    )
    return href ? <Link href={href} className="block h-full">{body}</Link> : body
}
