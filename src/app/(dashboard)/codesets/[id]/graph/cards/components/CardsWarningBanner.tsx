'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, Check, CheckCircle2, ChevronRight, Clipboard, XCircle } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsGraphIssue, CardsGraphIssueLevel } from '../lib/cardsModel'
import type { CardsLocale } from '../lib/locales'

const ISSUE_ORDER: Record<CardsGraphIssueLevel, number> = {
    fatal: 0,
    dropped: 1,
    'auto-corrected': 2,
}

export function CardsWarningBanner({ issues, locale }: { issues: CardsGraphIssue[]; locale: CardsLocale }) {
    const [expanded, setExpanded] = useState(false)
    const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
    const grouped = useMemo(() => groupIssues(issues), [issues])
    const sortedIssues = useMemo(() => [...issues].sort((a, b) => ISSUE_ORDER[a.level] - ISSUE_ORDER[b.level]), [issues])
    const hasFatal = grouped.fatal.length > 0

    if (issues.length === 0) return null

    const parts = [
        grouped.fatal.length > 0 ? locale.warningBanner.fatalCount(grouped.fatal.length) : '',
        grouped.dropped.length > 0 ? locale.warningBanner.droppedCount(grouped.dropped.length) : '',
        grouped.autoCorrected.length > 0 ? locale.warningBanner.autoCorrectedCount(grouped.autoCorrected.length) : '',
    ].filter(Boolean)
    const summary = hasFatal
        ? `${locale.warningBanner.dashboardHit} ${parts.join(locale.common.listSeparator)}`
        : `${locale.warningBanner.graphLoadedWith} ${parts.join(locale.warningBanner.and)}`

    const copyIssues = async () => {
        const text = buildCopyText(sortedIssues, locale)
        try {
            await navigator.clipboard.writeText(text)
            setCopyState('copied')
            window.setTimeout(() => setCopyState('idle'), 1800)
        } catch {
            setCopyState('failed')
            window.setTimeout(() => setCopyState('idle'), 2400)
        }
    }

    return (
        <section
            className={`${styles.warningBanner} ${hasFatal ? styles.warningBannerFatal : styles.warningBannerWarn}`}
            data-testid="ua-cards-warning-banner"
        >
            <button
                type="button"
                className={styles.warningSummary}
                aria-expanded={expanded}
                onClick={() => setExpanded((current) => !current)}
                data-testid="ua-cards-warning-toggle"
            >
                <ChevronRight className={expanded ? styles.warningChevronOpen : styles.warningChevron} />
                <AlertTriangle className={styles.warningIcon} />
                <span>{summary}</span>
                <em>{expanded ? locale.common.clickToCollapse : locale.common.clickToExpand}</em>
            </button>

            {expanded && (
                <div className={styles.warningDetails} data-testid="ua-cards-warning-details">
                    <IssueGroup level="fatal" issues={grouped.fatal} locale={locale} />
                    <IssueGroup level="dropped" issues={grouped.dropped} locale={locale} />
                    <IssueGroup level="auto-corrected" issues={grouped.autoCorrected} locale={locale} />

                    <div className={styles.warningFooter}>
                        <p>{hasFatal ? locale.warningBanner.copyFatalHint : locale.warningBanner.copyAgentHint}</p>
                        <button type="button" onClick={copyIssues} data-testid="ua-cards-warning-copy">
                            {copyState === 'copied' ? <Check /> : <Clipboard />}
                            <span>
                                {copyState === 'copied'
                                    ? locale.warningBanner.copied
                                    : copyState === 'failed'
                                        ? locale.warningBanner.copyFailed
                                        : locale.warningBanner.copyIssues}
                            </span>
                        </button>
                    </div>
                </div>
            )}
        </section>
    )
}

function IssueGroup({ level, issues, locale }: { level: CardsGraphIssueLevel; issues: CardsGraphIssue[]; locale: CardsLocale }) {
    if (issues.length === 0) return null
    return (
        <div className={styles.warningGroup}>
            <h4>
                {level === 'fatal' ? <AlertTriangle /> : level === 'dropped' ? <XCircle /> : <CheckCircle2 />}
                <span>{issueLevelLabel(level, locale)} ({issues.length})</span>
            </h4>
            <ul>
                {issues.map((issue, index) => (
                    <li key={`${issue.level}-${issue.category}-${index}`}>
                        <code>{issue.category}</code>
                        <span>{issue.message}</span>
                    </li>
                ))}
            </ul>
        </div>
    )
}

function groupIssues(issues: CardsGraphIssue[]) {
    return {
        fatal: issues.filter((issue) => issue.level === 'fatal'),
        dropped: issues.filter((issue) => issue.level === 'dropped'),
        autoCorrected: issues.filter((issue) => issue.level === 'auto-corrected'),
    }
}

function issueLevelLabel(level: CardsGraphIssueLevel, locale: CardsLocale): string {
    if (level === 'fatal') return locale.warningBanner.fatal
    if (level === 'dropped') return locale.warningBanner.dropped
    return locale.warningBanner.autoCorrected
}

function buildCopyText(issues: CardsGraphIssue[], locale: CardsLocale): string {
    const hasFatal = issues.some((issue) => issue.level === 'fatal')
    const lines = hasFatal
        ? [locale.warningBanner.copyFatalIntro, '']
        : [locale.warningBanner.copyAgentIntro, '']

    for (const issue of issues) {
        lines.push(`[${issueLevelLabel(issue.level, locale)}] ${issue.category}: ${issue.message}`)
    }
    return lines.join('\n')
}
