'use client'

import type { ParadigmOrigin } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/** 出身徽章：白底细环 + 彩点（system=渐变 / user=emerald / fusion=amber）。 */
export function ParadigmOriginBadge({
    origin,
    className,
}: {
    origin: ParadigmOrigin
    className?: string
}) {
    const { t } = useI18n()

    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-gray-600 ring-1 ring-gray-200 dark:bg-gray-950 dark:text-gray-300 dark:ring-gray-700',
                className,
            )}
        >
            <span className="cs-paradigm-dot" data-origin={origin} />
            {t(`paradigms.origin.${origin}`)}
        </span>
    )
}
