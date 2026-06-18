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
    return (
        <div className={styles.breadcrumb}>
            <GitBranch />
            <button type="button" onClick={onProjectOverview}>{locale.common.projectOverview}</button>
            {activeLayer && <><span>/</span><button type="button" onClick={onLayerOverview}>{activeLayer.title}</button></>}
            {activePackage && <><span>/</span><span>{activePackage.title}</span></>}
        </div>
    )
}
