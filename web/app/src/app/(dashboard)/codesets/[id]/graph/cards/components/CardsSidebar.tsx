import { useCallback, useState } from 'react'

import styles from '../cards.module.css'
import type { CardsGraphModel, CardsSelection } from '../lib/cardsModel'
import type { CardsNavigationContext } from '../lib/cardsNavigationHistory'
import type { CardsLocale } from '../lib/locales'
import type { CardsTrailItem } from './hooks/useCardsReadingTrail'
import type { CardsPersonaMode } from './hooks/useCardsPersonaMode'
import { CardsNavigationHistoryStrip } from './CardsNavigationHistoryStrip'
import { CardsDeepDivePanel } from './panels/CardsDeepDivePanel'
import { FilesPanel } from './panels/CardsFilesPanel'
import { InfoPanel } from './panels/CardsSelectionInfoPanel'
import { CardsLearnPanel } from './panels/CardsLearnPanel'
import { ProjectOverviewPanel } from './panels/CardsProjectOverviewPanel'
import { CardsReadingTrailPanel } from './panels/CardsReadingTrailPanel'

type CardsSidebarTab = 'info' | 'files' | 'trail'

export function CardsSidebar({
    model,
    locale,
    selection,
    activeLayerId,
    navigationContext,
    navigationHistory,
    personaMode,
    tourActive,
    tourIndex,
    trailItems,
    onStartTour,
    onTourStep,
    onTourPrevious,
    onTourNext,
    onTourEnd,
    onHistoryBack,
    onHistoryPick,
    onReveal,
    onOpenCode,
    onOpenPathFinder,
    onOpenFilters,
    onClearTrail,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    selection: CardsSelection | null
    activeLayerId: string | null
    navigationContext: CardsNavigationContext
    navigationHistory: CardsNavigationContext[]
    personaMode: CardsPersonaMode
    tourActive: boolean
    tourIndex: number
    trailItems: CardsTrailItem[]
    onStartTour: () => void
    onTourStep: (index: number) => void
    onTourPrevious: () => void
    onTourNext: () => void
    onTourEnd: () => void
    onHistoryBack: () => void
    onHistoryPick: (index: number) => void
    onReveal: (nodeId: string) => void
    onOpenCode: (selection: CardsSelection) => void
    onOpenPathFinder: () => void
    onOpenFilters: () => void
    onClearTrail: () => void
}) {
    const [activeTab, setActiveTab] = useState<CardsSidebarTab>('info')
    const revealFromFiles = useCallback((nodeId: string) => {
        onReveal(nodeId)
        setActiveTab('info')
    }, [onReveal])
    const openCodeFromFiles = useCallback((selection: CardsSelection) => {
        onOpenCode(selection)
        setActiveTab('info')
    }, [onOpenCode])
    const revealFromTrail = useCallback((nodeId: string) => {
        onReveal(nodeId)
        setActiveTab('info')
    }, [onReveal])

    return (
        <aside className={styles.sidebar}>
            <div className={styles.sidebarTabs} role="tablist" aria-label="Cards sidebar">
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'info'}
                    className={activeTab === 'info' ? styles.tabActive : undefined}
                    onClick={() => setActiveTab('info')}
                    data-testid="ua-cards-sidebar-tab-info"
                >
                    {locale.tabs.info}
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'files'}
                    className={activeTab === 'files' ? styles.tabActive : undefined}
                    onClick={() => setActiveTab('files')}
                    data-testid="ua-cards-sidebar-tab-files"
                >
                    {locale.tabs.files}
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'trail'}
                    className={activeTab === 'trail' ? styles.tabActive : undefined}
                    onClick={() => setActiveTab('trail')}
                    data-testid="ua-cards-sidebar-tab-trail"
                >
                    {locale.tabs.trail}
                </button>
            </div>
            {activeTab === 'info' && (
                <CardsNavigationHistoryStrip
                    model={model}
                    locale={locale}
                    history={navigationHistory}
                    current={navigationContext}
                    onBack={onHistoryBack}
                    onPick={onHistoryPick}
                />
            )}
            {activeTab === 'files' ? (
                <FilesPanel model={model} locale={locale} onReveal={revealFromFiles} onOpenCode={openCodeFromFiles} />
            ) : activeTab === 'trail' ? (
                <CardsReadingTrailPanel items={trailItems} locale={locale} onPick={revealFromTrail} onClear={onClearTrail} />
            ) : selection && personaMode === 'learn' ? (
                <div className={styles.infoLearnStack}>
                    <InfoPanel selection={selection} model={model} locale={locale} onPick={onReveal} onOpenCode={onOpenCode} />
                    <CardsLearnPanel
                        model={model}
                        locale={locale}
                        tourActive={tourActive}
                        tourIndex={tourIndex}
                        onStartTour={onStartTour}
                        onTourStep={onTourStep}
                        onTourPrevious={onTourPrevious}
                        onTourNext={onTourNext}
                        onTourEnd={onTourEnd}
                    />
                </div>
            ) : selection ? (
                <InfoPanel selection={selection} model={model} locale={locale} onPick={onReveal} onOpenCode={onOpenCode} />
            ) : personaMode === 'learn' ? (
                <CardsLearnPanel
                    model={model}
                    locale={locale}
                    tourActive={tourActive}
                    tourIndex={tourIndex}
                    onStartTour={onStartTour}
                    onTourStep={onTourStep}
                    onTourPrevious={onTourPrevious}
                    onTourNext={onTourNext}
                    onTourEnd={onTourEnd}
                />
            ) : personaMode === 'deepDive' ? (
                <CardsDeepDivePanel
                    model={model}
                    locale={locale}
                    onReveal={onReveal}
                    onOpenPathFinder={onOpenPathFinder}
                    onOpenFilters={onOpenFilters}
                />
            ) : (
                <ProjectOverviewPanel
                    model={model}
                    locale={locale}
                    activeLayerId={activeLayerId}
                    tourActive={tourActive}
                    tourIndex={tourIndex}
                    onStartTour={onStartTour}
                    onTourStep={onTourStep}
                    onReveal={onReveal}
                />
            )}
        </aside>
    )
}
