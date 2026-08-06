import { useCallback, useState } from 'react'

import styles from '../cards.module.css'
import type { CardsGraphModel, CardsSelection } from '../lib/cardsModel'
import type { CardsKnowledgeGraph, CardsKnowledgeNode } from '../lib/cardsKnowledgeGraph'
import type { CardsDomainFlowNode, CardsDomainGraph } from '../lib/cardsDomainGraph'
import type { CardsDiffOverlay } from '../lib/cardsDiffOverlay'
import type { CardsNavigationContext } from '../lib/cardsNavigationHistory'
import type { CardsTourReference, CardsTourStep } from '../lib/cardsTour'
import type { CardsLocale } from '../lib/locales'
import type { CardsTrailItem } from './hooks/useCardsReadingTrail'
import type { CardsPersonaMode } from './hooks/useCardsPersonaMode'
import { CardsNavigationHistoryStrip } from './CardsNavigationHistoryStrip'
import { CardsDeepDivePanel } from './panels/CardsDeepDivePanel'
import { CardsDomainInfoPanel } from './panels/CardsDomainInfoPanel'
import { FilesPanel } from './panels/CardsFilesPanel'
import { InfoPanel } from './panels/CardsSelectionInfoPanel'
import { CardsKnowledgeInfoPanel } from './panels/CardsKnowledgeInfoPanel'
import { CardsLearnPanel } from './panels/CardsLearnPanel'
import { ProjectOverviewPanel } from './panels/CardsProjectOverviewPanel'
import { CardsReadingTrailPanel } from './panels/CardsReadingTrailPanel'

export type CardsSidebarTab = 'info' | 'files' | 'trail'

export function CardsSidebar({
    model,
    locale,
    selection,
    knowledgeSelection,
    knowledgeGraph,
    domainSelection,
    domainGraph,
    tourSteps,
    activeLayerId,
    navigationContext,
    navigationHistory,
    diffOverlay,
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
    onTourReveal,
    onKnowledgeReveal,
    onDomainReveal,
    onOpenCode,
    onOpenPathFinder,
    onOpenFilters,
    focusedNodeId,
    onToggleFocus,
    onClearTrail,
    activeTab,
    onActiveTabChange,
    showTabs = true,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    selection: CardsSelection | null
    knowledgeSelection?: CardsKnowledgeNode | null
    knowledgeGraph?: CardsKnowledgeGraph | null
    domainSelection?: CardsDomainFlowNode | null
    domainGraph?: CardsDomainGraph | null
    tourSteps: CardsTourStep[]
    activeLayerId: string | null
    navigationContext: CardsNavigationContext
    navigationHistory: CardsNavigationContext[]
    diffOverlay: CardsDiffOverlay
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
    onTourReveal?: (reference: CardsTourReference) => void
    onKnowledgeReveal?: (nodeId: string) => void
    onDomainReveal?: (nodeId: string) => void
    onOpenCode: (selection: CardsSelection) => void
    onOpenPathFinder: () => void
    onOpenFilters: () => void
    focusedNodeId: string | null
    onToggleFocus: (nodeId: string) => void
    onClearTrail: () => void
    activeTab?: CardsSidebarTab
    onActiveTabChange?: (tab: CardsSidebarTab) => void
    showTabs?: boolean
}) {
    const [uncontrolledActiveTab, setUncontrolledActiveTab] = useState<CardsSidebarTab>('info')
    const currentTab = activeTab ?? uncontrolledActiveTab
    const setCurrentTab = useCallback((tab: CardsSidebarTab) => {
        if (activeTab === undefined) setUncontrolledActiveTab(tab)
        onActiveTabChange?.(tab)
    }, [activeTab, onActiveTabChange])
    const revealFromFiles = useCallback((nodeId: string) => {
        onReveal(nodeId)
        setCurrentTab('info')
    }, [onReveal, setCurrentTab])
    const openCodeFromFiles = useCallback((selection: CardsSelection) => {
        onOpenCode(selection)
        setCurrentTab('info')
    }, [onOpenCode, setCurrentTab])
    const revealFromTrail = useCallback((nodeId: string) => {
        onReveal(nodeId)
        setCurrentTab('info')
    }, [onReveal, setCurrentTab])
    const revealFromTour = useCallback((reference: CardsTourReference) => {
        if (onTourReveal) {
            onTourReveal(reference)
            return
        }
        onReveal(reference.nodeId)
    }, [onReveal, onTourReveal])

    return (
        <aside className={styles.sidebar}>
            <div className={styles.sidebarHeader} data-testid="ua-cards-sidebar-header">
                {showTabs && (
                    <div className={styles.sidebarTabs} role="tablist" aria-label="Cards sidebar">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={currentTab === 'info'}
                            className={currentTab === 'info' ? styles.tabActive : undefined}
                            onClick={() => setCurrentTab('info')}
                            data-testid="ua-cards-sidebar-tab-info"
                        >
                            {locale.tabs.info}
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={currentTab === 'files'}
                            className={currentTab === 'files' ? styles.tabActive : undefined}
                            onClick={() => setCurrentTab('files')}
                            data-testid="ua-cards-sidebar-tab-files"
                        >
                            {locale.tabs.files}
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={currentTab === 'trail'}
                            className={currentTab === 'trail' ? styles.tabActive : undefined}
                            onClick={() => setCurrentTab('trail')}
                            data-testid="ua-cards-sidebar-tab-trail"
                        >
                            {locale.tabs.trail}
                        </button>
                    </div>
                )}
                {currentTab === 'info' && (
                    <CardsNavigationHistoryStrip
                        model={model}
                        locale={locale}
                        history={navigationHistory}
                        current={navigationContext}
                        onBack={onHistoryBack}
                        onPick={onHistoryPick}
                    />
                )}
            </div>
            <div className={styles.sidebarBody} data-testid="ua-cards-sidebar-body">
                {currentTab === 'files' ? (
                    <FilesPanel model={model} locale={locale} activeSelection={selection} onReveal={revealFromFiles} onOpenCode={openCodeFromFiles} />
                ) : currentTab === 'trail' ? (
                    <CardsReadingTrailPanel items={trailItems} locale={locale} onPick={revealFromTrail} onClear={onClearTrail} />
                ) : domainSelection && domainGraph && personaMode === 'learn' ? (
                    <div className={styles.infoLearnStack}>
                        <CardsDomainInfoPanel node={domainSelection} graph={domainGraph} locale={locale} onReveal={onDomainReveal ?? onReveal} />
                        <CardsLearnPanel
                            model={model}
                            locale={locale}
                            tourSteps={tourSteps}
                            tourActive={tourActive}
                            tourIndex={tourIndex}
                            onStartTour={onStartTour}
                            onTourStep={onTourStep}
                            onTourPrevious={onTourPrevious}
                            onTourNext={onTourNext}
                            onTourEnd={onTourEnd}
                            onReveal={revealFromTour}
                        />
                    </div>
                ) : selection && personaMode === 'learn' ? (
                    <div className={styles.infoLearnStack}>
                        <InfoPanel
                            selection={selection}
                            model={model}
                            locale={locale}
                            focusedNodeId={focusedNodeId}
                            onPick={onReveal}
                            onOpenCode={onOpenCode}
                            onToggleFocus={onToggleFocus}
                        />
                        <CardsLearnPanel
                            model={model}
                            locale={locale}
                            tourSteps={tourSteps}
                            tourActive={tourActive}
                            tourIndex={tourIndex}
                            onStartTour={onStartTour}
                            onTourStep={onTourStep}
                            onTourPrevious={onTourPrevious}
                            onTourNext={onTourNext}
                            onTourEnd={onTourEnd}
                            onReveal={revealFromTour}
                        />
                    </div>
                ) : knowledgeSelection && personaMode === 'learn' ? (
                    <div className={styles.infoLearnStack}>
                        <CardsKnowledgeInfoPanel node={knowledgeSelection} graph={knowledgeGraph} locale={locale} onReveal={onKnowledgeReveal ?? onReveal} />
                        <CardsLearnPanel
                            model={model}
                            locale={locale}
                            tourSteps={tourSteps}
                            tourActive={tourActive}
                            tourIndex={tourIndex}
                            onStartTour={onStartTour}
                            onTourStep={onTourStep}
                            onTourPrevious={onTourPrevious}
                            onTourNext={onTourNext}
                            onTourEnd={onTourEnd}
                            onReveal={revealFromTour}
                        />
                    </div>
                ) : domainSelection && domainGraph ? (
                    <CardsDomainInfoPanel node={domainSelection} graph={domainGraph} locale={locale} onReveal={onDomainReveal ?? onReveal} />
                ) : selection ? (
                    <InfoPanel
                        selection={selection}
                        model={model}
                        locale={locale}
                        focusedNodeId={focusedNodeId}
                        onPick={onReveal}
                        onOpenCode={onOpenCode}
                        onToggleFocus={onToggleFocus}
                    />
                ) : knowledgeSelection ? (
                    <CardsKnowledgeInfoPanel node={knowledgeSelection} graph={knowledgeGraph} locale={locale} onReveal={onKnowledgeReveal ?? onReveal} />
                ) : personaMode === 'learn' ? (
                    <CardsLearnPanel
                        model={model}
                        locale={locale}
                        tourSteps={tourSteps}
                        tourActive={tourActive}
                        tourIndex={tourIndex}
                        onStartTour={onStartTour}
                        onTourStep={onTourStep}
                        onTourPrevious={onTourPrevious}
                        onTourNext={onTourNext}
                        onTourEnd={onTourEnd}
                        onReveal={revealFromTour}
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
                        diffOverlay={diffOverlay}
                        activeLayerId={activeLayerId}
                        tourActive={tourActive}
                        tourIndex={tourIndex}
                        tourSteps={tourSteps}
                        onStartTour={onStartTour}
                        onTourStep={onTourStep}
                        onReveal={onReveal}
                    />
                )}
            </div>
        </aside>
    )
}
