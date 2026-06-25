import { Sparkles } from 'lucide-react'
import { useMemo } from 'react'
import ReactMarkdown from 'react-markdown'

import styles from '../../cards.module.css'
import type { CardsGraphModel } from '../../lib/cardsModel'
import type { CardsLocale } from '../../lib/locales'
import { buildCardsTourSteps, type CardsTourReference, type CardsTourStep } from '../../lib/cardsTour'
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
    onReveal,
    tourSteps: controlledTourSteps,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    tourSteps?: CardsTourStep[]
    tourActive: boolean
    tourIndex: number
    onStartTour: () => void
    onTourStep: (index: number) => void
    onTourPrevious: () => void
    onTourNext: () => void
    onTourEnd: () => void
    onReveal: (reference: CardsTourReference) => void
}) {
    const derivedTourSteps = useMemo(() => buildCardsTourSteps(model, locale), [locale, model])
    const tourSteps = controlledTourSteps ?? derivedTourSteps
    const hasTour = tourSteps.length > 0
    const currentIndex = hasTour ? Math.max(0, Math.min(tourIndex, tourSteps.length - 1)) : 0
    const currentStep = tourSteps[currentIndex]
    const progress = hasTour ? ((currentIndex + 1) / tourSteps.length) * 100 : 0
    const isFirst = currentIndex === 0
    const isLast = currentIndex === tourSteps.length - 1

    if (!hasTour) {
        return (
            <div className={styles.emptyPanel} data-testid="ua-cards-learn-empty">
                <Sparkles />
                <h2>{locale.learnPanel.noTour}</h2>
                <p>{locale.learnPanel.noTourHint}</p>
            </div>
        )
    }

    if (!tourActive) {
        return (
            <div className={styles.learnPanel} data-testid="ua-cards-learn-panel">
                <div className={styles.learnHeader}>
                    <PanelTitle
                        eyebrow={locale.common.learn}
                        title={locale.learnPanel.projectTour}
                        subtitle={`${tourSteps.length} ${locale.learnPanel.steps} · ${locale.learnPanel.guidedWalkthrough}`}
                    />
                    <button type="button" className={styles.tourButton} onClick={onStartTour} data-testid="ua-cards-learn-start">
                        {locale.learnPanel.startTour}
                    </button>
                </div>

                <p className={styles.learnIntro}>
                    {locale.learnPanel.intro}
                </p>

                <section className={styles.learnStepList} aria-label={locale.learnPanel.stepsTitle}>
                    <h3>{locale.learnPanel.stepsTitle}</h3>
                    <div className={styles.tourList}>
                        {tourSteps.map((step) => (
                            <button
                                key={step.order}
                                type="button"
                                className={styles.tourStep}
                                onClick={() => onTourStep(step.order)}
                                data-testid="ua-cards-learn-step"
                            >
                                <span>{step.order + 1}</span>
                                <strong>{step.title}</strong>
                                <em>{step.metricLabel ?? `${step.fileCount} ${locale.common.files}`}</em>
                            </button>
                        ))}
                    </div>
                </section>
            </div>
        )
    }

    return (
        <div className={styles.learnPanel} data-testid="ua-cards-learn-panel">
            <div className={styles.learnTourTopBar}>
                <div>
                    <strong>{locale.learnPanel.tour}</strong>
                    <span>{currentIndex + 1} / {tourSteps.length}</span>
                </div>
                <button type="button" onClick={onTourEnd} data-testid="ua-cards-learn-end">
                    {locale.learnPanel.exitTour}
                </button>
            </div>

            <div className={styles.learnProgressTrack}>
                <div style={{ width: `${progress}%` }} />
            </div>

            {currentStep && (
                <section className={styles.learnActiveStep} data-testid="ua-cards-learn-active-step">
                    <h3>{currentStep.title}</h3>
                    <em>{currentStep.metricLabel ?? `${currentStep.fileCount} ${locale.common.files}`}</em>
                    <div className={styles.learnMarkdown} data-testid="ua-cards-learn-markdown">
                        <ReactMarkdown>
                            {currentStep.description}
                        </ReactMarkdown>
                    </div>

                    <div className={styles.learnLesson}>
                        <h4>{locale.learnPanel.languageLesson}</h4>
                        <p>{currentStep.languageLesson}</p>
                    </div>

                    <div className={styles.learnReferences}>
                        <h4>{locale.learnPanel.referencedComponents}</h4>
                        <div>
                            {currentStep.references.map((reference) => (
                                <button
                                    key={`${reference.source}:${reference.nodeId}`}
                                    type="button"
                                    className={styles.learnReferencePill}
                                    onClick={() => onReveal(reference)}
                                    data-testid="ua-cards-learn-reference"
                                >
                                    <span>{reference.title}</span>
                                    <em>{reference.subtitle}</em>
                                </button>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            <div className={styles.learnDots}>
                {tourSteps.map((step) => (
                    <button
                        key={step.order}
                        type="button"
                        aria-label={`${locale.learnPanel.goToStep} ${step.order + 1}`}
                        className={currentIndex === step.order ? styles.learnDotActive : styles.learnDot}
                        onClick={() => onTourStep(step.order)}
                        data-testid="ua-cards-learn-dot"
                    />
                ))}
            </div>

            <div className={styles.learnControls}>
                <button type="button" onClick={onTourPrevious} disabled={isFirst} data-testid="ua-cards-learn-prev">
                    {locale.learnPanel.previous}
                </button>
                <button
                    type="button"
                    onClick={onTourNext}
                    data-testid={isLast ? 'ua-cards-learn-finish' : 'ua-cards-learn-next'}
                >
                    {isLast ? locale.learnPanel.finish : locale.learnPanel.next}
                </button>
            </div>
        </div>
    )
}
