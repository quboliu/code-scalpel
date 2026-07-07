import { useEffect } from 'react'
import { X } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsLocale } from '../lib/locales'

export function CardsOnboardingOverlay({
    locale,
    stepIndex,
    onStepChange,
    onDismiss,
}: {
    locale: CardsLocale
    stepIndex: number
    onStepChange: (stepIndex: number) => void
    onDismiss: (remember: boolean) => void
}) {
    const steps = locale.onboarding
    const safeStepIndex = Math.min(Math.max(0, stepIndex), Math.max(steps.length - 1, 0))
    const step = steps[safeStepIndex]
    const isFirst = safeStepIndex === 0
    const isLast = safeStepIndex === steps.length - 1

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation()
                onDismiss(false)
            }
        }
        document.addEventListener('keydown', onKey, true)
        return () => document.removeEventListener('keydown', onKey, true)
    }, [onDismiss])

    return (
        <div className={styles.onboardingOverlay} onClick={(event) => {
            if (event.target === event.currentTarget) onDismiss(false)
        }} data-testid="ua-cards-onboarding-overlay">
            <div className={styles.onboardingCard} role="dialog" aria-modal="true" aria-labelledby="ua-cards-onboarding-title">
                <button
                    type="button"
                    className={styles.onboardingClose}
                    onClick={() => onDismiss(false)}
                    aria-label={locale.common.onboardingClose}
                >
                    <X size={16} aria-hidden="true" />
                </button>
                <div className={styles.onboardingTag}>
                    <span>0{safeStepIndex + 1}</span>
                    <em>/ 0{steps.length}</em>
                    <i />
                    <strong>{locale.common.onboardingHeader}</strong>
                </div>
                <h2 id="ua-cards-onboarding-title">{step.title}</h2>
                <p>{step.body}</p>
                {step.hint && (
                    <blockquote>
                        <span>·</span>
                        {step.hint}
                    </blockquote>
                )}
                <div className={styles.onboardingProgress}>
                    {steps.map((_: unknown, index: number) => (
                        <span key={index} className={index === safeStepIndex ? styles.onboardingProgressActive : ''} />
                    ))}
                </div>
                <div className={styles.onboardingActions}>
                    <button type="button" className={styles.onboardingGhost} onClick={() => onDismiss(true)}>
                        {locale.common.onboardingSkip}
                    </button>
                    <div />
                    {!isFirst && (
                        <button type="button" className={styles.onboardingGhost} onClick={() => onStepChange(safeStepIndex - 1)}>
                            {locale.common.onboardingPrev}
                        </button>
                    )}
                    {!isLast ? (
                        <button type="button" className={styles.onboardingPrimary} onClick={() => onStepChange(safeStepIndex + 1)}>
                            {locale.common.onboardingNext}
                        </button>
                    ) : (
                        <button type="button" className={styles.onboardingPrimary} onClick={() => onDismiss(true)}>
                            {locale.common.onboardingFinish}
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}
