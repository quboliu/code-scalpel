import { History, Trash2 } from 'lucide-react'

import styles from '../../cards.module.css'
import type { CardsTrailItem } from '../hooks/useCardsReadingTrail'
import type { CardsLocale } from '../../lib/locales'
import { PanelTitle } from './CardsPanelPrimitives'

export function CardsReadingTrailPanel({
    items,
    locale,
    onPick,
    onClear,
}: {
    items: CardsTrailItem[]
    locale: CardsLocale
    onPick: (nodeId: string) => void
    onClear: () => void
}) {
    if (items.length === 0) {
        return (
            <div className={styles.emptyPanel} data-testid="ua-cards-trail-empty">
                <History />
                <h2>{locale.trail.emptyTitle}</h2>
                <p>{locale.trail.emptyBody}</p>
            </div>
        )
    }

    return (
        <div className={styles.panelBody} data-testid="ua-cards-trail-panel">
            <div className={styles.trailHeader}>
                <PanelTitle eyebrow={locale.tabs.trail} title={`${items.length} ${locale.trail.recentItems}`} />
                <button type="button" className={styles.trailClearButton} onClick={onClear} data-testid="ua-cards-trail-clear">
                    <Trash2 />
                    {locale.trail.clear}
                </button>
            </div>
            <div className={styles.list}>
                {items.map((item) => (
                    <button
                        key={item.nodeId}
                        type="button"
                        className={styles.listItem}
                        onClick={() => onPick(item.nodeId)}
                        data-testid="ua-cards-trail-item"
                    >
                        <span className={styles.swatch} style={{ background: item.accent }} />
                        <span className={styles.trailItemMain}>
                            <strong>{item.label}</strong>
                            <span>{item.detail}</span>
                        </span>
                        <span className={styles.trailItemMeta}>
                            <em>{locale.nodeKinds[item.kind]}</em>
                            <small>{relativeVisitedAt(item.visitedAt, locale)}</small>
                        </span>
                    </button>
                ))}
            </div>
        </div>
    )
}

function relativeVisitedAt(visitedAt: number, locale: CardsLocale): string {
    const seconds = Math.max(0, Math.round((Date.now() - visitedAt) / 1000))
    if (seconds < 60) return locale.trail.justNow
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) return `${minutes}${locale.trail.minutesAgo}`
    return `${Math.floor(minutes / 60)}${locale.trail.hoursAgo}`
}
