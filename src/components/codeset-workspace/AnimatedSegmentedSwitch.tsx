'use client'

import Link from 'next/link'
import type { CSSProperties, ElementType } from 'react'
import { cn } from '@/lib/utils'

export interface AnimatedSegmentedSwitchItem {
    key: string
    label: string
    href?: string
    icon: ElementType
    disabled?: boolean
    testId?: string
}

interface AnimatedSegmentedSwitchProps {
    items: AnimatedSegmentedSwitchItem[]
    activeKey: string
    ariaLabel: string
    onChange?: (key: string) => void
    showLabels?: boolean
    variant?: 'icon' | 'compact' | 'label' | 'topbar'
    className?: string
    indicatorClassName?: string
    testId?: string
}

const variantColumns = {
    icon: '36px',
    compact: '72px',
    label: '96px',
    topbar: '30px',
}

export function AnimatedSegmentedSwitch({
    items,
    activeKey,
    ariaLabel,
    onChange,
    showLabels = true,
    variant = 'compact',
    className,
    indicatorClassName,
    testId,
}: AnimatedSegmentedSwitchProps) {
    const activeIndex = Math.max(items.findIndex((item) => item.key === activeKey), 0)

    if (variant === 'topbar') {
        return (
            <div
                role="tablist"
                aria-label={ariaLabel}
                data-testid={testId}
                className={cn(
                    'inline-flex shrink-0 items-center gap-0.5 rounded-full bg-gray-50/80 px-1 py-1 text-gray-500',
                    className,
                )}
            >
                {items.map((item) => {
                    const Icon = item.icon
                    const active = item.key === activeKey
                    const revealLabel = showLabels && active
                    const itemStyle = {
                        width: active ? (showLabels ? 76 : 38) : 30,
                    } satisfies CSSProperties
                    const itemClassName = cn(
                        'inline-flex h-7 min-w-0 items-center justify-center overflow-hidden rounded-full outline-none transition-[width,background-color,color,box-shadow] duration-300 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                        active
                            ? 'bg-gray-100 text-gray-950'
                            : 'text-gray-500 hover:bg-gray-100 hover:text-gray-950 focus-visible:ring-2 focus-visible:ring-gray-300',
                        item.disabled && 'pointer-events-none opacity-50',
                    )
                    const content = (
                        <>
                            <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                            <span className={cn(revealLabel ? 'ml-1.5 truncate text-[11px] font-semibold' : 'sr-only')}>{item.label}</span>
                        </>
                    )

                    if (item.href) {
                        return (
                            <Link
                                key={item.key}
                                href={item.href}
                                role="tab"
                                aria-selected={active}
                                aria-current={active ? 'page' : undefined}
                                aria-label={item.label}
                                title={item.label}
                                data-testid={item.testId}
                                className={itemClassName}
                                style={itemStyle}
                            >
                                {content}
                            </Link>
                        )
                    }

                    return (
                        <button
                            key={item.key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            aria-label={item.label}
                            title={item.label}
                            data-testid={item.testId}
                            disabled={item.disabled}
                            onClick={() => onChange?.(item.key)}
                            className={itemClassName}
                        >
                            {content}
                        </button>
                    )
                })}
            </div>
        )
    }

    const gridStyle = {
        gridTemplateColumns: `repeat(${items.length}, minmax(${variantColumns[variant]}, 1fr))`,
    } satisfies CSSProperties
    const indicatorStyle = {
        width: `calc((100% - 8px) / ${items.length})`,
        transform: `translateX(${activeIndex * 100}%)`,
    } satisfies CSSProperties

    return (
        <div
            role="tablist"
            aria-label={ariaLabel}
            data-testid={testId}
            className={cn(
                'relative inline-grid shrink-0 rounded-xl border border-gray-200 bg-white/95 p-1 shadow-sm backdrop-blur-sm',
                className,
            )}
            style={gridStyle}
        >
            <span
                aria-hidden="true"
                className={cn(
                    'absolute left-1 top-1 h-[calc(100%-8px)] rounded-lg bg-gray-950 shadow-sm transition-transform duration-300 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                    indicatorClassName,
                )}
                style={indicatorStyle}
            />

            {items.map((item) => {
                const Icon = item.icon
                const active = item.key === activeKey
                const itemClassName = cn(
                    'relative z-10 inline-flex h-8 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold outline-none transition-[color,transform] duration-200 motion-reduce:transition-none',
                    active
                        ? 'scale-[1.02] text-white'
                        : 'text-gray-500 hover:text-gray-950 focus-visible:ring-2 focus-visible:ring-gray-300',
                    item.disabled && 'pointer-events-none opacity-50',
                )
                const content = (
                    <>
                        <Icon className={cn('h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none', active && 'scale-110')} />
                        <span className={cn(showLabels ? 'truncate' : 'sr-only')}>{item.label}</span>
                    </>
                )

                if (item.href) {
                    return (
                        <Link
                            key={item.key}
                            href={item.href}
                            role="tab"
                            aria-selected={active}
                            aria-current={active ? 'page' : undefined}
                            aria-label={item.label}
                            title={item.label}
                            data-testid={item.testId}
                            className={itemClassName}
                        >
                            {content}
                        </Link>
                    )
                }

                return (
                    <button
                        key={item.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={item.label}
                        title={item.label}
                        data-testid={item.testId}
                        disabled={item.disabled}
                        onClick={() => onChange?.(item.key)}
                        className={itemClassName}
                    >
                        {content}
                    </button>
                )
            })}
        </div>
    )
}
