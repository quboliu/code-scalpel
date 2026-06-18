import type { ReactNode } from 'react'
import {
    ArrowLeft,
    CircleHelp,
    Command,
    GitCompare,
    Languages,
    Route,
    SlidersHorizontal,
} from 'lucide-react'

import styles from '../cards.module.css'
import { CardsExportMenu } from './CardsExportMenu'
import { CardsFilterPanel } from './CardsFilterPanel'
import { CardsThemeMenu } from './CardsThemeMenu'
import type { CardsGraphModel, CardsLayer, CardsNodeKind, CardsPackage } from '../lib/cardsModel'
import type { CardsLocale, CardsLocaleCode } from '../lib/locales'
import type { CardsFilterState } from '../lib/cardsViewTypes'
import type { CardsTheme } from './hooks/useCardsTheme'

export function CardsHeader({
    model,
    locale,
    localeCode,
    theme,
    viewSwitch,
    activeLayer,
    activePackage,
    tourActive,
    tourIndex,
    filters,
    availableEdgeTypes,
    filterPanelOpen,
    exportMenuOpen,
    hasActiveFilters,
    onOverview,
    onLearn,
    onBack,
    onFitView,
    onClearSelection,
    onToggleNodeKind,
    onFilterPanelOpenChange,
    onFilterUpdate,
    onFilterReset,
    onOpenPathFinder,
    onExportMenuOpenChange,
    onLocaleChange,
    onThemeChange,
    onOpenCommandPalette,
    onOpenHelp,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    localeCode: CardsLocaleCode
    theme: CardsTheme
    viewSwitch?: ReactNode
    activeLayer: CardsLayer | null
    activePackage: CardsPackage | null
    tourActive: boolean
    tourIndex: number
    filters: CardsFilterState
    availableEdgeTypes: string[]
    filterPanelOpen: boolean
    exportMenuOpen: boolean
    hasActiveFilters: boolean
    onOverview: () => void
    onLearn: (index: number) => void
    onBack: () => void
    onFitView: () => void
    onClearSelection: () => void
    onToggleNodeKind: (kind: CardsNodeKind) => void
    onFilterPanelOpenChange: (open: boolean) => void
    onFilterUpdate: (next: (current: CardsFilterState) => CardsFilterState) => void
    onFilterReset: () => void
    onOpenPathFinder: () => void
    onExportMenuOpenChange: (open: boolean) => void
    onLocaleChange: (localeCode: CardsLocaleCode) => void
    onThemeChange: (theme: CardsTheme) => void
    onOpenCommandPalette: () => void
    onOpenHelp: () => void
}) {
    return (
        <header className={styles.header}>
            <div className={styles.brandBlock}>
                <div className={styles.brandTitle}>{activePackage?.title ?? activeLayer?.title ?? locale.common.appName}</div>
                <div className={styles.brandSubtitle}>
                    {activePackage
                        ? `${activePackage.files.length} ${locale.common.files} · ${activePackage.files.reduce((sum, file) => sum + file.symbolCount, 0)} ${locale.common.symbols}`
                        : activeLayer
                            ? `${activeLayer.packageCount} ${locale.common.packages} · ${activeLayer.fileCount} ${locale.common.files} · ${activeLayer.symbolCount} ${locale.common.symbols}`
                            : `${model.stats.packages} ${locale.common.packages} · ${model.stats.files} ${locale.common.files} · ${model.stats.renderedSymbols}/${model.stats.symbols} ${locale.common.symbols}`}
                </div>
            </div>
            {viewSwitch && <div className={styles.viewSwitchSlot}>{viewSwitch}</div>}
            <nav className={styles.primaryTabs}>
                <button type="button" className={styles.primaryTabActive} onClick={onOverview}>
                    {locale.common.overview}
                </button>
                <button type="button" className={tourActive ? styles.primaryTabActive : styles.primaryTab} onClick={() => onLearn(tourIndex)}>
                    {locale.common.learn}
                </button>
                <button type="button" className={activePackage ? styles.primaryTabActive : styles.primaryTab} onClick={onFitView}>
                    {locale.common.deepDive}
                </button>
            </nav>
            {(activeLayer || activePackage) && (
                <button type="button" className={styles.headerButton} onClick={onBack}>
                    <ArrowLeft />
                    {activePackage ? locale.common.backToPackages : locale.common.backToOverview}
                </button>
            )}
            <div className={styles.headerSpacer} />
            <div className={styles.modeToggle}>
                <button type="button" className={styles.modeToggleActive}>{locale.common.structural}</button>
                <button type="button">{locale.common.domain}</button>
            </div>
            <button type="button" className={styles.headerButton} onClick={onClearSelection}>
                <GitCompare />
                {locale.common.diff}
            </button>
            <button type="button" className={styles.headerButton} onClick={onFitView}>
                <SlidersHorizontal />
                {locale.common.detail}: {locale.common.medium}
            </button>
            <div className={styles.filterGroup}>
                {(Object.keys(filters.nodeKinds) as CardsNodeKind[]).map((kind) => (
                    <button
                        key={kind}
                        type="button"
                        onClick={() => onToggleNodeKind(kind)}
                        className={filters.nodeKinds[kind] ? styles.filterActive : styles.filterInactive}
                    >
                        <span className={styles.filterDot} data-kind={kind} />
                        {locale.filters[kind]}
                    </button>
                ))}
            </div>
            <div className={styles.actionGroup}>
                <button
                    type="button"
                    className={styles.headerButton}
                    onClick={onOpenCommandPalette}
                    aria-label={locale.commandPalette.open}
                    data-testid="ua-cards-command-button"
                >
                    <Command />
                    {locale.commandPalette.open}
                </button>
                <CardsFilterPanel
                    model={model}
                    locale={locale}
                    filters={filters}
                    availableEdgeTypes={availableEdgeTypes}
                    open={filterPanelOpen}
                    active={hasActiveFilters}
                    onOpenChange={onFilterPanelOpenChange}
                    onUpdate={onFilterUpdate}
                    onReset={onFilterReset}
                />
                <CardsExportMenu model={model} locale={locale} open={exportMenuOpen} onOpenChange={onExportMenuOpenChange} />
                <button type="button" className={styles.headerButton} onClick={onOpenPathFinder}>
                    <Route />
                    {locale.common.path}
                </button>
                <button
                    type="button"
                    className={styles.headerButton}
                    onClick={() => onLocaleChange(localeCode === 'zh' ? 'en' : 'zh')}
                    aria-label={locale.common.language}
                >
                    <Languages />
                    {locale.common.switchLanguage}
                </button>
                <CardsThemeMenu theme={theme} locale={locale} onThemeChange={onThemeChange} />
                <button type="button" className={styles.iconOnlyButton} onClick={onOpenHelp} aria-label={locale.common.help}>
                    <CircleHelp />
                </button>
            </div>
        </header>
    )
}
