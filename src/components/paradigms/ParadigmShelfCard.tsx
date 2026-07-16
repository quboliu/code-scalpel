'use client'

import Link from 'next/link'
import type { Paradigm } from '@/lib/api'
import type { Locale } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { ParadigmOriginBadge } from './ParadigmOriginBadge'

export type ParadigmShelfCardItem = {
    paradigm: Paradigm
    linkCount?: number
    currentVersionNo?: number
}

type Props = {
    item: ParadigmShelfCardItem
    locale: Locale
    t: (key: string, vars?: Record<string, string | number>) => string
    /** Picker 模式用 button 回填；省略时保留原货架 Link 行为。 */
    onSelect?: () => void
    /** Picker 动作不是打开详情，需要专用的可访问名称。 */
    selectAriaLabel?: string
    selected?: boolean
}

const cardClassName = 'group flex min-h-[178px] w-full flex-col rounded-xl border border-gray-200 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_5px_18px_rgb(37_99_235/0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cs-accent)]/30 dark:border-gray-800 dark:bg-gray-950'

export function ParadigmShelfCard({ item, locale, t, onSelect, selectAriaLabel, selected = false }: Props) {
    const { paradigm } = item
    const ariaLabel = t('paradigms.shelf.open', { title: paradigm.title })
    const content = <ParadigmShelfCardContent item={item} locale={locale} t={t} />

    if (onSelect) {
        return (
            <button
                type="button"
                onClick={onSelect}
                aria-label={selectAriaLabel ?? ariaLabel}
                className={`${cardClassName} ${selected ? 'ring-2 ring-[var(--cs-accent)] ring-offset-2' : ''}`}
            >
                {content}
            </button>
        )
    }
    return (
        <Link href={`/paradigms/${paradigm.id}`} aria-label={ariaLabel} className={cardClassName}>
            {content}
        </Link>
    )
}

/** 货架卡与范式空间卡共用同一份卡面内容，保持两个空间视觉同源。 */
export function ParadigmShelfCardContent({ item, locale, t }: Omit<Props, 'onSelect' | 'selectAriaLabel'>) {
    const { paradigm, linkCount, currentVersionNo } = item
    return (
        <>
            <div className="flex min-w-0 items-center gap-2">
                <span className="rounded-md bg-[var(--cs-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--cs-accent-text)]">
                    {t(`paradigms.targetKind.${paradigm.target_kind}`)}
                </span>
                <ParadigmOriginBadge origin={paradigm.origin} />
            </div>

            <h2 className="mt-3 line-clamp-2 text-[15px] font-semibold leading-5 text-gray-950 transition-colors group-hover:text-[var(--cs-accent-text)] dark:text-gray-100">
                <span className="mr-1.5 text-[var(--cs-accent)]">✦</span>
                {paradigm.title}
            </h2>
            {paradigm.summary ? (
                <p className="mt-2 line-clamp-2 text-[12.5px] leading-5 text-gray-500 dark:text-gray-400">
                    {paradigm.summary}
                </p>
            ) : null}

            <footer className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-gray-100 pt-3 text-[11px] text-gray-400 dark:border-gray-800">
                {linkCount != null ? <span>{t('paradigms.shelf.linkCount', { count: linkCount })}</span> : null}
                {currentVersionNo != null ? <span>{t('paradigms.shelf.version', { version: currentVersionNo })}</span> : null}
                <time className="ml-auto" dateTime={paradigm.updated_at} title={formatDate(paradigm.updated_at, locale)}>
                    {formatDate(paradigm.updated_at, locale)}
                </time>
            </footer>
        </>
    )
}
