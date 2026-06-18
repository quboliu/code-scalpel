import { Sparkles } from 'lucide-react'

import styles from '../../cards.module.css'
import type { CardsGraphModel } from '../../lib/cardsModel'
import type { CardsLocale } from '../../lib/locales'
import { PanelTitle } from './CardsPanelPrimitives'

export function CardsLearnPanel({
    model,
    locale,
    tourActive,
    tourIndex,
    onStartTour,
    onTourStep,
    onTourPrevious,
    onTourNext,
    onTourEnd,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    tourActive: boolean
    tourIndex: number
    onStartTour: () => void
    onTourStep: (index: number) => void
    onTourPrevious: () => void
    onTourNext: () => void
    onTourEnd: () => void
}) {
    const layers = model.layers
    const hasTour = layers.length > 0
    const currentIndex = hasTour ? (tourIndex + layers.length) % layers.length : 0
    const currentLayer = layers[currentIndex]
    const progress = hasTour ? ((currentIndex + 1) / layers.length) * 100 : 0

    if (!hasTour) {
        return (
            <div className={styles.emptyPanel} data-testid="ua-cards-learn-empty">
                <Sparkles />
                <h2>{locale.learnPanel.noTour}</h2>
                <p>{locale.learnPanel.noTourHint}</p>
            </div>
        )
    }

    return (
        <div className={styles.learnPanel} data-testid="ua-cards-learn-panel">
            <div className={styles.learnHeader}>
                <PanelTitle eyebrow={locale.common.learn} title={locale.learnPanel.projectTour} subtitle={`${layers.length} ${locale.learnPanel.steps}`} />
                {!tourActive ? (
                    <button type="button" className={styles.tourButton} onClick={onStartTour} data-testid="ua-cards-learn-start">
                        {locale.learnPanel.startTour}
                    </button>
                ) : (
                    <button type="button" className={styles.learnSecondaryButton} onClick={onTourEnd} data-testid="ua-cards-learn-end">
                        {locale.learnPanel.exitTour}
                    </button>
                )}
            </div>

            {tourActive && currentLayer && (
                <section className={styles.learnActiveStep} data-testid="ua-cards-learn-active-step">
                    <div className={styles.learnStepTopline}>
                        <span>{currentIndex + 1} / {layers.length}</span>
                        <span>{locale.learnPanel.guidedWalkthrough}</span>
                    </div>
                    <div className={styles.learnProgressTrack}>
                        <div style={{ width: `${progress}%` }} />
                    </div>
                    <h3>{currentLayer.title}</h3>
                    <p>
                        {currentLayer.packageCount} {locale.common.packages}{locale.common.listSeparator}
                        {currentLayer.fileCount} {locale.common.files}{locale.common.listSeparator}
                        {currentLayer.symbolCount} {locale.common.symbols}{locale.common.sentenceEnd}
                    </p>
                    <div className={styles.learnControls}>
                        <button type="button" onClick={onTourPrevious} data-testid="ua-cards-learn-prev">
                            {locale.common.previous}
                        </button>
                        <button type="button" onClick={onTourNext} data-testid="ua-cards-learn-next">
                            {locale.common.next}
                        </button>
                    </div>
                </section>
            )}

            {!tourActive && (
                <p className={styles.learnIntro}>
                    {locale.learnPanel.intro}
                </p>
            )}

            <div className={styles.tourList}>
                {layers.map((layer, index) => (
                    <button
                        key={layer.id}
                        type="button"
                        className={tourActive && currentIndex === index ? styles.tourStepActive : styles.tourStep}
                        onClick={() => onTourStep(index)}
                        data-testid="ua-cards-learn-step"
                    >
                        <span>{index + 1}</span>
                        <strong>{layer.title}</strong>
                        <em>{layer.fileCount} {locale.common.files}</em>
                    </button>
                ))}
            </div>
        </div>
    )
}
