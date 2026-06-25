import { useCallback, useEffect, useRef } from 'react'
import { Filter } from 'lucide-react'

import styles from '../cards.module.css'
import type { CardsGraphModel, CardsNodeKind } from '../lib/cardsModel'
import {
    buildCardsFilterSummary,
    enableAllCardsFilterGroup,
    isCardsFilterGroupFullyEnabled,
    type CardsFilterGroupKey,
} from '../lib/cardsFilterSummary'
import type { CardsLocale } from '../lib/locales'
import type { CardsComplexity, CardsEdgeCategory, CardsFilterState } from '../lib/cardsViewTypes'

export function CardsFilterPanel({
    model,
    locale,
    filters,
    availableEdgeCategories,
    open,
    active,
    onOpenChange,
    onUpdate,
    onReset,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    filters: CardsFilterState
    availableEdgeCategories: CardsEdgeCategory[]
    open: boolean
    active: boolean
    onOpenChange: (open: boolean) => void
    onUpdate: (next: (current: CardsFilterState) => CardsFilterState) => void
    onReset: () => void
}) {
    const panelRef = useRef<HTMLDivElement | null>(null)
    const summary = buildCardsFilterSummary(filters, model, locale)

    useEffect(() => {
        if (!open) return
        const onMouseDown = (event: MouseEvent) => {
            if (!panelRef.current?.contains(event.target as globalThis.Node)) onOpenChange(false)
        }
        document.addEventListener('mousedown', onMouseDown)
        return () => document.removeEventListener('mousedown', onMouseDown)
    }, [onOpenChange, open])

    const toggleNodeKind = useCallback((kind: CardsNodeKind) => {
        onUpdate((current) => ({
            ...current,
            nodeKinds: { ...current.nodeKinds, [kind]: !current.nodeKinds[kind] },
        }))
    }, [onUpdate])

    const toggleComplexity = useCallback((complexity: CardsComplexity) => {
        onUpdate((current) => ({
            ...current,
            complexities: { ...current.complexities, [complexity]: !current.complexities[complexity] },
        }))
    }, [onUpdate])

    const toggleLayer = useCallback((layerId: string) => {
        onUpdate((current) => {
            const nextLayerIds = new Set(current.layerIds)
            if (nextLayerIds.has(layerId)) nextLayerIds.delete(layerId)
            else nextLayerIds.add(layerId)
            return { ...current, layerIds: nextLayerIds }
        })
    }, [onUpdate])

    const toggleEdgeCategory = useCallback((edgeCategory: CardsEdgeCategory) => {
        onUpdate((current) => ({
            ...current,
            edgeCategories: { ...current.edgeCategories, [edgeCategory]: !current.edgeCategories[edgeCategory] },
        }))
    }, [onUpdate])

    const enableGroup = useCallback((group: CardsFilterGroupKey) => {
        onUpdate((current) => enableAllCardsFilterGroup(current, group))
    }, [onUpdate])

    const renderSectionHeader = (group: CardsFilterGroupKey, title: string, hint?: string) => (
        <div className={styles.filterSectionHeader}>
            <div>
                <h3>{title}</h3>
                {hint ? <p>{hint}</p> : null}
            </div>
            <button
                type="button"
                className={styles.filterQuickAction}
                onClick={() => enableGroup(group)}
                disabled={isCardsFilterGroupFullyEnabled(filters, model, group)}
            >
                {locale.filterPanel.selectAll}
            </button>
        </div>
    )

    return (
        <div className={styles.filterPanelRoot} ref={panelRef}>
            <button
                type="button"
                className={`${styles.headerButton} ${active ? styles.headerButtonActive : ''}`}
                onClick={() => onOpenChange(!open)}
                title={locale.filterPanel.title}
                data-testid="ua-cards-filter-button"
            >
                <Filter />
                {locale.common.filter}
            </button>
            {open && (
                <div className={styles.filterPanel} data-testid="ua-cards-filter-panel">
                    <div className={styles.filterSummary} data-testid="ua-cards-filter-summary">
                        <strong>{locale.filterPanel.summaryTitle}</strong>
                        <span>{summary.label}</span>
                    </div>
                    <div className={styles.filterPanelSection}>
                        {renderSectionHeader('nodeKinds', locale.filterPanel.nodeTypes)}
                        <div className={styles.filterOptionList}>
                            {(Object.keys(filters.nodeKinds) as CardsNodeKind[]).map((kind) => (
                                <label key={kind} className={styles.filterOption}>
                                    <input
                                        type="checkbox"
                                        checked={filters.nodeKinds[kind]}
                                        onChange={() => toggleNodeKind(kind)}
                                    />
                                    <span className={styles.filterDot} data-kind={kind} />
                                    <em>{locale.filters[kind]}</em>
                                </label>
                            ))}
                        </div>
                    </div>

                    <div className={styles.filterPanelSection}>
                        {renderSectionHeader('complexities', locale.filterPanel.complexity)}
                        <div className={styles.filterOptionList}>
                            {(Object.keys(filters.complexities) as CardsComplexity[]).map((complexity) => (
                                <label key={complexity} className={styles.filterOption}>
                                    <input
                                        type="checkbox"
                                        checked={filters.complexities[complexity]}
                                        onChange={() => toggleComplexity(complexity)}
                                    />
                                    <span className={styles.complexityDot} data-complexity={complexity} />
                                    <em>{locale.complexities[complexity]}</em>
                                </label>
                            ))}
                        </div>
                    </div>

                    <div className={styles.filterPanelSection}>
                        {renderSectionHeader('layers', locale.filterPanel.layers, locale.filterPanel.layersHint)}
                        <div className={styles.filterOptionList}>
                            {model.layers.map((layer) => (
                                <label key={layer.id} className={styles.filterOption}>
                                    <input
                                        type="checkbox"
                                        checked={filters.layerIds.has(layer.id)}
                                        onChange={() => toggleLayer(layer.id)}
                                    />
                                    <span className={styles.filterSwatch} style={{ background: layer.color }} />
                                    <em title={layer.title}>{layer.title}</em>
                                </label>
                            ))}
                        </div>
                    </div>

                    <div className={styles.filterPanelSection}>
                        {renderSectionHeader('edgeCategories', locale.filterPanel.edgeCategories)}
                        <div className={styles.filterOptionList}>
                            {availableEdgeCategories.map((edgeCategory) => (
                                <label key={edgeCategory} className={styles.filterOption}>
                                    <input
                                        type="checkbox"
                                        checked={filters.edgeCategories[edgeCategory]}
                                        onChange={() => toggleEdgeCategory(edgeCategory)}
                                        data-testid={`ua-cards-edge-category-${edgeCategory}`}
                                    />
                                    <span className={styles.edgeTypePill} data-edge-category={edgeCategory}>
                                        {locale.edgeCategories[edgeCategory]}
                                    </span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {active && (
                        <button type="button" className={styles.filterResetButton} onClick={onReset}>
                            {locale.common.resetAll}
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}
