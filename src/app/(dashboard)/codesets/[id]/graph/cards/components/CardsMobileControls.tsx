import type { ReactNode } from 'react'
import { CircleHelp, Languages, Route } from 'lucide-react'

import styles from '../cards.module.css'
import { CardsDetailLevelToggle } from './CardsDetailLevelToggle'
import { CardsDiffToggle } from './CardsDiffToggle'
import { CardsExportMenu } from './CardsExportMenu'
import { CardsFilterPanel } from './CardsFilterPanel'
import { CardsLayerLegend } from './CardsLayerLegend'
import { CardsThemeMenu } from './CardsThemeMenu'
import type { CardsGraphModel, CardsLayer, CardsNodeKind } from '../lib/cardsModel'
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

export function CardsMobileControls({
    model,
    locale,
    localeCode,
    themeConfig,
    activePreset,
    activeAccent,
    themePresets,
    activeLayer,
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
    onDetailLevelChange,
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
    onOpenHelp,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    localeCode: CardsLocaleCode
    themeConfig: CardsThemeConfig
    activePreset: CardsThemePreset
    activeAccent: CardsAccentSwatch
    themePresets: CardsThemePreset[]
    activeLayer: CardsLayer | null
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
    onDetailLevelChange: (level: CardsDetailLevel) => void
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
    onOpenHelp: () => void
}) {
    return (
        <div className={styles.mobileDrawerControls} data-testid="ua-cards-mobile-controls">
            <MobileControlSection title={locale.mobileDrawer.role}>
                <div className={styles.mobileSegmentedControls}>
                    <button
                        type="button"
                        className={personaMode === 'overview' ? styles.mobileSegmentActive : undefined}
                        onClick={onOverview}
                        data-testid="ua-cards-mobile-persona-overview"
                    >
                        {locale.common.overview}
                    </button>
                    <button
                        type="button"
                        className={personaMode === 'learn' || tourActive ? styles.mobileSegmentActive : undefined}
                        onClick={onLearn}
                        data-testid="ua-cards-mobile-persona-learn"
                    >
                        {locale.common.learn}
                    </button>
                    <button
                        type="button"
                        className={personaMode === 'deepDive' ? styles.mobileSegmentActive : undefined}
                        onClick={onDeepDive}
                        data-testid="ua-cards-mobile-persona-deep"
                    >
                        {locale.common.deepDive}
                    </button>
                </div>
            </MobileControlSection>

            <MobileControlSection title={locale.mobileDrawer.view}>
                <div className={styles.mobileSegmentedControls}>
                    <button
                        type="button"
                        className={graphViewMode === 'structural' ? styles.mobileSegmentActive : undefined}
                        onClick={() => onGraphViewModeChange('structural')}
                        data-testid="ua-cards-mobile-mode-structural"
                    >
                        {locale.common.structural}
                    </button>
                    <button
                        type="button"
                        className={graphViewMode === 'domain' ? styles.mobileSegmentActive : undefined}
                        onClick={() => onGraphViewModeChange('domain')}
                        data-testid="ua-cards-mobile-mode-domain"
                    >
                        {locale.common.domain}
                    </button>
                    <button
                        type="button"
                        className={graphViewMode === 'knowledge' ? styles.mobileSegmentActive : undefined}
                        onClick={() => onGraphViewModeChange('knowledge')}
                        data-testid="ua-cards-mobile-mode-knowledge"
                    >
                        {locale.common.knowledge}
                    </button>
                </div>
            </MobileControlSection>

            <MobileControlSection title={locale.detailLevel.title}>
                <CardsDetailLevelToggle locale={locale} detailLevel={detailLevel} onChange={onDetailLevelChange} />
            </MobileControlSection>

            <MobileControlSection title={locale.mobileDrawer.diffOverlay}>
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
            </MobileControlSection>

            <MobileControlSection title={locale.mobileDrawer.nodeTypes}>
                <div className={styles.mobileDrawerPills}>
                    {(Object.keys(filters.nodeKinds) as CardsNodeKind[]).map((kind) => (
                        <button
                            key={kind}
                            type="button"
                            onClick={() => onToggleNodeKind(kind)}
                            className={filters.nodeKinds[kind] ? styles.filterActive : styles.filterInactive}
                            data-testid={`ua-cards-mobile-node-kind-${kind}`}
                        >
                            <span className={styles.filterDot} data-kind={kind} />
                            {locale.filters[kind]}
                        </button>
                    ))}
                </div>
            </MobileControlSection>

            <MobileControlSection title={locale.mobileDrawer.layers}>
                <div className={styles.mobileDrawerLegend}>
                    <CardsLayerLegend layers={model.layers} activeLayer={activeLayer} locale={locale} />
                </div>
            </MobileControlSection>

            <MobileControlSection title={locale.mobileDrawer.tools}>
                <div className={styles.mobileDrawerTools}>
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
                    <button
                        type="button"
                        className={styles.mobileDrawerToolButton}
                        onClick={onOpenPathFinder}
                        data-testid="ua-cards-mobile-path-button"
                    >
                        <Route />
                        {locale.common.path}
                    </button>
                    <button
                        type="button"
                        className={styles.mobileDrawerToolButton}
                        onClick={() => onLocaleChange(localeCode === 'zh' ? 'en' : 'zh')}
                        aria-label={locale.common.language}
                    >
                        <Languages />
                        {locale.common.switchLanguage}
                    </button>
                    <button
                        type="button"
                        className={styles.mobileDrawerToolButton}
                        onClick={onOpenHelp}
                        aria-label={locale.common.help}
                        data-testid="ua-cards-mobile-help-button"
                    >
                        <CircleHelp />
                        {locale.common.help}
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
                </div>
            </MobileControlSection>
        </div>
    )
}

function MobileControlSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className={styles.mobileDrawerSection}>
            <h3>{title}</h3>
            {children}
        </section>
    )
}
