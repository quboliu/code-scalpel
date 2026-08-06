'use client'

import { useId, useState } from 'react'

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

/**
 * 卡面 action 采用覆盖层（stretched action）模式：视觉内容全部在普通文档流，
 * 原生 action button 以 absolute inset-0 覆盖整卡并位于内容之后。摘要
 * disclosure 等交互元素以 relative z-10 浮于覆盖层之上，与 action button
 * 互为同级而非其后代——卡内不存在任何交互元素嵌套。
 */
export function ParadigmShelfCard({ item, locale, t, onSelect, selectAriaLabel, selected = false }: Props) {
    const { paradigm } = item
    const { openParadigm } = useParadigmPeek()
    const openLabel = t('paradigms.shelf.open', { title: paradigm.title })
    // selectAriaLabel 仅在 Picker（onSelect 存在）时生效；父页面可能始终传
    // selectAriaLabel，默认模式必须保持 open label + 打开速览。
    const ariaLabel = onSelect ? selectAriaLabel ?? openLabel : openLabel

    return (
        <div className={`${PARADIGM_CARD_CLASS} ${selected ? 'ring-2 ring-[var(--cs-accent)] ring-offset-2' : ''}`}>
            <ParadigmShelfCardContent item={item} locale={locale} t={t} />
            <button
                type="button"
                onClick={onSelect ?? (() => openParadigm(paradigm.id))}
                aria-label={ariaLabel}
                className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cs-accent)]/30"
            />
        </div>
    )
}

/**
 * 卡面摘要是纯文字预览：剥离常见 markdown 装饰（标题/强调/删除线/链接/
 * inline code/列表符号等），保留人类可读文本。只用于展示，不改后端原始
 * summary，也绝不把结果当 HTML 渲染（React 文本转义）。
 */
export function stripParadigmSummaryMarkdown(summary: string): string {
    let text = summary
    // 代码围栏标记（保留围栏内的文字内容）
    text = text.replace(/```[^\n]*\n?/g, ' ')
    // 图片保留 alt、链接保留锚文本
    text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    // inline code 保留代码文字
    text = text.replace(/`([^`]*)`/g, '$1')
    // 行首结构符号：标题、引用、无序/有序列表
    text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '')
    text = text.replace(/^\s{0,3}>\s?/gm, '')
    text = text.replace(/^\s*[-*+]\s+/gm, '')
    text = text.replace(/^\s*\d+[.)]\s+/gm, '')
    // 整行水平分割线
    text = text.replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, ' ')
    // 删除线与强调（** / __ 先于 * / _；下划线强调要求词边界，避免误伤 snake_case）
    text = text.replace(/~~([^~]*)~~/g, '$1')
    text = text.replace(/\*\*([^*]*)\*\*/g, '$1')
    text = text.replace(/__([^_]*)__/g, '$1')
    text = text.replace(/\*([^*]*)\*/g, '$1')
    text = text.replace(/(?<![\w])_([^_]*)_(?![\w])/g, '$1')
    // 折叠为单行预览文本
    return text.replace(/\s+/g, ' ').trim()
}

/** 净化后超过该长度才提供展开/收起 disclosure；短摘要保持紧凑原样。 */
const SUMMARY_DISCLOSURE_MIN_LENGTH = 110

/** 货架卡与范式空间卡共用同一份卡面内容，保持两个空间视觉同源。 */
export function ParadigmShelfCardContent({ item, locale, t }: Omit<Props, 'onSelect' | 'selectAriaLabel'>) {
    const { paradigm, linkCount, currentVersionNo } = item
    const summary = stripParadigmSummaryMarkdown(paradigm.summary || '')
    const summaryRegionId = useId()
    const [summaryExpanded, setSummaryExpanded] = useState(false)
    const summaryNeedsDisclosure = summary.length > SUMMARY_DISCLOSURE_MIN_LENGTH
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
            {summary ? (
                <div className="mt-2">
                    <p
                        id={summaryRegionId}
                        className={`text-[12.5px] leading-5 text-gray-500 dark:text-gray-400 ${summaryExpanded ? '' : 'line-clamp-2'}`}
                    >
                        {summary}
                    </p>
                    {summaryNeedsDisclosure ? (
                        // 原生 button；action 覆盖层是它的同级而非祖先，点击/键盘
                        // 事件不会冒泡进 action，无需 stopPropagation。relative z-10
                        // 保证它浮于 absolute 覆盖层之上、可被指针与键盘触达。
                        <button
                            type="button"
                            aria-expanded={summaryExpanded}
                            aria-controls={summaryRegionId}
                            onClick={() => setSummaryExpanded((value) => !value)}
                            className="relative z-10 mt-1 inline-flex cursor-pointer select-none items-center rounded px-1 py-0.5 text-[11px] font-semibold text-gray-400 transition-colors hover:text-[var(--cs-accent-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cs-accent)]/30 dark:text-gray-500"
                        >
                            {summaryExpanded
                                ? t('paradigms.shelf.summaryShowLess')
                                : t('paradigms.shelf.summaryShowMore')}
                        </button>
                    ) : null}
                </div>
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
