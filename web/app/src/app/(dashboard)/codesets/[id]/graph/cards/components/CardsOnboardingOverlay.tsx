import { useEffect, useState } from 'react'

import styles from '../cards.module.css'
import type { CardsLocale } from '../lib/locales'

export function CardsOnboardingOverlay({ locale, onDismiss }: { locale: CardsLocale; onDismiss: (remember: boolean) => void }) {
    const [stepIndex, setStepIndex] = useState(0)
    const steps = locale.onboarding
    const step = steps[stepIndex]
    const isFirst = stepIndex === 0
    const isLast = stepIndex === steps.length - 1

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
        }}>
            <div className={styles.onboardingCard} role="dialog" aria-modal="true" aria-labelledby="ua-cards-onboarding-title">
                <div className={styles.onboardingTag}>
                    <span>0{stepIndex + 1}</span>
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
                    {steps.map((_, index) => (
                        <span key={index} className={index === stepIndex ? styles.onboardingProgressActive : ''} />
                    ))}
                </div>
                <div className={styles.onboardingActions}>
                    <button type="button" className={styles.onboardingGhost} onClick={() => onDismiss(true)}>
                        {locale.common.onboardingSkip}
                    </button>
                    <div />
                    {!isFirst && (
                        <button type="button" className={styles.onboardingGhost} onClick={() => setStepIndex(stepIndex - 1)}>
                            {locale.common.onboardingPrev}
                        </button>
                    )}
                    {!isLast ? (
                        <button type="button" className={styles.onboardingPrimary} onClick={() => setStepIndex(stepIndex + 1)}>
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
