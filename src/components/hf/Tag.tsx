import type { HTMLAttributes } from 'react'
import { langColor } from '@/lib/lang-color'
import { tagColor } from '@/lib/tag-color'
import { cn } from '@/lib/utils'

export type TagVariant = 'language' | 'engine' | 'category' | 'neutral'

export interface TagProps extends HTMLAttributes<HTMLSpanElement> {
    label: string
    variant?: TagVariant
    value?: string
    dotColor?: string
}

export function Tag({ label, variant = 'neutral', value, dotColor, className, style, ...props }: TagProps) {
    const categoryColor = variant === 'category' ? tagColor(value || label) : null
    const languageColor = dotColor || (variant === 'language' ? langColor(value || label) : undefined)

    return (
        <span
            className={cn(
                'inline-flex h-5 max-w-full items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium leading-none',
                variant === 'engine' && 'border-sky-100 bg-sky-50 text-sky-700',
                variant === 'neutral' && 'border-black/[0.06] bg-neutral-50 text-neutral-600',
                variant === 'language' && 'border-black/[0.06] bg-white text-neutral-700',
                variant === 'category' && 'border-black/[0.06]',
                className
            )}
            style={{
                ...(categoryColor
                    ? {
                          backgroundColor: categoryColor.bg,
                          borderColor: categoryColor.border,
                          color: categoryColor.fg,
                      }
                    : {}),
                ...style,
            }}
            {...props}
        >
            {languageColor && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: languageColor }} />}
            <span className="truncate">{label}</span>
        </span>
    )
}
