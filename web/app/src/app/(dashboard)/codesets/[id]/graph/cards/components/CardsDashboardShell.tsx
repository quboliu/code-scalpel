import type { CSSProperties, ReactNode } from 'react'

import styles from '../cards.module.css'
import type { CardsAccentSwatch, CardsTheme, CardsThemeConfig, CardsThemePreset } from './hooks/useCardsTheme'

export function CardsDashboardShell({
    theme,
    themeConfig,
    activePreset,
    activeAccent,
    header,
    search,
    warning,
    canvas,
    sidebar,
    dock,
    modal,
    overlay,
    commandPalette,
}: {
    theme: CardsTheme
    themeConfig: CardsThemeConfig
    activePreset: CardsThemePreset
    activeAccent: CardsAccentSwatch
    header: ReactNode
    search: ReactNode
    warning?: ReactNode
    canvas: ReactNode
    sidebar: ReactNode
    dock?: ReactNode
    modal?: ReactNode
    overlay?: ReactNode
    commandPalette?: ReactNode
}) {
    const themeStyle = {
        '--ua-root': activePreset.colors.root,
        '--ua-surface': activePreset.colors.surface,
        '--ua-elevated': activePreset.colors.elevated,
        '--ua-panel': activePreset.colors.panel,
        '--ua-accent': activeAccent.accent,
        '--ua-accent-dim': activeAccent.accentDim,
        '--ua-accent-bright': activeAccent.accentBright,
        '--ua-text-primary': activePreset.colors.textPrimary,
        '--ua-text-secondary': activePreset.colors.textSecondary,
        '--ua-text-muted': activePreset.colors.textMuted,
        '--ua-border-subtle': activePreset.colors.borderSubtle,
        '--ua-border-medium': activePreset.colors.borderMedium,
        '--ua-heading-font': headingFontValue(themeConfig.headingFont),
    } as CSSProperties

    return (
        <div
            className={`${styles.uaRoot} ${styles.noiseOverlay}`}
            data-theme={theme}
            data-theme-preset={themeConfig.presetId}
            data-heading-font={themeConfig.headingFont}
            data-testid="ua-cards-dashboard-shell"
            style={themeStyle}
        >
            {header}
            {search}
            {warning}
            <main className={styles.main} data-testid="ua-cards-dashboard-main">
                {canvas}
                {sidebar}
            </main>
            {dock}
            {modal}
            {overlay}
            {commandPalette}
        </div>
    )
}

function headingFontValue(font: CardsThemeConfig['headingFont']): string {
    if (font === 'sans') return 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    if (font === 'mono') return '"JetBrains Mono", "SFMono-Regular", Consolas, "Liberation Mono", monospace'
    return 'Georgia, "Times New Roman", serif'
}
