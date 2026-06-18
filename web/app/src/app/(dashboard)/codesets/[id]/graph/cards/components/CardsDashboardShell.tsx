import type { ReactNode } from 'react'

import styles from '../cards.module.css'
import type { CardsTheme } from './hooks/useCardsTheme'

export function CardsDashboardShell({
    theme,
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
    return (
        <div className={`${styles.uaRoot} ${styles.noiseOverlay}`} data-theme={theme} data-testid="ua-cards-dashboard-shell">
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
