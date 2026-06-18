import { useCallback, useState } from 'react'

import styles from '../cards.module.css'
import type { CardsGraphModel, CardsSelection } from '../lib/cardsModel'
import type { CardsLocale } from '../lib/locales'
import { FilesPanel } from './panels/CardsFilesPanel'
import { InfoPanel } from './panels/CardsSelectionInfoPanel'
import { ProjectOverviewPanel } from './panels/CardsProjectOverviewPanel'

type CardsSidebarTab = 'info' | 'files'

export function CardsSidebar({
    model,
    locale,
    selection,
    activeLayerId,
    tourActive,
    tourIndex,
    onStartTour,
    onTourStep,
    onReveal,
    onOpenCode,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    selection: CardsSelection | null
    activeLayerId: string | null
    tourActive: boolean
    tourIndex: number
    onStartTour: () => void
    onTourStep: (index: number) => void
    onReveal: (nodeId: string) => void
    onOpenCode: (selection: CardsSelection) => void
}) {
    const [activeTab, setActiveTab] = useState<CardsSidebarTab>('info')
    const revealFromFiles = useCallback((nodeId: string) => {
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
            </div>
            {activeTab === 'files' ? (
                <FilesPanel model={model} locale={locale} onPick={revealFromFiles} />
            ) : selection ? (
                <InfoPanel selection={selection} model={model} locale={locale} onPick={onReveal} onOpenCode={onOpenCode} />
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
