import type { ReactNode } from 'react'
import {
    ArrowLeft,
    CircleHelp,
    Download,
    GitCompare,
    Languages,
    Moon,
    Route,
    SlidersHorizontal,
} from 'lucide-react'

import styles from '../cards.module.css'
import { CardsFilterPanel } from './CardsFilterPanel'
import type { CardsGraphModel, CardsLayer, CardsNodeKind, CardsPackage } from '../lib/cardsModel'
import type { CardsLocale, CardsLocaleCode } from '../lib/locales'
import type { CardsFilterState } from '../lib/cardsViewTypes'

export function CardsHeader({
    model,
    locale,
    localeCode,
    viewSwitch,
    activeLayer,
    activePackage,
    tourActive,
    tourIndex,
    filters,
    availableEdgeTypes,
    filterPanelOpen,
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
    onExport,
    onOpenPathFinder,
    onLocaleChange,
    onToggleTheme,
    onOpenHelp,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    localeCode: CardsLocaleCode
    viewSwitch?: ReactNode
    activeLayer: CardsLayer | null
    activePackage: CardsPackage | null
    tourActive: boolean
    tourIndex: number
    filters: CardsFilterState
    availableEdgeTypes: string[]
    filterPanelOpen: boolean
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
    onExport: () => void
    onOpenPathFinder: () => void
    onLocaleChange: (localeCode: CardsLocaleCode) => void
    onToggleTheme: () => void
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
                <button type="button" className={styles.headerButton} onClick={onExport}>
                    <Download />
                    {locale.common.export}
                </button>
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
                <button type="button" className={styles.iconOnlyButton} onClick={onToggleTheme} aria-label={locale.common.theme}>
                    <Moon />
                </button>
                <button type="button" className={styles.iconOnlyButton} onClick={onOpenHelp} aria-label={locale.common.help}>
                    <CircleHelp />
                </button>
            </div>
        </header>
    )
}
