import { Box, Braces, FileCode2, Sparkles } from 'lucide-react'

import styles from '../../cards.module.css'
import type { CardsGraphModel, CardsSelection } from '../../lib/cardsModel'
import type { CardsLocale } from '../../lib/locales'
import { selectionLabel } from '../../lib/cardsVisibleGraph'
import { MetricGrid, SectionTitle } from './CardsPanelPrimitives'

export function ProjectOverviewPanel({
    model,
    locale,
    activeLayerId,
    tourActive,
    tourIndex,
    onStartTour,
    onTourStep,
    onReveal,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    activeLayerId: string | null
    tourActive: boolean
    tourIndex: number
    onStartTour: () => void
    onTourStep: (index: number) => void
    onReveal: (nodeId: string) => void
}) {
    const totalNodes = model.stats.packages + model.stats.files + model.stats.renderedSymbols
    const avgConnections = totalNodes > 0 ? ((model.stats.renderedRelations * 2) / totalNodes).toFixed(1) : '0'
    const typeRows = [
        { label: locale.nodeKinds.package, count: model.stats.packages, color: '#d4a574', icon: Box },
        { label: locale.nodeKinds.file, count: model.stats.files, color: '#4a7c9b', icon: FileCode2 },
        { label: locale.nodeKinds.symbol, count: model.stats.renderedSymbols, color: '#5a9e6f', icon: Braces },
    ]
    const topConnected = Array.from(model.neighborsByNode.entries())
        .sort((a, b) => b[1].size - a[1].size)
        .slice(0, 5)
        .map(([nodeId, neighbors]) => ({ nodeId, count: neighbors.size, selection: model.nodeToSelection.get(nodeId) }))
        .filter((item): item is { nodeId: string; count: number; selection: CardsSelection } => !!item.selection)

    return (
        <div className={styles.projectOverview}>
            <h2>{locale.common.appName}</h2>
            <p>
                {model.stats.packages} {locale.common.packages}{locale.common.listSeparator}
                {model.stats.files} {locale.common.files}{locale.common.listSeparator}
                {model.stats.symbols} {locale.common.symbols}{locale.common.sentenceEnd}
            </p>
            <MetricGrid
                items={[
                    [locale.common.nodes, totalNodes],
                    [locale.common.edges, model.stats.renderedRelations],
                    [locale.common.layers, model.layers.length],
                    [locale.common.types, 3],
                ]}
            />

            <div className={styles.overviewCard}>
                <div className={styles.overviewCardHeader}>
                    <Sparkles />
                    <span>{locale.common.projectTour}</span>
                </div>
                <p>{model.layers.length} {locale.common.stepsGuidedWalkthrough}</p>
                <button type="button" className={styles.tourButton} onClick={onStartTour}>
                    {locale.common.startGuidedTour}
                </button>
                <div className={styles.tourList}>
                    {model.layers.map((layer, index) => (
                        <button
                            key={layer.id}
                            type="button"
                            className={(tourActive && tourIndex === index) || activeLayerId === layer.id ? styles.tourStepActive : styles.tourStep}
                            onClick={() => onTourStep(index)}
                        >
                            <span>{index + 1}</span>
                            <strong>{layer.title}</strong>
                            <em>{layer.fileCount} {locale.common.files}</em>
                        </button>
                    ))}
                </div>
            </div>

            <SectionTitle>{locale.common.nodeTypeDistribution}</SectionTitle>
            <div className={styles.typeBreakdown}>
                {typeRows.map((row) => {
                    const Icon = row.icon
                    return (
                        <div key={row.label} className={styles.typeRow}>
                            <Icon />
                            <span className={styles.typeDot} style={{ background: row.color }} />
                            <span>{row.label}</span>
                            <strong>{row.count}</strong>
                            <div className={styles.progressTrack}>
                                <div style={{ width: `${totalNodes > 0 ? Math.max(2, (row.count / totalNodes) * 100) : 0}%`, background: row.color }} />
                            </div>
                        </div>
                    )
                })}
            </div>

            <SectionTitle>{locale.common.layerDistribution}</SectionTitle>
            <div className={styles.list}>
                {model.layers.map((layer) => (
                    <button key={layer.id} type="button" className={styles.listItem} onClick={() => onReveal(layer.nodeId)}>
                        <span className={styles.swatch} style={{ background: layer.color }} />
                        <span className={styles.listMain}>{layer.title}</span>
                        <span className={styles.listMeta}>{layer.fileCount}</span>
                    </button>
                ))}
            </div>

            <SectionTitle>{locale.common.topConnected}</SectionTitle>
            <div className={styles.list}>
                {topConnected.map((item, index) => (
                    <button key={item.nodeId} type="button" className={styles.listItem} onClick={() => onReveal(item.nodeId)}>
                        <span className={styles.rankBadge}>{index + 1}</span>
                        <span className={styles.listMain}>{selectionLabel(item.selection)}</span>
                        <span className={styles.listMeta}>{item.count}</span>
                    </button>
                ))}
            </div>

            <div className={styles.avgCard}>
                <span>{locale.common.avgConnections}</span>
                <strong>{avgConnections}</strong>
            </div>
        </div>
    )
}
