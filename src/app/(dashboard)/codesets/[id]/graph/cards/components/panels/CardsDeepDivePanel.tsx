import { Activity, Route, SlidersHorizontal } from 'lucide-react'

import styles from '../../cards.module.css'
import type { CardsGraphModel, CardsSelection } from '../../lib/cardsModel'
import type { CardsLocale } from '../../lib/locales'
import { selectionLabel } from '../../lib/cardsVisibleGraph'
import { MetricGrid, PanelTitle, SectionTitle } from './CardsPanelPrimitives'

export function CardsDeepDivePanel({
    model,
    locale,
    onReveal,
    onOpenPathFinder,
    onOpenFilters,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    onReveal: (nodeId: string) => void
    onOpenPathFinder: () => void
    onOpenFilters: () => void
}) {
    const totalNodes = model.stats.packages + model.stats.files + model.stats.renderedSymbols
    const avgConnections = totalNodes > 0 ? ((model.stats.renderedRelations * 2) / totalNodes).toFixed(1) : '0'
    const topConnected = Array.from(model.neighborsByNode.entries())
        .sort((a, b) => b[1].size - a[1].size)
        .slice(0, 8)
        .map(([nodeId, neighbors]) => ({ nodeId, count: neighbors.size, selection: model.nodeToSelection.get(nodeId) }))
        .filter((item): item is { nodeId: string; count: number; selection: CardsSelection } => !!item.selection)

    return (
        <div className={styles.deepDivePanel} data-testid="ua-cards-deep-dive-panel">
            <PanelTitle eyebrow={locale.common.deepDive} title={locale.deepDivePanel.title} subtitle={locale.deepDivePanel.subtitle} />
            <MetricGrid
                items={[
                    [locale.common.nodes, totalNodes],
                    [locale.common.edges, model.stats.renderedRelations],
                    [locale.common.avgConnections, avgConnections],
                    [locale.common.layers, model.layers.length],
                ]}
            />

            <div className={styles.deepDiveActions}>
                <button type="button" onClick={onOpenPathFinder} data-testid="ua-cards-deep-path">
                    <Route />
                    <span>{locale.deepDivePanel.pathAction}</span>
                </button>
                <button type="button" onClick={onOpenFilters} data-testid="ua-cards-deep-filter">
                    <SlidersHorizontal />
                    <span>{locale.deepDivePanel.filterAction}</span>
                </button>
            </div>

            <SectionTitle>{locale.common.topConnected}</SectionTitle>
            <div className={styles.list}>
                {topConnected.map((item, index) => (
                    <button key={item.nodeId} type="button" className={styles.listItem} onClick={() => onReveal(item.nodeId)}>
                        <span className={styles.rankBadge}>{index + 1}</span>
                        <span className={styles.listMain}>{selectionLabel(item.selection)}</span>
                        <span className={styles.listMeta}>
                            <Activity />
                            {item.count}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    )
}
