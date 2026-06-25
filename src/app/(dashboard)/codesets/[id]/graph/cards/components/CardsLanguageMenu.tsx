import { useEffect, useRef, useState } from 'react'
import { Check, Languages } from 'lucide-react'

import styles from '../cards.module.css'
import { CARDS_LOCALE_OPTIONS } from '../lib/locales'
import type { CardsLocale, CardsLocaleCode } from '../lib/locales'

export function CardsLanguageMenu({
    locale,
    localeCode,
    onLocaleChange,
}: {
    locale: CardsLocale
    localeCode: CardsLocaleCode
    onLocaleChange: (code: CardsLocaleCode) => void
}) {
    const [open, setOpen] = useState(false)
    const rootRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        if (!open) return
        const onMouseDown = (event: MouseEvent) => {
            if (!rootRef.current?.contains(event.target as globalThis.Node)) setOpen(false)
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('mousedown', onMouseDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
            document.removeEventListener('mousedown', onMouseDown)
            document.removeEventListener('keydown', onKeyDown)
        }
    }, [open])

    return (
        <div className={styles.themeMenuRoot} ref={rootRef}>
            <button
                type="button"
                className={styles.headerButton}
                onClick={() => setOpen((current) => !current)}
                aria-label={locale.common.language}
                aria-expanded={open}
                data-testid="ua-cards-language-button"
            >
                <Languages />
                {locale.common.switchLanguage}
            </button>
            {open && (
                <div className={styles.themeMenu} data-testid="ua-cards-language-menu" role="listbox">
                    <div className={styles.themeMenuSection}>
                        {CARDS_LOCALE_OPTIONS.map((option) => {
                            const active = option.code === localeCode
                            return (
                                <button
                                    key={option.code}
                                    type="button"
                                    role="option"
                                    aria-selected={active}
                                    className={active ? styles.themeMenuItemActive : styles.themeMenuItem}
                                    onClick={() => {
                                        onLocaleChange(option.code)
                                        setOpen(false)
                                    }}
                                    data-testid={`ua-cards-language-option-${option.code}`}
                                >
                                    <span>{option.label}</span>
                                    {active ? <Check /> : null}
                                </button>
                            )
                        })}
                    </div>
                </div>
            )}
        </div>
    )
}
