'use client'

import type { ParadigmOrigin } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const ORIGINS: ParadigmOrigin[] = ['system', 'user', 'fusion']

export type ParadigmOriginFilterValue = 'all' | ParadigmOrigin

/** 出身过滤 segmented 药丸组：替代原生 select，带出身彩点。 */
export function ParadigmOriginFilter({
    value,
    onChange,
}: {
    value: ParadigmOriginFilterValue
    onChange: (value: ParadigmOriginFilterValue) => void
}) {
    const { t } = useI18n()

    return (
        <div
            role="group"
            aria-label={t('paradigms.shelf.originFilterLabel')}
            className="inline-flex items-center gap-0.5 rounded-full bg-gray-100/90 p-0.5 shadow-inner ring-1 ring-gray-200/70 dark:bg-gray-900 dark:ring-gray-800"
        >
            <SegmentButton active={value === 'all'} onClick={() => onChange('all')}>
                {t('paradigms.origin.all')}
            </SegmentButton>
            {ORIGINS.map((origin) => (
                <SegmentButton key={origin} active={value === origin} onClick={() => onChange(origin)}>
                    <span className="cs-paradigm-dot mr-1.5" data-origin={origin} />
                    {t(`paradigms.origin.${origin}`)}
                </SegmentButton>
            ))}
        </div>
    )
}

function SegmentButton({
    active,
    onClick,
    children,
}: {
    active: boolean
    onClick: () => void
    children: React.ReactNode
}) {
    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={cn(
                'inline-flex h-7 items-center rounded-full px-3 text-[12px] font-medium transition-all duration-200',
                active
                    ? 'bg-white font-semibold text-gray-900 shadow-sm ring-1 ring-gray-200 dark:bg-gray-950 dark:text-gray-100 dark:ring-gray-700'
                    : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100',
            )}
        >
            {children}
        </button>
    )
}
