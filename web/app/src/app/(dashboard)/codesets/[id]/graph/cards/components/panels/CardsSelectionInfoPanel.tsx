import { Code2, Filter } from 'lucide-react'

import styles from '../../cards.module.css'
import {
    packageCohesion,
    type CardsGraphModel,
    type CardsRelation,
    type CardsSelection,
} from '../../lib/cardsModel'
import type { CardsLocale } from '../../lib/locales'
import { normalizeSourcePath } from '../../lib/cardsViewUtils'
import { CardsRelationshipPanel } from './CardsRelationshipPanel'
import { MetricGrid, PanelTitle, SectionTitle } from './CardsPanelPrimitives'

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
                <CardsRelationshipPanel selection={selection} model={model} locale={locale} onPick={onPick} />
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
                <CardsRelationshipPanel selection={selection} model={model} locale={locale} onPick={onPick} />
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
                <CardsRelationshipPanel selection={selection} model={model} locale={locale} onPick={onPick} />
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
            <CardsRelationshipPanel selection={selection} model={model} locale={locale} onPick={onPick} />
            <RelationList title={locale.panel.outgoing} relations={symbol.outgoing} locale={locale} onPick={onPick} />
            <RelationList title={locale.panel.incoming} relations={symbol.incoming} locale={locale} onPick={onPick} incoming />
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
