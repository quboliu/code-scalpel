import { useEffect, useRef, useState } from 'react'
import { Check, Palette } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsLocale, CardsLocaleCode } from '../lib/locales'
import type {
    CardsAccentSwatch,
    CardsHeadingFont,
    CardsThemeConfig,
    CardsThemePreset,
    CardsThemePresetId,
} from './hooks/useCardsTheme'

export function CardsThemeMenu({
    themeConfig,
    activePreset,
    activeAccent,
    presets,
    locale,
    localeCode,
    onPresetChange,
    onAccentChange,
    onHeadingFontChange,
}: {
    themeConfig: CardsThemeConfig
    activePreset: CardsThemePreset
    activeAccent: CardsAccentSwatch
    presets: CardsThemePreset[]
    locale: CardsLocale
    localeCode: CardsLocaleCode
    onPresetChange: (presetId: CardsThemePresetId) => void
    onAccentChange: (accentId: string) => void
    onHeadingFontChange: (font: CardsHeadingFont) => void
}) {
    const [open, setOpen] = useState(false)
    const rootRef = useRef<HTMLDivElement | null>(null)
    const language = localeCode === 'zh' ? 'zh' : 'en'
    const headingOptions: Array<{ id: CardsHeadingFont; label: string; sample: string }> = [
        { id: 'serif', label: locale.themeMenu.serif, sample: 'Aa' },
        { id: 'sans', label: locale.themeMenu.sans, sample: 'Aa' },
        { id: 'mono', label: locale.themeMenu.mono, sample: 'Aa' },
    ]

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
                    <div className={styles.themeMenuSection}>
                        <div className={styles.themeMenuSectionTitle}>{locale.themeMenu.theme}</div>
                        <div className={styles.themePresetList}>
                            {presets.map((preset) => {
                                const active = preset.id === activePreset.id
                                const previewAccent = preset.accentSwatches.find((swatch) => swatch.id === preset.defaultAccentId) ?? preset.accentSwatches[0]
                                return (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        className={active ? styles.themeMenuItemActive : styles.themeMenuItem}
                                        onClick={() => onPresetChange(preset.id)}
                                        data-testid={`ua-cards-theme-preset-${preset.id}`}
                                    >
                                        <span className={styles.themePreviewDots} aria-hidden="true">
                                            <i style={{ backgroundColor: preset.colors.root }} />
                                            <i style={{ backgroundColor: preset.colors.surface }} />
                                            <i style={{ backgroundColor: previewAccent.accent }} />
                                        </span>
                                        <span>
                                            <strong>{preset.name[language]}</strong>
                                            <em>{themeModeDescription(preset.mode, locale)}</em>
                                        </span>
                                        {active ? <Check /> : null}
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                    <div className={styles.themeMenuSection}>
                        <div className={styles.themeMenuSectionTitle}>{locale.themeMenu.accentColor}</div>
                        <div className={styles.themeSwatches}>
                            {activePreset.accentSwatches.map((swatch) => (
                                <button
                                    key={swatch.id}
                                    type="button"
                                    className={swatch.id === activeAccent.id ? styles.themeSwatchActive : styles.themeSwatch}
                                    style={{ backgroundColor: swatch.accent }}
                                    title={swatch.name}
                                    aria-label={swatch.name}
                                    onClick={() => onAccentChange(swatch.id)}
                                    data-testid={`ua-cards-theme-accent-${swatch.id}`}
                                />
                            ))}
                        </div>
                    </div>
                    <div className={styles.themeMenuSection}>
                        <div className={styles.themeMenuSectionTitle}>{locale.themeMenu.headingFont}</div>
                        <div className={styles.themeFontOptions}>
                            {headingOptions.map((option) => (
                                <button
                                    key={option.id}
                                    type="button"
                                    className={themeConfig.headingFont === option.id ? styles.themeFontOptionActive : styles.themeFontOption}
                                    onClick={() => onHeadingFontChange(option.id)}
                                    data-testid={`ua-cards-theme-heading-${option.id}`}
                                >
                                    <strong>{option.sample}</strong>
                                    <span>{option.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

function themeModeDescription(mode: CardsThemePreset['mode'], locale: CardsLocale): string {
    if (mode === 'light') return locale.themeMenu.lightDescription
    if (mode === 'contrast') return locale.themeMenu.contrastDescription
    return locale.themeMenu.darkDescription
}
