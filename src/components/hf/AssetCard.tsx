import type { CSSProperties, KeyboardEvent, MouseEventHandler, ReactNode } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { Tag, type TagVariant } from './Tag'

export interface AssetCardTag {
    key?: string
    label: string
    variant?: TagVariant
    value?: string
    dotColor?: string
    title?: string
    className?: string
    style?: CSSProperties
    onClick?: MouseEventHandler<HTMLSpanElement>
}

export interface AssetCardFooterItem {
    key?: string
    label: ReactNode
    icon?: ReactNode
    title?: string
}

export interface AssetCardProps {
    href?: string
    title: ReactNode
    titleText?: string
    description?: ReactNode
    emptyDescription?: ReactNode
    typeLabel: ReactNode
    typeIcon?: ReactNode
    typeIconClassName?: string
    updatedLabel?: ReactNode
    updatedTitle?: string
    tags?: AssetCardTag[]
    footerItems?: AssetCardFooterItem[]
    footer?: ReactNode
    className?: string
    linkClassName?: string
    ariaLabel?: string
}

export function AssetCard({
    href,
    title,
    titleText,
    description,
    emptyDescription,
    typeLabel,
    typeIcon,
    typeIconClassName,
    updatedLabel,
    updatedTitle,
    tags = [],
    footerItems = [],
    footer,
    className,
    linkClassName,
    ariaLabel,
}: AssetCardProps) {
    const renderedDescription = description || emptyDescription

    const card = (
        <article
            className={cn(
                'flex h-full min-h-[168px] flex-col rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm transition-colors hover:border-black/15 hover:shadow-hf',
                className
            )}
        >
            <header className="flex min-w-0 items-center gap-2 text-xs leading-tight text-neutral-500">
                <span
                    className={cn(
                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-black/[0.06] bg-neutral-50 text-neutral-600',
                        typeIconClassName
                    )}
                >
                    {typeIcon}
                </span>
                <span className="truncate font-medium text-neutral-600">{typeLabel}</span>
                {updatedLabel && (
                    <span className="ml-auto max-w-[46%] truncate text-[11px] text-neutral-400" title={updatedTitle}>
                        {updatedLabel}
                    </span>
                )}
            </header>

            <h3
                className="mt-3 truncate text-[15px] font-semibold leading-snug text-neutral-950 transition-colors group-hover:text-primary"
                title={titleText}
            >
                {title}
            </h3>

            {renderedDescription && (
                <p className="mt-2 line-clamp-2 min-h-[40px] text-[13px] leading-5 text-neutral-500">
                    {renderedDescription}
                </p>
            )}

            {tags.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {tags.map((tag) => (
                        <Tag
                            key={tag.key || `${tag.variant || 'neutral'}-${tag.value || tag.label}`}
                            label={tag.label}
                            variant={tag.variant}
                            value={tag.value}
                            dotColor={tag.dotColor}
                            title={tag.title}
                            role={tag.onClick ? 'button' : undefined}
                            tabIndex={tag.onClick ? 0 : undefined}
                            onClick={tag.onClick}
                            onKeyDown={
                                tag.onClick
                                    ? (event: KeyboardEvent<HTMLSpanElement>) => {
                                          if (event.key === 'Enter' || event.key === ' ') {
                                              event.preventDefault()
                                              tag.onClick?.(event as unknown as Parameters<NonNullable<typeof tag.onClick>>[0])
                                          }
                                      }
                                    : undefined
                            }
                            className={cn(tag.onClick && 'cursor-pointer transition hover:brightness-95', tag.className)}
                            style={tag.style}
                        />
                    ))}
                </div>
            )}

            {(footer || footerItems.length > 0) && (
                <footer className="mt-auto flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-black/[0.06] pt-3 text-[11px] leading-tight text-neutral-500">
                    {footer ||
                        footerItems.map((item, index) => (
                            <span key={item.key || index} className="inline-flex min-w-0 items-center gap-1.5">
                                {index > 0 && <span className="text-neutral-300">•</span>}
                                {item.icon && <span className="shrink-0 text-neutral-400">{item.icon}</span>}
                                <span className="truncate" title={item.title}>
                                    {item.label}
                                </span>
                            </span>
                        ))}
                </footer>
            )}
        </article>
    )

    if (!href) return card

    return (
        <Link href={href} className={cn('group block h-full', linkClassName)} aria-label={ariaLabel}>
            {card}
        </Link>
    )
}
