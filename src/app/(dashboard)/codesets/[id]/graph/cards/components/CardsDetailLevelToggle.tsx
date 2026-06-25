import styles from '../cards.module.css'
import type { CardsDetailLevel, ResolvedCardsDetailLevel } from '../lib/cardsDetailLevel'
import { CARDS_DETAIL_LEVELS } from '../lib/cardsDetailLevel'
import type { CardsLocale } from '../lib/locales'

export function CardsDetailLevelToggle({
    locale,
    detailLevel,
    onChange,
    showFunctions,
    onToggleFunctions,
}: {
    locale: CardsLocale
    detailLevel: ResolvedCardsDetailLevel
    onChange: (level: CardsDetailLevel) => void
    /** 当 detailLevel=symbol 时，控制 Function / Method 符号节点是否可见；undefined 则不渲染 Fn 按钮。 */
    showFunctions?: boolean
    /** 切换 showFunctions 的回调；需与 showFunctions 一起提供。 */
    onToggleFunctions?: () => void
}) {
    return (
        <>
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
            {detailLevel === 'symbol' && showFunctions !== undefined && onToggleFunctions !== undefined && (
                <button
                    type="button"
                    className={showFunctions ? styles.headerButtonActive : styles.headerButton}
                    onClick={onToggleFunctions}
                    title={showFunctions ? locale.detailLevel.fnTitleOn : locale.detailLevel.fnTitleOff}
                    aria-pressed={showFunctions}
                    data-testid="ua-cards-fn-toggle"
                >
                    {locale.detailLevel.fn}
                </button>
            )}
        </>
    )
}
