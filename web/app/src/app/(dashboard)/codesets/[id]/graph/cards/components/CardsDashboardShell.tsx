import type { CSSProperties, ReactNode } from 'react'

import styles from '../cards.module.css'
import { CardsMobileDashboardShell, type CardsMobileTab } from './CardsMobileDashboardShell'
import type { CardsAccentSwatch, CardsTheme, CardsThemeConfig, CardsThemePreset } from './hooks/useCardsTheme'
import { useCardsIsMobile } from './hooks/useCardsIsMobile'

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
    mobile,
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
    mobile?: {
        title: string
        labels: {
            menu: string
            search: string
            close: string
            graph: string
            info: string
            files: string
        }
        activeTab: CardsMobileTab
        onTabChange: (tab: CardsMobileTab) => void
        drawerOpen: boolean
        onDrawerOpenChange: (open: boolean) => void
        searchOpen: boolean
        onSearchOpenChange: (open: boolean) => void
        info: ReactNode
        files: ReactNode
        drawer: ReactNode
    }
}) {
    const isMobile = useCardsIsMobile()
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
    const rootClassName = `${styles.uaRoot} ${styles.noiseOverlay}`
    const rootData = {
        theme,
        themePreset: themeConfig.presetId,
        headingFont: themeConfig.headingFont,
    }

    if (isMobile && mobile) {
        return (
            <CardsMobileDashboardShell
                rootClassName={rootClassName}
                rootStyle={themeStyle}
                rootData={rootData}
                title={mobile.title}
                labels={mobile.labels}
                activeTab={mobile.activeTab}
                onTabChange={mobile.onTabChange}
                drawerOpen={mobile.drawerOpen}
                onDrawerOpenChange={mobile.onDrawerOpenChange}
                searchOpen={mobile.searchOpen}
                onSearchOpenChange={mobile.onSearchOpenChange}
                search={search}
                warning={warning}
                canvas={canvas}
                info={mobile.info}
                files={mobile.files}
                drawer={mobile.drawer}
                dock={dock}
                modal={modal}
                overlay={overlay}
                commandPalette={commandPalette}
            />
        )
    }

    return (
        <div
            className={rootClassName}
            data-theme={rootData.theme}
            data-theme-preset={rootData.themePreset}
            data-heading-font={rootData.headingFont}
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
