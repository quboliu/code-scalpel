import styles from '../cards.module.css'
import type { CardsDetailLevel, ResolvedCardsDetailLevel } from '../lib/cardsDetailLevel'
import { CARDS_DETAIL_LEVELS } from '../lib/cardsDetailLevel'
import type { CardsLocale } from '../lib/locales'

export function CardsDetailLevelToggle({
    locale,
    detailLevel,
    onChange,
}: {
    locale: CardsLocale
    detailLevel: ResolvedCardsDetailLevel
    onChange: (level: CardsDetailLevel) => void
}) {
    return (
        <div className={styles.modeToggle} title={detailLevel === 'custom' ? locale.detailLevel.customHint : locale.detailLevel.title} data-testid="ua-cards-detail-level">
            {CARDS_DETAIL_LEVELS.map((level) => (
                <button
                    key={level}
                    type="button"
                    className={detailLevel === level ? styles.modeToggleActive : undefined}
                    aria-pressed={detailLevel === level}
                    onClick={() => onChange(level)}
                    title={locale.detailLevel[`${level}Title`]}
                    data-testid={`ua-cards-detail-level-${level}`}
                >
                    {locale.detailLevel[level]}
                </button>
            ))}
            {detailLevel === 'custom' ? <span className={styles.detailLevelCustom}>{locale.detailLevel.custom}</span> : null}
        </div>
    )
}
