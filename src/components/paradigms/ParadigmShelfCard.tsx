'use client'

import type { Paradigm } from '@/lib/api'
import type { Locale } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'
import { ParadigmGlyph } from './ParadigmGlyph'
import { ParadigmKindBadge } from './ParadigmKindBadge'
import { ParadigmOriginBadge } from './ParadigmOriginBadge'
import { useParadigmPeek } from './ParadigmPeekDrawer'
import { PARADIGM_CARD_CLASS } from './paradigm-ui'

export type ParadigmShelfCardItem = {
    paradigm: Paradigm
    linkCount?: number
    currentVersionNo?: number
}

type Props = {
    item: ParadigmShelfCardItem
    locale: Locale
    t: (key: string, vars?: Record<string, string | number>) => string
    /** Picker 模式用 button 回填；省略时打开全局范式速览。 */
    onSelect?: () => void
    /** Picker 动作不是打开详情，需要专用的可访问名称。 */
    selectAriaLabel?: string
    selected?: boolean
}

export function ParadigmShelfCard({ item, locale, t, onSelect, selectAriaLabel, selected = false }: Props) {
    const { paradigm } = item
    const { openParadigm } = useParadigmPeek()
    const ariaLabel = t('paradigms.shelf.open', { title: paradigm.title })
    const content = <ParadigmShelfCardContent item={item} locale={locale} t={t} />

    if (onSelect) {
        return (
            <button
                type="button"
                onClick={onSelect}
                aria-label={selectAriaLabel ?? ariaLabel}
                className={`${PARADIGM_CARD_CLASS} ${selected ? 'ring-2 ring-[var(--cs-accent)] ring-offset-2' : ''}`}
            >
                {content}
            </button>
        )
    }
    return (
        <button
            type="button"
            onClick={() => openParadigm(paradigm.id)}
            aria-label={ariaLabel}
            className={PARADIGM_CARD_CLASS}
        >
            {content}
        </button>
    )
}

/** 货架卡与范式空间卡共用同一份卡面内容，保持两个空间视觉同源。 */
export function ParadigmShelfCardContent({ item, locale, t }: Omit<Props, 'onSelect' | 'selectAriaLabel'>) {
    const { paradigm, linkCount, currentVersionNo } = item
    return (
        <>
            <div className="flex min-w-0 items-center gap-1.5">
                <ParadigmKindBadge kind={paradigm.target_kind} />
                <ParadigmOriginBadge origin={paradigm.origin} />
                <time
                    className="ml-auto shrink-0 text-[10.5px] text-gray-400"
                    dateTime={paradigm.updated_at}
                    title={formatDate(paradigm.updated_at, locale)}
                >
                    {formatDate(paradigm.updated_at, locale)}
                </time>
            </div>

            <h2 className="mt-3 line-clamp-2 text-[15px] font-semibold leading-5 tracking-[-0.01em] text-gray-950 transition-colors group-hover:text-[var(--cs-accent-text)] dark:text-gray-100">
                <ParadigmGlyph className="mr-1.5" />
                {paradigm.title}
            </h2>
            {paradigm.summary ? (
                <p className="mt-2 line-clamp-2 text-[12.5px] leading-5 text-gray-500 dark:text-gray-400">
                    {paradigm.summary}
                </p>
            ) : null}

            <footer className="mt-auto flex items-center gap-2.5 border-t border-gray-100 pt-3 text-[11px] text-gray-500 dark:border-gray-800 dark:text-gray-400">
                {linkCount != null ? (
                    <span className="tabular-nums">{t('paradigms.shelf.linkCount', { count: linkCount })}</span>
                ) : null}
                {currentVersionNo != null ? (
                    <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                        {t('paradigms.shelf.version', { version: currentVersionNo })}
                    </span>
                ) : null}
            </footer>
        </>
    )
}
