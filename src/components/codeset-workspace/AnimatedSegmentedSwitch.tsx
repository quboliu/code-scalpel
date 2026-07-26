'use client'

import Link from 'next/link'
import { useRef, useState, type CSSProperties, type ElementType, type KeyboardEvent } from 'react'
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
    /** topbar 变体专用：<lg 图标态（标签以 sr-only 保留在可访问名称中），≥lg 图标+文字。
        纯 CSS 响应式（sr-only/not-sr-only + 宽度类），不做客户端窗口测量，无 hydration 跳变。 */
    responsiveLabels?: boolean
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
    responsiveLabels = false,
    variant = 'compact',
    className,
    indicatorClassName,
    testId,
}: AnimatedSegmentedSwitchProps) {
    const activeIndex = Math.max(items.findIndex((item) => item.key === activeKey), 0)

    // Roving tabindex：整组只占一个 Tab 停靠点；ArrowLeft/ArrowRight 循环、Home/End
    // 跳首尾时只移动 DOM focus，不触发路由或 onChange（Link 与 button 两种 item 同样处理）。
    const [rovingIndex, setRovingIndex] = useState<number | null>(null)
    const tabRefs = useRef<Array<HTMLElement | null>>([])
    const currentIndex = rovingIndex !== null && rovingIndex < items.length ? rovingIndex : activeIndex

    const moveFocus = (nextIndex: number) => {
        setRovingIndex(nextIndex)
        tabRefs.current[nextIndex]?.focus()
    }

    const handleTabListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const { key } = event
        if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return
        if (items.length === 0) return
        event.preventDefault()
        const focusedIndex = tabRefs.current.findIndex((element) => element === event.target)
        const fromIndex = focusedIndex >= 0 ? focusedIndex : currentIndex
        if (key === 'Home') {
            const firstEnabled = items.findIndex((item) => !item.disabled)
            if (firstEnabled >= 0) moveFocus(firstEnabled)
            return
        }
        if (key === 'End') {
            for (let index = items.length - 1; index >= 0; index--) {
                if (!items[index]?.disabled) {
                    moveFocus(index)
                    return
                }
            }
            return
        }
        const delta = key === 'ArrowRight' ? 1 : -1
        let next = fromIndex
        for (let step = 0; step < items.length; step++) {
            next = (next + delta + items.length) % items.length
            if (!items[next]?.disabled) break
        }
        moveFocus(next)
    }

    const itemTabIndex = (index: number) => (index === currentIndex ? 0 : -1)
    const itemRef = (index: number) => (element: HTMLElement | null) => {
        tabRefs.current[index] = element
    }
    const itemFocus = (index: number) => () => setRovingIndex(index)

    if (variant === 'topbar') {
        return (
            <div
                role="tablist"
                aria-label={ariaLabel}
                data-testid={testId}
                onKeyDown={handleTabListKeyDown}
                className={cn(
                    'inline-flex shrink-0 items-center gap-0.5 rounded-full bg-gray-50/80 px-1 py-1 text-gray-500',
                    className,
                )}
            >
                {items.map((item, index) => {
                    const Icon = item.icon
                    const active = item.key === activeKey
                    const revealLabel = !responsiveLabels && showLabels && active
                    const itemStyle = responsiveLabels
                        ? undefined
                        : ({
                            width: active ? (showLabels ? 76 : 38) : 30,
                        } satisfies CSSProperties)
                    const itemClassName = cn(
                        'inline-flex h-7 min-w-0 items-center justify-center overflow-hidden rounded-full outline-none transition-[width,background-color,color,box-shadow] duration-300 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                        responsiveLabels && (active ? 'w-[38px] lg:w-auto lg:px-3' : 'w-[30px] lg:w-auto lg:px-3'),
                        active
                            ? 'bg-gray-100 text-gray-950'
                            : 'text-gray-500 hover:bg-gray-100 hover:text-gray-950 focus-visible:ring-2 focus-visible:ring-gray-300',
                        item.disabled && 'pointer-events-none opacity-50',
                    )
                    const content = (
                        <>
                            <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                            <span
                                className={cn(
                                    responsiveLabels
                                        ? 'sr-only lg:not-sr-only lg:ml-1.5 lg:max-w-24 lg:truncate lg:text-[11px] lg:font-semibold'
                                        : revealLabel
                                            ? 'ml-1.5 truncate text-[11px] font-semibold'
                                            : 'sr-only',
                                )}
                            >
                                {item.label}
                            </span>
                        </>
                    )

                    if (item.href) {
                        return (
                            <Link
                                key={item.key}
                                ref={itemRef(index)}
                                href={item.href}
                                role="tab"
                                aria-selected={active}
                                aria-current={active ? 'page' : undefined}
                                aria-label={item.label}
                                title={item.label}
                                data-testid={item.testId}
                                tabIndex={itemTabIndex(index)}
                                onFocus={itemFocus(index)}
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
                            ref={itemRef(index)}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            aria-label={item.label}
                            title={item.label}
                            data-testid={item.testId}
                            tabIndex={itemTabIndex(index)}
                            onFocus={itemFocus(index)}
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
            onKeyDown={handleTabListKeyDown}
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

            {items.map((item, index) => {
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
                            ref={itemRef(index)}
                            href={item.href}
                            role="tab"
                            aria-selected={active}
                            aria-current={active ? 'page' : undefined}
                            aria-label={item.label}
                            title={item.label}
                            data-testid={item.testId}
                            tabIndex={itemTabIndex(index)}
                            onFocus={itemFocus(index)}
                            className={itemClassName}
                        >
                            {content}
                        </Link>
                    )
                }

                return (
                    <button
                        key={item.key}
                        ref={itemRef(index)}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={item.label}
                        title={item.label}
                        data-testid={item.testId}
                        tabIndex={itemTabIndex(index)}
                        onFocus={itemFocus(index)}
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
