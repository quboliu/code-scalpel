import type { ReactNode } from 'react'
import {
    ArrowLeft,
    CircleHelp,
    Command,
    History,
    Languages,
    Maximize2,
    Route,
} from 'lucide-react'

import styles from '../cards.module.css'
import { CardsDetailLevelToggle } from './CardsDetailLevelToggle'
import { CardsDiffToggle } from './CardsDiffToggle'
import { CardsExportMenu } from './CardsExportMenu'
import { CardsFilterPanel } from './CardsFilterPanel'
import { CardsThemeMenu } from './CardsThemeMenu'
import type { CardsGraphModel, CardsLayer, CardsNodeKind, CardsPackage } from '../lib/cardsModel'
import type { CardsDiffOverlay } from '../lib/cardsDiffOverlay'
import type { CardsDetailLevel, ResolvedCardsDetailLevel } from '../lib/cardsDetailLevel'
import type { CardsDomainGraph } from '../lib/cardsDomainGraph'
import type { CardsKnowledgeGraph } from '../lib/cardsKnowledgeGraph'
import type { CardsLocale, CardsLocaleCode } from '../lib/locales'
import type { CardsEdgeCategory, CardsFilterState, CardsGraphViewMode } from '../lib/cardsViewTypes'
import type {
    CardsAccentSwatch,
    CardsHeadingFont,
    CardsThemeConfig,
    CardsThemePreset,
    CardsThemePresetId,
} from './hooks/useCardsTheme'
import type { CardsPersonaMode } from './hooks/useCardsPersonaMode'

export function CardsHeader({
    model,
    locale,
    localeCode,
    themeConfig,
    activePreset,
    activeAccent,
    themePresets,
    viewSwitch,
    activeLayer,
    activePackage,
    graphViewMode,
    knowledgeGraph,
    domainGraph,
    personaMode,
    tourActive,
    filters,
    availableEdgeCategories,
    filterPanelOpen,
    exportMenuOpen,
    hasActiveFilters,
    detailLevel,
    diffMode,
    diffOverlay,
    changedCount,
    affectedCount,
    changedFiles,
    onOverview,
    onLearn,
    onDeepDive,
    onGraphViewModeChange,
    onBack,
    onHistoryBack,
    canGoHistoryBack,
    onFitView,
    onDetailLevelChange,
    showFunctionsInSymbolView,
    onToggleFunctionsInSymbolView,
    onToggleDiffMode,
    onApplyChangedFiles,
    onClearChangedFiles,
    onToggleNodeKind,
    onFilterPanelOpenChange,
    onFilterUpdate,
    onFilterReset,
    onOpenPathFinder,
    onExportMenuOpenChange,
    onLocaleChange,
    onPresetChange,
    onAccentChange,
    onHeadingFontChange,
    onOpenCommandPalette,
    onOpenHelp,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    localeCode: CardsLocaleCode
    themeConfig: CardsThemeConfig
    activePreset: CardsThemePreset
    activeAccent: CardsAccentSwatch
    themePresets: CardsThemePreset[]
    viewSwitch?: ReactNode
    activeLayer: CardsLayer | null
    activePackage: CardsPackage | null
    graphViewMode: CardsGraphViewMode
    knowledgeGraph?: CardsKnowledgeGraph | null
    domainGraph?: CardsDomainGraph | null
    personaMode: CardsPersonaMode
    tourActive: boolean
    filters: CardsFilterState
    availableEdgeCategories: CardsEdgeCategory[]
    filterPanelOpen: boolean
    exportMenuOpen: boolean
    hasActiveFilters: boolean
    detailLevel: ResolvedCardsDetailLevel
    diffMode: boolean
    diffOverlay: CardsDiffOverlay
    changedCount: number
    affectedCount: number
    changedFiles: string[]
    onOverview: () => void
    onLearn: () => void
    onDeepDive: () => void
    onGraphViewModeChange: (mode: CardsGraphViewMode) => void
    onBack: () => void
    onHistoryBack: () => void
    canGoHistoryBack: boolean
    onFitView: () => void
    onDetailLevelChange: (level: CardsDetailLevel) => void
    /** symbol 细节层级下 Fn 子开关：控制 Function / Method 节点可见性。undefined 则不渲染按钮。 */
    showFunctionsInSymbolView?: boolean
    onToggleFunctionsInSymbolView?: () => void
    onToggleDiffMode: () => void
    onApplyChangedFiles: (value: string) => void
    onClearChangedFiles: () => void
    onToggleNodeKind: (kind: CardsNodeKind) => void
    onFilterPanelOpenChange: (open: boolean) => void
    onFilterUpdate: (next: (current: CardsFilterState) => CardsFilterState) => void
    onFilterReset: () => void
    onOpenPathFinder: () => void
    onExportMenuOpenChange: (open: boolean) => void
    onLocaleChange: (localeCode: CardsLocaleCode) => void
    onPresetChange: (presetId: CardsThemePresetId) => void
    onAccentChange: (accentId: string) => void
    onHeadingFontChange: (font: CardsHeadingFont) => void
    onOpenCommandPalette: () => void
    onOpenHelp: () => void
}) {
    const sourceTitle = activePackage?.title ?? activeLayer?.title ?? model.project?.name ?? locale.common.appName
    const sourceLabel = activePackage
        ? locale.common.packageDetail
        : activeLayer
            ? locale.common.layerPackages
            : locale.common.projectOverviewView
    const sourceMeta = activePackage
        ? `${activePackage.files.length} ${locale.common.files} · ${activePackage.files.reduce((sum, file) => sum + file.symbolCount, 0)} ${locale.common.symbols}`
        : activeLayer
            ? `${activeLayer.packageCount} ${locale.common.packages} · ${activeLayer.fileCount} ${locale.common.files} · ${activeLayer.symbolCount} ${locale.common.symbols}`
            : `${model.stats.packages} ${locale.common.packages} · ${model.stats.files} ${locale.common.files} · ${model.stats.renderedSymbols}/${model.stats.symbols} ${locale.common.symbols}`

    return (
        <header className={styles.header}>
            <div className={styles.headerSourceGroup}>
                <div className={styles.brandBlock} data-testid="ua-cards-current-source" title={`${sourceLabel}: ${sourceTitle} · ${sourceMeta}`}>
                    <span className={styles.brandEyebrow}>{sourceLabel}</span>
                    <div className={styles.brandTitle}>{sourceTitle}</div>
                    <div className={styles.brandSubtitle}>{sourceMeta}</div>
                </div>
                {viewSwitch && <div className={styles.viewSwitchSlot}>{viewSwitch}</div>}
            </div>

            <div className={styles.headerNavigationGroup}>
                <nav className={styles.primaryTabs}>
                    <button
                        type="button"
                        className={personaMode === 'overview' ? styles.primaryTabActive : styles.primaryTab}
                        onClick={onOverview}
                        data-testid="ua-cards-persona-overview"
                    >
                        {locale.common.overview}
                    </button>
                    <button
                        type="button"
                        className={personaMode === 'learn' || tourActive ? styles.primaryTabActive : styles.primaryTab}
                        onClick={onLearn}
                        data-testid="ua-cards-persona-learn"
                    >
                        {locale.common.learn}
                    </button>
                    <button
                        type="button"
                        className={personaMode === 'deepDive' ? styles.primaryTabActive : styles.primaryTab}
                        onClick={onDeepDive}
                        data-testid="ua-cards-persona-deep"
                    >
                        {locale.common.deepDive}
                    </button>
                </nav>
                {(activeLayer || activePackage) && (
                    <button type="button" className={styles.headerButton} onClick={onBack}>
                        <ArrowLeft />
                        {activePackage ? locale.common.backToPackages : locale.common.backToOverview}
                    </button>
                )}
                {canGoHistoryBack && (
                    <button type="button" className={styles.headerButton} onClick={onHistoryBack} data-testid="ua-cards-history-back">
                        <History />
                        {locale.common.historyBack}
                    </button>
                )}
            </div>

            <div className={styles.headerToolbarScroller} data-testid="ua-cards-header-toolbar">
                <div className={styles.modeToggle}>
                    <button
                        type="button"
                        className={graphViewMode === 'structural' ? styles.modeToggleActive : undefined}
                        onClick={() => onGraphViewModeChange('structural')}
                        data-testid="ua-cards-mode-structural"
                    >
                        {locale.common.structural}
                    </button>
                    <button
                        type="button"
                        className={graphViewMode === 'domain' ? styles.modeToggleActive : undefined}
                        onClick={() => onGraphViewModeChange('domain')}
                        data-testid="ua-cards-mode-domain"
                    >
                        {locale.common.domain}
                    </button>
                    <button
                        type="button"
                        className={graphViewMode === 'knowledge' ? styles.modeToggleActive : undefined}
                        onClick={() => onGraphViewModeChange('knowledge')}
                        data-testid="ua-cards-mode-knowledge"
                    >
                        {locale.common.knowledge}
                    </button>
                </div>
                <CardsDetailLevelToggle
                    locale={locale}
                    detailLevel={detailLevel}
                    onChange={onDetailLevelChange}
                    showFunctions={showFunctionsInSymbolView}
                    onToggleFunctions={onToggleFunctionsInSymbolView}
                />
                <CardsDiffToggle
                    locale={locale}
                    diffMode={diffMode}
                    changedCount={changedCount}
                    affectedCount={affectedCount}
                    changedFiles={changedFiles}
                    onToggle={onToggleDiffMode}
                    onApplyChangedFiles={onApplyChangedFiles}
                    onClearChangedFiles={onClearChangedFiles}
                />
                <button type="button" className={styles.headerButton} onClick={onFitView}>
                    <Maximize2 />
                    {locale.common.fitView}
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
            </div>

            <div className={`${styles.actionGroup} ${styles.headerActionsGroup}`}>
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
                    availableEdgeCategories={availableEdgeCategories}
                    open={filterPanelOpen}
                    active={hasActiveFilters}
                    onOpenChange={onFilterPanelOpenChange}
                    onUpdate={onFilterUpdate}
                    onReset={onFilterReset}
                />
                <CardsExportMenu
                    model={model}
                    locale={locale}
                    diffOverlay={diffOverlay}
                    graphViewMode={graphViewMode}
                    knowledgeGraph={knowledgeGraph}
                    domainGraph={domainGraph}
                    open={exportMenuOpen}
                    onOpenChange={onExportMenuOpenChange}
                />
                <button type="button" className={styles.headerButton} onClick={onOpenPathFinder} data-testid="ua-cards-path-button">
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
                <CardsThemeMenu
                    themeConfig={themeConfig}
                    activePreset={activePreset}
                    activeAccent={activeAccent}
                    presets={themePresets}
                    locale={locale}
                    localeCode={localeCode}
                    onPresetChange={onPresetChange}
                    onAccentChange={onAccentChange}
                    onHeadingFontChange={onHeadingFontChange}
                />
                <button type="button" className={styles.iconOnlyButton} onClick={onOpenHelp} aria-label={locale.common.help}>
                    <CircleHelp />
                </button>
            </div>
        </header>
    )
}
