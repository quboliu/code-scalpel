import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { FileText, Info, Menu, Network, Search, X, type LucideIcon } from 'lucide-react'

import styles from '../cards.module.css'

export type CardsMobileTab = 'graph' | 'info' | 'files'

interface CardsMobileDashboardShellProps {
    rootClassName: string
    rootStyle: CSSProperties
    rootData: Record<string, string>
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
    search: ReactNode
    warning?: ReactNode
    canvas: ReactNode
    info: ReactNode
    files: ReactNode
    drawer: ReactNode
    dock?: ReactNode
    modal?: ReactNode
    overlay?: ReactNode
    commandPalette?: ReactNode
}

const mobileTabs: Array<{ id: CardsMobileTab; icon: LucideIcon }> = [
    { id: 'graph', icon: Network },
    { id: 'info', icon: Info },
    { id: 'files', icon: FileText },
]

export function CardsMobileDashboardShell({
    rootClassName,
    rootStyle,
    rootData,
    title,
    labels,
    activeTab,
    onTabChange,
    drawerOpen,
    onDrawerOpenChange,
    searchOpen,
    onSearchOpenChange,
    search,
    warning,
    canvas,
    info,
    files,
    drawer,
    dock,
    modal,
    overlay,
    commandPalette,
}: CardsMobileDashboardShellProps) {
    useEffect(() => {
        if (!drawerOpen) return
        const originalOverflow = document.body.style.overflow
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return
            event.preventDefault()
            onDrawerOpenChange(false)
        }

        document.body.style.overflow = 'hidden'
        document.addEventListener('keydown', onKeyDown)
        return () => {
            document.body.style.overflow = originalOverflow
            document.removeEventListener('keydown', onKeyDown)
        }
    }, [drawerOpen, onDrawerOpenChange])

    return (
        <div
            className={`${rootClassName} ${styles.mobileRoot}`}
            data-theme={rootData.theme}
            data-theme-preset={rootData.themePreset}
            data-heading-font={rootData.headingFont}
            data-testid="ua-cards-dashboard-shell"
            style={rootStyle}
        >
            <header className={styles.mobileTopBar}>
                <button
                    type="button"
                    className={styles.mobileIconButton}
                    onClick={() => onDrawerOpenChange(true)}
                    aria-label={labels.menu}
                    data-testid="ua-cards-mobile-menu"
                >
                    <Menu />
                </button>
                <h1>{title}</h1>
                <button
                    type="button"
                    className={searchOpen ? styles.mobileIconButtonActive : styles.mobileIconButton}
                    onClick={() => onSearchOpenChange(!searchOpen)}
                    aria-label={labels.search}
                    aria-pressed={searchOpen}
                    data-testid="ua-cards-mobile-search"
                >
                    <Search />
                </button>
            </header>

            {searchOpen && <div className={styles.mobileSearchSlot}>{search}</div>}
            {warning}

            <main className={styles.mobileMain} data-testid="ua-cards-mobile-main">
                <section
                    className={activeTab === 'graph' ? styles.mobilePaneActive : styles.mobilePaneInactive}
                    aria-hidden={activeTab !== 'graph'}
                    data-testid="ua-cards-mobile-pane-graph"
                >
                    {canvas}
                </section>
                <section
                    className={activeTab === 'info' ? styles.mobilePaneActive : styles.mobilePaneInactive}
                    aria-hidden={activeTab !== 'info'}
                    data-testid="ua-cards-mobile-pane-info"
                >
                    {info}
                </section>
                <section
                    className={activeTab === 'files' ? styles.mobilePaneActive : styles.mobilePaneInactive}
                    aria-hidden={activeTab !== 'files'}
                    data-testid="ua-cards-mobile-pane-files"
                >
                    {files}
                </section>
            </main>

            <nav className={styles.mobileBottomNav} aria-label="Cards mobile navigation" data-testid="ua-cards-mobile-bottom-nav">
                {mobileTabs.map((tab) => {
                    const Icon = tab.icon
                    const active = activeTab === tab.id
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            className={active ? styles.mobileBottomNavActive : undefined}
                            onClick={() => onTabChange(tab.id)}
                            aria-current={active ? 'page' : undefined}
                            data-testid={`ua-cards-mobile-tab-${tab.id}`}
                        >
                            <Icon />
                            <span>{labels[tab.id]}</span>
                        </button>
                    )
                })}
            </nav>

            <div
                className={drawerOpen ? styles.mobileDrawerRootOpen : styles.mobileDrawerRoot}
                aria-hidden={!drawerOpen}
                data-testid="ua-cards-mobile-drawer"
            >
                <button
                    type="button"
                    className={styles.mobileDrawerBackdrop}
                    aria-label={labels.close}
                    onClick={() => onDrawerOpenChange(false)}
                />
                <aside className={styles.mobileDrawerPanel} role="dialog" aria-label={labels.menu}>
                    <header className={styles.mobileDrawerHeader}>
                        <div>
                            <span>{labels.menu}</span>
                            <h2>{title}</h2>
                        </div>
                        <button
                            type="button"
                            className={styles.mobileIconButton}
                            onClick={() => onDrawerOpenChange(false)}
                            aria-label={labels.close}
                        >
                            <X />
                        </button>
                    </header>
                    <div className={styles.mobileDrawerBody}>{drawer}</div>
                </aside>
            </div>

            {dock}
            {modal}
            {overlay}
            {commandPalette}
        </div>
    )
}
