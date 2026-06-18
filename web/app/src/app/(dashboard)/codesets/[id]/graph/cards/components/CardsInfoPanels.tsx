import type { ReactNode } from 'react'
import { Box, Braces, Code2, FileCode2, Filter, Sparkles } from 'lucide-react'

import styles from '../cards.module.css'
import {
    packageCohesion,
    type CardsGraphModel,
    type CardsRelation,
    type CardsSelection,
} from '../lib/cardsModel'
import type { CardsLocale } from '../lib/locales'
import { selectionLabel } from '../lib/cardsVisibleGraph'
import { normalizeSourcePath } from '../lib/cardsViewUtils'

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

export function InfoPanel({
    selection,
    model,
    locale,
    onPick,
    onOpenCode,
}: {
    selection: CardsSelection | null
    model: CardsGraphModel
    locale: CardsLocale
    onPick: (nodeId: string) => void
    onOpenCode: (selection: CardsSelection) => void
}) {
    if (!selection) {
        return (
            <div className={styles.emptyPanel}>
                <Filter />
                <h2>{locale.common.noSelection}</h2>
                <p>{locale.common.noSelectionHint}</p>
                <MetricGrid
                    items={[
                        [locale.panel.fileCount, model.stats.files],
                        [locale.panel.symbolCount, `${model.stats.renderedSymbols}/${model.stats.symbols}`],
                        [locale.panel.relations, model.stats.renderedRelations],
                    ]}
                />
            </div>
        )
    }
    if (selection.kind === 'layer') {
        const layer = selection.layer
        return (
            <div className={styles.panelBody}>
                <PanelTitle eyebrow={locale.nodeKinds.layer} title={layer.title} />
                <MetricGrid
                    items={[
                        [locale.common.packages, layer.packageCount],
                        [locale.panel.fileCount, layer.fileCount],
                        [locale.panel.symbolCount, layer.symbolCount],
                    ]}
                />
                <SectionTitle>{locale.common.packages}</SectionTitle>
                <div className={styles.list}>
                    {layer.packages.slice(0, 80).map((pkg) => (
                        <button key={pkg.id} className={styles.listItem} onClick={() => onPick(pkg.nodeId)}>
                            <span className={styles.swatch} style={{ background: pkg.color }} />
                            <span className={styles.listMain}>{pkg.title}</span>
                            <span className={styles.listMeta}>{pkg.files.length}</span>
                        </button>
                    ))}
                </div>
            </div>
        )
    }
    if (selection.kind === 'package') {
        const pkg = selection.pkg
        return (
            <div className={styles.panelBody}>
                <PanelTitle eyebrow={locale.nodeKinds.package} title={pkg.title} />
                <MetricGrid
                    items={[
                        [locale.panel.packageCohesion, `${packageCohesion(pkg.spread)}%`],
                        [locale.panel.fileCount, pkg.files.length],
                        [locale.panel.symbolCount, pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)],
                        [locale.panel.islandCount, pkg.islandCount],
                        [locale.panel.spread, `${Math.round(pkg.spread * 100)}%`],
                    ]}
                />
                <SectionTitle>{locale.panel.files}</SectionTitle>
                <div className={styles.list}>
                    {pkg.files.slice(0, 80).map((file) => (
                        <button key={file.id} className={styles.listItem} onClick={() => onPick(file.nodeId)}>
                            <span className={styles.swatch} style={{ background: file.color }} />
                            <span className={styles.listMain}>{normalizeSourcePath(file.id)}</span>
                            <span className={styles.listMeta}>{file.symbolCount}</span>
                        </button>
                    ))}
                </div>
            </div>
        )
    }
    if (selection.kind === 'file') {
        const file = selection.file
        return (
            <div className={styles.panelBody}>
                <PanelTitle eyebrow={locale.nodeKinds.file} title={file.name} subtitle={normalizeSourcePath(file.id)} />
                <MetricGrid
                    items={[
                        [locale.panel.symbolCount, file.symbolCount],
                        [locale.panel.rendered, file.renderedSymbolCount],
                        [locale.panel.aggregated, file.hiddenSymbolCount],
                        [locale.panel.loc, file.loc],
                    ]}
                />
                <button type="button" className={styles.panelActionButton} onClick={() => onOpenCode(selection)}>
                    <Code2 />
                    {locale.common.openCode}
                </button>
                <SectionTitle>{locale.panel.symbols}</SectionTitle>
                <div className={styles.list}>
                    {file.symbols.slice(0, 100).map((symbol) => (
                        <button key={symbol.id} className={styles.listItem} onClick={() => onPick(symbol.rendered ? symbol.nodeId : file.nodeId)}>
                            <span className={styles.kindPill}>{symbol.kind}</span>
                            <span className={styles.listMain}>{symbol.name}</span>
                            <span className={styles.listMeta}>{symbol.degree}</span>
                        </button>
                    ))}
                </div>
            </div>
        )
    }
    if (selection.kind !== 'symbol') return null
    const symbol = selection.symbol
    return (
        <div className={styles.panelBody}>
            <PanelTitle eyebrow={symbol.kind} title={symbol.name} subtitle={normalizeSourcePath(symbol.fileId)} />
            <MetricGrid
                items={[
                    [locale.panel.degree, symbol.degree],
                    [locale.panel.loc, symbol.loc],
                    [locale.panel.incoming, symbol.incoming.length],
                    [locale.panel.outgoing, symbol.outgoing.length],
                ]}
            />
            <button type="button" className={styles.panelActionButton} onClick={() => onOpenCode(selection)}>
                <Code2 />
                {locale.common.openCode}
            </button>
            <RelationList title={locale.panel.outgoing} relations={symbol.outgoing} locale={locale} onPick={onPick} />
            <RelationList title={locale.panel.incoming} relations={symbol.incoming} locale={locale} onPick={onPick} incoming />
        </div>
    )
}

export function FilesPanel({ model, locale, onPick }: { model: CardsGraphModel; locale: CardsLocale; onPick: (nodeId: string) => void }) {
    return (
        <div className={styles.panelBody}>
            <PanelTitle eyebrow={locale.tabs.files} title={`${model.files.length} ${locale.common.files}`} />
            <div className={styles.list}>
                {model.files.map((file) => (
                    <button key={file.id} className={styles.listItem} onClick={() => onPick(file.nodeId)}>
                        <span className={styles.swatch} style={{ background: file.color }} />
                        <span className={styles.listMain}>{normalizeSourcePath(file.id)}</span>
                        <span className={styles.listMeta}>{file.symbolCount}</span>
                    </button>
                ))}
            </div>
        </div>
    )
}

function RelationList({
    title,
    relations,
    locale,
    onPick,
    incoming,
}: {
    title: string
    relations: CardsRelation[]
    locale: CardsLocale
    onPick: (nodeId: string) => void
    incoming?: boolean
}) {
    if (relations.length === 0) return null
    return (
        <>
            <SectionTitle>{title}</SectionTitle>
            <div className={styles.list}>
                {relations.slice(0, 80).map((relation) => {
                    const nodeId = incoming ? relation.sourceNodeId : relation.targetNodeId
                    return (
                        <button key={relation.id} className={styles.listItem} onClick={() => onPick(nodeId)}>
                            <span className={styles.kindPill}>{relation.relType}</span>
                            <span className={styles.listMain}>{incoming ? relation.source : relation.target}</span>
                            <span className={styles.listMeta}>{relation.aggregated ? locale.panel.aggregated : relation.scope}</span>
                        </button>
                    )
                })}
            </div>
        </>
    )
}

export function PanelTitle({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle?: string }) {
    return (
        <div className={styles.panelTitle}>
            <div className={styles.eyebrow}>{eyebrow}</div>
            <h2 title={title}>{title}</h2>
            {subtitle && <p title={subtitle}>{subtitle}</p>}
        </div>
    )
}

export function SectionTitle({ children }: { children: ReactNode }) {
    return <div className={styles.sectionTitle}>{children}</div>
}

export function MetricGrid({ items }: { items: Array<[string, string | number]> }) {
    return (
        <div className={styles.metricGrid}>
            {items.map(([label, value]) => (
                <div key={label} className={styles.metric}>
                    <div>{value}</div>
                    <span>{label}</span>
                </div>
            ))}
        </div>
    )
}
