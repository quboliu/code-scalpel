'use client'

import type { ParadigmOrigin } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { PARADIGM_ORIGIN_CLASSES } from './paradigm-ui'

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
                'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide',
                PARADIGM_ORIGIN_CLASSES[origin],
                className,
            )}
        >
            {t(`paradigms.origin.${origin}`)}
        </span>
    )
}
