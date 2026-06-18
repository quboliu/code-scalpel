import { GitCompare } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsLocale } from '../lib/locales'

export function CardsDiffToggle({
    locale,
    diffMode,
    changedCount,
    affectedCount,
    onToggle,
}: {
    locale: CardsLocale
    diffMode: boolean
    changedCount: number
    affectedCount: number
    onToggle: () => void
}) {
    const hasDiff = changedCount > 0
    return (
        <div className={styles.diffToggle}>
            <button
                type="button"
                className={diffMode && hasDiff ? styles.diffButtonActive : styles.diffButton}
                onClick={onToggle}
                disabled={!hasDiff}
                title={hasDiff ? (diffMode ? locale.diffToggle.hideOverlay : locale.diffToggle.showOverlay) : locale.diffToggle.noData}
                data-testid="ua-cards-diff-toggle"
            >
                <GitCompare />
                <span>{locale.common.diff}</span>
                <em>{diffMode && hasDiff ? 'ON' : 'OFF'}</em>
            </button>
            {diffMode && hasDiff && (
                <div className={styles.diffLegend} data-testid="ua-cards-diff-legend">
                    <span>
                        <i data-diff="changed" />
                        {locale.diffToggle.changed} ({changedCount})
                    </span>
                    <span>
                        <i data-diff="affected" />
                        {locale.diffToggle.affected} ({affectedCount})
                    </span>
                </div>
            )}
        </div>
    )
}
