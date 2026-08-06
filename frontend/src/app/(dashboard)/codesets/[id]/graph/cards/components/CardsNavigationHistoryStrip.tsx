import { ArrowLeft, ChevronRight } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsGraphModel } from '../lib/cardsModel'
import {
    describeCardsNavigationContext,
    type CardsNavigationContext,
} from '../lib/cardsNavigationHistory'
import type { CardsLocale } from '../lib/locales'

export function CardsNavigationHistoryStrip({
    model,
    locale,
    history,
    current,
    onBack,
    onPick,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    history: CardsNavigationContext[]
    current: CardsNavigationContext
    onBack: () => void
    onPick: (index: number) => void
}) {
    if (history.length === 0) return null

    const visibleHistory = history.slice(-3)
    const startIndex = history.length - visibleHistory.length
    const currentDescriptor = describeCardsNavigationContext(current, model, locale)

    return (
        <nav className={styles.navigationHistoryStrip} aria-label={locale.common.historyTrail} data-testid="ua-cards-navigation-history">
            <button
                type="button"
                className={styles.navigationHistoryBack}
                onClick={onBack}
                title={locale.common.historyBack}
                data-testid="ua-cards-navigation-history-back"
            >
                <ArrowLeft />
                <span>{locale.common.historyBack}</span>
            </button>
            <span className={styles.navigationHistoryDivider} aria-hidden="true" />
            <div className={styles.navigationHistoryItems}>
                {visibleHistory.map((item, index) => {
                    const descriptor = describeCardsNavigationContext(item, model, locale)
                    const fullIndex = startIndex + index
                    return (
                        <span className={styles.navigationHistoryItemWrap} key={`${descriptor.kind}-${descriptor.title}-${fullIndex}`}>
                            <button
                                type="button"
                                className={styles.navigationHistoryItem}
                                onClick={() => onPick(fullIndex)}
                                title={`${descriptor.kind}: ${descriptor.title}`}
                                data-testid="ua-cards-navigation-history-item"
                            >
                                <small>{descriptor.kind}</small>
                                <span>{descriptor.title}</span>
                            </button>
                            <ChevronRight aria-hidden="true" />
                        </span>
                    )
                })}
                <span
                    className={styles.navigationHistoryCurrent}
                    title={`${currentDescriptor.kind}: ${currentDescriptor.title}`}
                    data-testid="ua-cards-navigation-history-current"
                >
                    <small>{locale.common.current}</small>
                    <span>{currentDescriptor.title}</span>
                </span>
            </div>
        </nav>
    )
}
