import { useEffect } from 'react'
import { BookOpen, Download, Filter, GitBranch, Keyboard, MousePointer2, Route, Search, X } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsHelpShortcut, CardsShortcutCategory } from '../lib/cardsShortcutRegistry'
import type { CardsLocale } from '../lib/locales'

const featureIcons = [Search, Filter, Route, Download, GitBranch, MousePointer2]
const shortcutCategoryOrder: CardsShortcutCategory[] = ['general', 'navigation', 'tour', 'view']

export function CardsHelpOverlay({
    locale,
    shortcuts,
    onClose,
    onStartOnboarding,
}: {
    locale: CardsLocale
    shortcuts: CardsHelpShortcut[]
    onClose: () => void
    onStartOnboarding: () => void
}) {
    const shortcutGroups = groupShortcuts(shortcuts, locale)

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                event.stopImmediatePropagation()
                onClose()
            }
        }
        document.addEventListener('keydown', onKey, true)
        return () => document.removeEventListener('keydown', onKey, true)
    }, [onClose])

    return (
        <div
            className={styles.helpOverlay}
            data-testid="ua-cards-help-overlay"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose()
            }}
        >
            <section className={styles.helpDialog} role="dialog" aria-modal="true" aria-labelledby="ua-cards-help-title">
                <header className={styles.helpHeader}>
                    <div className={styles.helpTitleBlock}>
                        <span className={styles.helpIcon}><BookOpen /></span>
                        <div>
                            <h2 id="ua-cards-help-title">{locale.helpPanel.title}</h2>
                            <p>{locale.helpPanel.subtitle}</p>
                        </div>
                    </div>
                    <button type="button" className={styles.helpClose} onClick={onClose} aria-label={locale.helpPanel.close}>
                        <X />
                    </button>
                </header>

                <div className={styles.helpBody}>
                    <section className={styles.helpSection}>
                        <h3>{locale.helpPanel.workflowTitle}</h3>
                        <div className={styles.helpWorkflow}>
                            {locale.helpPanel.workflow.map((item: { title: string; body: string }, index: number) => (
                                <div key={item.title} className={styles.helpWorkflowItem}>
                                    <span>{index + 1}</span>
                                    <strong>{item.title}</strong>
                                    <p>{item.body}</p>
                                </div>
                            ))}
                        </div>
                    </section>

                    <section className={styles.helpSection}>
                        <h3>{locale.helpPanel.shortcutsTitle}</h3>
                        <div className={styles.helpShortcutGroups}>
                            {shortcutGroups.map((group) => (
                                <div key={group.category} className={styles.helpShortcutGroup}>
                                    <h4 className={styles.helpShortcutGroupTitle}>{group.label}</h4>
                                    <div className={styles.helpShortcutList}>
                                        {group.shortcuts.map((shortcut) => (
                                            <div key={shortcut.id} className={styles.helpShortcutItem}>
                                                <kbd>{shortcut.key}</kbd>
                                                <span>{shortcut.description}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>

                    <section className={styles.helpSection}>
                        <h3>{locale.helpPanel.featuresTitle}</h3>
                        <div className={styles.helpFeatureGrid}>
                            {locale.helpPanel.features.map((feature: { title: string; body: string }, index: number) => {
                                const Icon = featureIcons[index % featureIcons.length]
                                return (
                                    <div key={feature.title} className={styles.helpFeatureItem}>
                                        <Icon />
                                        <strong>{feature.title}</strong>
                                        <p>{feature.body}</p>
                                    </div>
                                )
                            })}
                        </div>
                    </section>
                </div>

                <footer className={styles.helpFooter}>
                    <p>{locale.helpPanel.closeHint}</p>
                    <button type="button" className={styles.onboardingGhost} onClick={onClose}>
                        {locale.helpPanel.close}
                    </button>
                    <button type="button" className={styles.onboardingPrimary} onClick={onStartOnboarding} data-testid="ua-cards-help-start-tour">
                        <Keyboard />
                        {locale.helpPanel.startTour}
                    </button>
                </footer>
            </section>
        </div>
    )
}

function groupShortcuts(shortcuts: CardsHelpShortcut[], locale: CardsLocale): Array<{
    category: CardsShortcutCategory
    label: string
    shortcuts: CardsHelpShortcut[]
}> {
    const labels: Record<CardsShortcutCategory, string> = locale.helpPanel.shortcutCategories
    return shortcutCategoryOrder
        .map((category) => ({
            category,
            label: labels[category],
            shortcuts: shortcuts.filter((shortcut) => shortcut.category === category),
        }))
        .filter((group) => group.shortcuts.length > 0)
}
