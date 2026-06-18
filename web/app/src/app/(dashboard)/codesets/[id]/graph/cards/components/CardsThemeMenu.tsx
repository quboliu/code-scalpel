import { useEffect, useRef, useState } from 'react'
import { Check, Contrast, Moon, Palette, Sun } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsLocale } from '../lib/locales'
import type { CardsTheme } from './hooks/useCardsTheme'

const themeIcons = {
    dark: Moon,
    light: Sun,
    contrast: Contrast,
} satisfies Record<CardsTheme, typeof Moon>

export function CardsThemeMenu({
    theme,
    locale,
    onThemeChange,
}: {
    theme: CardsTheme
    locale: CardsLocale
    onThemeChange: (theme: CardsTheme) => void
}) {
    const [open, setOpen] = useState(false)
    const rootRef = useRef<HTMLDivElement | null>(null)
    const options = themeOptions(locale)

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
                className={styles.iconOnlyButton}
                onClick={() => setOpen((current) => !current)}
                aria-label={locale.common.theme}
                aria-expanded={open}
                data-testid="ua-cards-theme-button"
            >
                <Palette />
            </button>
            {open && (
                <div className={styles.themeMenu} data-testid="ua-cards-theme-menu">
                    {options.map((option) => {
                        const Icon = themeIcons[option.id]
                        const active = option.id === theme
                        return (
                            <button
                                key={option.id}
                                type="button"
                                className={active ? styles.themeMenuItemActive : styles.themeMenuItem}
                                onClick={() => {
                                    onThemeChange(option.id)
                                    setOpen(false)
                                }}
                                data-testid={`ua-cards-theme-${option.id}`}
                            >
                                <Icon />
                                <span>
                                    <strong>{option.label}</strong>
                                    <em>{option.description}</em>
                                </span>
                                {active ? <Check /> : null}
                            </button>
                        )
                    })}
                </div>
            )}
        </div>
    )
}

function themeOptions(locale: CardsLocale): Array<{ id: CardsTheme; label: string; description: string }> {
    return [
        { id: 'dark', label: locale.themeMenu.dark, description: locale.themeMenu.darkDescription },
        { id: 'light', label: locale.themeMenu.light, description: locale.themeMenu.lightDescription },
        { id: 'contrast', label: locale.themeMenu.contrast, description: locale.themeMenu.contrastDescription },
    ]
}
