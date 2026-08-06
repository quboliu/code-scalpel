import { GitBranch } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsLayer, CardsPackage } from '../lib/cardsModel'
import type { CardsLocale } from '../lib/locales'

export function CardsBreadcrumb({
    locale,
    activeLayer,
    activePackage,
    onProjectOverview,
    onLayerOverview,
}: {
    locale: CardsLocale
    activeLayer: CardsLayer | null
    activePackage: CardsPackage | null
    onProjectOverview: () => void
    onLayerOverview: () => void
}) {
    const drilledIn = Boolean(activeLayer || activePackage)
    return (
        <nav
            className={`${styles.breadcrumb} ${drilledIn ? styles.breadcrumbActive : ''}`}
            aria-label={locale.common.projectOverview}
            data-testid="ua-cards-breadcrumb"
        >
            <GitBranch />
            {drilledIn ? (
                <button type="button" onClick={onProjectOverview}>{locale.common.projectOverview}</button>
            ) : (
                <span className={styles.breadcrumbCurrent}>{locale.common.projectOverview}</span>
            )}
            {activeLayer && (
                <>
                    <span aria-hidden="true">›</span>
                    {activePackage ? (
                        <button type="button" onClick={onLayerOverview}>{activeLayer.title}</button>
                    ) : (
                        <span className={styles.breadcrumbCurrent}>{activeLayer.title}</span>
                    )}
                </>
            )}
            {activePackage && (
                <>
                    <span aria-hidden="true">›</span>
                    <span className={styles.breadcrumbCurrent}>{activePackage.title}</span>
                </>
            )}
            {drilledIn && (
                <small className={styles.breadcrumbEscHint} data-testid="ua-cards-breadcrumb-esc-hint">
                    ({locale.common.escBackHint})
                </small>
            )}
        </nav>
    )
}
