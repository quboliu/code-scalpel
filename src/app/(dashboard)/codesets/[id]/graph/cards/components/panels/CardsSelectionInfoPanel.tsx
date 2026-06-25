import { useEffect, useState } from 'react'
import { Check, Clipboard, Code2, Crosshair, FileCode2, Filter } from 'lucide-react'

import styles from '../../cards.module.css'
import {
    packageCohesion,
    type CardsGraphModel,
    type CardsRelation,
    type CardsSelection,
    type CardsSymbol,
} from '../../lib/cardsModel'
import type { CardsLocale } from '../../lib/locales'
import { normalizeSourcePath } from '../../lib/cardsViewUtils'
import { cardsComplexityForSelection } from '../../lib/cardsVisibleGraph'
import type { CardsComplexity } from '../../lib/cardsViewTypes'
import { copyTextToClipboard } from '../../lib/cardsClipboard'
import { buildCardsExplainPrompt } from '../../lib/cardsExplainContext'
import { cardsIdentityAccent } from '../../lib/cardsNodeColors'
import { CardsRelationshipPanel } from './CardsRelationshipPanel'
import { MetricGrid, SectionTitle } from './CardsPanelPrimitives'

export function InfoPanel({
    selection,
    model,
    locale,
    focusedNodeId = null,
    onPick,
    onOpenCode,
    onToggleFocus = () => undefined,
}: {
    selection: CardsSelection | null
    model: CardsGraphModel
    locale: CardsLocale
    focusedNodeId?: string | null
    onPick: (nodeId: string) => void
    onOpenCode: (selection: CardsSelection) => void
    onToggleFocus?: (nodeId: string) => void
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
            <div className={styles.panelBody} data-testid="ua-cards-info-panel">
                <NodeIdentityCard selection={selection} model={model} locale={locale} focusedNodeId={focusedNodeId} onToggleFocus={onToggleFocus} />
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
            <div className={styles.panelBody} data-testid="ua-cards-info-panel">
                <NodeIdentityCard selection={selection} model={model} locale={locale} focusedNodeId={focusedNodeId} onToggleFocus={onToggleFocus} />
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
                <SectionTitle>{locale.panel.filesInPackage} · {pkg.files.length}</SectionTitle>
                <div className={styles.childNodeList} data-testid="ua-cards-child-nodes">
                    {pkg.files.slice(0, 80).map((file) => (
                        <button key={file.id} className={styles.childNodeRow} onClick={() => onPick(file.nodeId)}>
                            <span className={styles.swatch} style={{ background: file.color }} />
                            <span className={styles.childNodeBody}>
                                <span className={styles.childNodeTitle}>{normalizeSourcePath(file.id)}</span>
                                <span className={styles.childNodeSummary}>
                                    {file.symbolCount} {locale.common.symbols}{locale.common.listSeparator}{file.loc} {locale.panel.loc}
                                </span>
                            </span>
                            <span className={styles.listMeta}>{file.renderedSymbolCount}/{file.symbolCount}</span>
                        </button>
                    ))}
                </div>
            </div>
        )
    }
    if (selection.kind === 'file') {
        const file = selection.file
        return (
            <div className={styles.panelBody} data-testid="ua-cards-info-panel">
                <NodeIdentityCard selection={selection} model={model} locale={locale} focusedNodeId={focusedNodeId} onToggleFocus={onToggleFocus} />
                <MetricGrid
                    items={[
                        [locale.panel.symbolCount, file.symbolCount],
                        [locale.panel.rendered, file.renderedSymbolCount],
                        [locale.panel.aggregated, file.hiddenSymbolCount],
                        [locale.panel.loc, file.loc],
                    ]}
                />
                <SourceLocator selection={selection} locale={locale} onOpenCode={onOpenCode} />
                <CardsRelationshipPanel selection={selection} model={model} locale={locale} onPick={onPick} />
                <SectionTitle>{locale.panel.definedInThisFile} · {file.symbols.length}</SectionTitle>
                <div className={styles.childNodeList} data-testid="ua-cards-child-nodes">
                    {file.symbols.slice(0, 100).map((symbol) => (
                        <button key={symbol.id} className={styles.childNodeRow} onClick={() => onPick(symbol.rendered ? symbol.nodeId : file.nodeId)}>
                            <span className={styles.kindPill}>{symbol.kind}</span>
                            <span className={styles.childNodeBody}>
                                <span className={styles.childNodeTitle}>{symbol.name}</span>
                                <span className={styles.childNodeSummary}>
                                    {symbol.degree} {locale.panel.degree}{locale.common.listSeparator}{symbol.loc} {locale.panel.loc}
                                    {lineRangeText(symbol) ? `${locale.common.listSeparator}${lineRangeText(symbol)}` : ''}
                                </span>
                            </span>
                            <span className={styles.listMeta}>{symbol.degree}</span>
                        </button>
                    ))}
                </div>
            </div>
        )
    }
    const symbol = selection.symbol
    return (
        <div className={styles.panelBody} data-testid="ua-cards-info-panel">
            <NodeIdentityCard selection={selection} model={model} locale={locale} focusedNodeId={focusedNodeId} onToggleFocus={onToggleFocus} />
            <MetricGrid
                items={[
                    [locale.panel.degree, symbol.degree],
                    [locale.panel.loc, symbol.loc],
                    [locale.panel.incoming, symbol.incoming.length],
                    [locale.panel.outgoing, symbol.outgoing.length],
                ]}
            />
            {symbol.languageNotes && (
                <LanguageNotesSection notes={symbol.languageNotes} locale={locale} />
            )}
            {symbol.tags && symbol.tags.length > 0 && (
                <SymbolTagRow tags={symbol.tags} locale={locale} />
            )}
            <SourceLocator selection={selection} locale={locale} onOpenCode={onOpenCode} />
            <CardsRelationshipPanel selection={selection} model={model} locale={locale} onPick={onPick} />
            <RelationList title={locale.panel.outgoing} relations={symbol.outgoing} locale={locale} onPick={onPick} />
            <RelationList title={locale.panel.incoming} relations={symbol.incoming} locale={locale} onPick={onPick} incoming />
        </div>
    )
}

function LanguageNotesSection({ notes, locale }: { notes: string; locale: CardsLocale }) {
    const [expanded, setExpanded] = useState(false)
    return (
        <section className={styles.languageNotesSection} data-testid="ua-cards-language-notes">
            <button
                type="button"
                className={styles.languageNotesToggle}
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                data-testid="ua-cards-language-notes-toggle"
            >
                <span>{locale.panel.languageNotes}</span>
                <span className={styles.languageNotesToggleHint}>
                    {expanded ? locale.common.clickToCollapse : locale.common.clickToExpand}
                </span>
            </button>
            {expanded && (
                <p className={styles.languageNotesContent} data-testid="ua-cards-language-notes-content">
                    {notes}
                </p>
            )}
        </section>
    )
}

function SymbolTagRow({ tags, locale }: { tags: string[]; locale: CardsLocale }) {
    return (
        <>
            <SectionTitle>{locale.panel.tags}</SectionTitle>
            <div className={styles.symbolTagList} data-testid="ua-cards-symbol-tags">
                {tags.slice(0, 20).map((tag) => <span key={tag}>{tag}</span>)}
            </div>
        </>
    )
}

function SourceLocator({
    selection,
    locale,
    onOpenCode,
}: {
    selection: Extract<CardsSelection, { kind: 'file' | 'symbol' }>
    locale: CardsLocale
    onOpenCode: (selection: CardsSelection) => void
}) {
    const fileId = selection.kind === 'file' ? selection.file.id : selection.symbol.fileId
    const path = normalizeSourcePath(fileId)
    const range = selection.kind === 'symbol' ? lineRangeText(selection.symbol) : locale.panel.fullFile
    return (
        <section className={styles.sourceLocator} data-testid="ua-cards-source-locator">
            <div className={styles.sourceLocatorHeader}>
                <FileCode2 />
                <span>{locale.panel.sourceLocation}</span>
                <button type="button" className={styles.sourceLocatorAction} onClick={() => onOpenCode(selection)}>
                    <Code2 />
                    {locale.common.openCode}
                </button>
            </div>
            <code className={styles.sourceLocatorPath} title={path}>{path}</code>
            <div className={styles.sourceLocatorMeta}>
                <span>{range}</span>
            </div>
        </section>
    )
}

function NodeIdentityCard({
    selection,
    model,
    locale,
    focusedNodeId,
    onToggleFocus,
}: {
    selection: CardsSelection
    model: CardsGraphModel
    locale: CardsLocale
    focusedNodeId: string | null
    onToggleFocus: (nodeId: string) => void
}) {
    const identity = identityForSelection(selection, model, locale)
    const focused = focusedNodeId === selection.nodeId
    const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')

    useEffect(() => {
        setCopyState('idle')
    }, [selection.nodeId])

    const copyExplainContext = async () => {
        try {
            await copyTextToClipboard(buildCardsExplainPrompt(model, selection, locale))
            setCopyState('copied')
            window.setTimeout(() => setCopyState('idle'), 1600)
        } catch {
            setCopyState('failed')
            window.setTimeout(() => setCopyState('idle'), 2200)
        }
    }

    const copyLabel = copyState === 'copied'
        ? locale.explainContext.copied
        : copyState === 'failed'
            ? locale.explainContext.copyFailed
            : locale.explainContext.copyPrompt

    return (
        <section className={styles.nodeIdentityCard} data-testid="ua-cards-node-identity">
            <div className={styles.nodeIdentityBadges}>
                <span className={styles.nodeIdentityType} style={{ borderColor: identity.accent, color: identity.accent }}>
                    {identity.typeLabel}
                </span>
                <span className={`${styles.nodeIdentityComplexity} ${styles[identity.complexityClass]}`}>
                    {identity.complexityLabel}
                </span>
            </div>
            <div className={styles.nodeIdentityTitleRow}>
                <h2 title={identity.title}>{identity.title}</h2>
                <div className={styles.nodeIdentityActions}>
                    <button
                        type="button"
                        className={copyState === 'copied' ? styles.nodeIdentityCopyActive : styles.nodeIdentityCopyButton}
                        onClick={copyExplainContext}
                        title={copyLabel}
                        aria-label={copyLabel}
                        data-testid="ua-cards-copy-explain"
                    >
                        {copyState === 'copied' ? <Check /> : <Clipboard />}
                    </button>
                    <button
                        type="button"
                        className={focused ? styles.nodeIdentityFocusActive : styles.nodeIdentityFocusButton}
                        onClick={() => onToggleFocus(selection.nodeId)}
                        data-testid="ua-cards-focus-toggle"
                    >
                        <Crosshair />
                        {focused ? locale.common.unfocus : locale.common.focus}
                    </button>
                </div>
            </div>
            {identity.subtitle ? <p className={styles.nodeIdentitySubtitle} title={identity.subtitle}>{identity.subtitle}</p> : null}
            <p className={styles.nodeIdentitySummary}>{identity.summary}</p>
            {identity.path ? (
                <div className={styles.nodeIdentityPath}>
                    <span>{locale.panel.sourcePath}</span>
                    <code title={identity.path}>{identity.path}</code>
                </div>
            ) : null}
            <div className={styles.nodeIdentityStats}>
                {identity.stats.map((stat) => (
                    <span key={stat.label}>
                        <strong>{stat.value}</strong>
                        {stat.label}
                    </span>
                ))}
            </div>
        </section>
    )
}

function identityForSelection(selection: CardsSelection, model: CardsGraphModel, locale: CardsLocale): {
    typeLabel: string
    complexityLabel: string
    complexityClass: 'nodeIdentityComplexitySimple' | 'nodeIdentityComplexityModerate' | 'nodeIdentityComplexityComplex'
    title: string
    subtitle?: string
    summary: string
    path?: string
    accent: string
    stats: Array<{ label: string; value: string | number }>
} {
    const complexity = cardsComplexityForSelection(selection, selection.nodeId)
    const related = model.neighborsByNode.get(selection.nodeId)?.size ?? 0
    if (selection.kind === 'layer') {
        const layer = selection.layer
        return {
            typeLabel: locale.nodeKinds.layer,
            complexityLabel: complexityText(complexity, locale),
            complexityClass: complexityClass(complexity),
            title: layer.title,
            subtitle: layer.id,
            summary: `${layer.packageCount} ${locale.common.packages}${locale.common.listSeparator}${layer.fileCount} ${locale.common.files}${locale.common.listSeparator}${layer.symbolCount} ${locale.common.symbols}${locale.common.sentenceEnd}`,
            accent: layer.color,
            stats: [
                { label: locale.panel.children, value: layer.packageCount },
                { label: locale.panel.related, value: related },
                { label: locale.panel.fileCount, value: layer.fileCount },
            ],
        }
    }
    if (selection.kind === 'package') {
        const pkg = selection.pkg
        const symbolCount = pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)
        return {
            typeLabel: locale.nodeKinds.package,
            complexityLabel: complexityText(complexity, locale),
            complexityClass: complexityClass(complexity),
            title: pkg.title,
            summary: `${locale.panel.packageCohesion} ${packageCohesion(pkg.spread)}%${locale.common.listSeparator}${pkg.files.length} ${locale.common.files}${locale.common.listSeparator}${symbolCount} ${locale.common.symbols}${locale.common.sentenceEnd}`,
            accent: pkg.color,
            stats: [
                { label: locale.panel.children, value: pkg.files.length },
                { label: locale.panel.related, value: related },
                { label: locale.panel.islandCount, value: pkg.islandCount },
            ],
        }
    }
    if (selection.kind === 'file') {
        const file = selection.file
        const direction = relationDirectionCounts(file.nodeId, model)
        return {
            typeLabel: locale.nodeKinds.file,
            complexityLabel: complexityText(complexity, locale),
            complexityClass: complexityClass(complexity),
            title: file.name,
            subtitle: selection.pkg?.title,
            summary: `${file.symbolCount} ${locale.common.symbols}${locale.common.listSeparator}${file.renderedSymbolCount} ${locale.panel.rendered}${locale.common.listSeparator}${file.hiddenSymbolCount} ${locale.panel.aggregated}${locale.common.listSeparator}${file.loc} ${locale.panel.loc}${locale.common.sentenceEnd}`,
            path: normalizeSourcePath(file.id),
            accent: file.color,
            stats: [
                { label: locale.panel.children, value: file.symbolCount },
                { label: locale.panel.incoming, value: direction.incoming },
                { label: locale.panel.outgoing, value: direction.outgoing },
            ],
        }
    }
    const symbol = selection.symbol
    return {
        typeLabel: symbol.kind || locale.nodeKinds.symbol,
        complexityLabel: complexityText(complexity, locale),
        complexityClass: complexityClass(complexity),
        title: symbol.name,
        subtitle: selection.file?.name ?? normalizeSourcePath(symbol.fileId),
        summary: `${symbol.degree} ${locale.panel.degree}${locale.common.listSeparator}${symbol.incoming.length} ${locale.panel.incoming}${locale.common.listSeparator}${symbol.outgoing.length} ${locale.panel.outgoing}${locale.common.listSeparator}${symbol.loc} ${locale.panel.loc}${locale.common.sentenceEnd}`,
        path: normalizeSourcePath(symbol.fileId),
        accent: cardsIdentityAccent(selection),
        stats: [
            { label: locale.panel.incoming, value: symbol.incoming.length },
            { label: locale.panel.outgoing, value: symbol.outgoing.length },
            { label: locale.panel.related, value: model.neighborsByNode.get(selection.nodeId)?.size ?? symbol.degree },
        ],
    }
}

function relationDirectionCounts(nodeId: string, model: CardsGraphModel): { incoming: number; outgoing: number } {
    let incoming = 0
    let outgoing = 0
    for (const relation of model.relations) {
        if (relation.sourceNodeId === nodeId) outgoing += 1
        if (relation.targetNodeId === nodeId) incoming += 1
    }
    return { incoming, outgoing }
}

function lineRangeText(symbol: CardsSymbol): string {
    if (typeof symbol.startLine !== 'number') return ''
    if (typeof symbol.endLine !== 'number' || symbol.endLine === symbol.startLine) return `L${symbol.startLine}`
    return `L${symbol.startLine}-L${symbol.endLine}`
}

function complexityText(complexity: CardsComplexity, locale: CardsLocale): string {
    if (complexity === 'simple') return locale.common.simple
    if (complexity === 'complex') return locale.common.complex
    return locale.common.moderate
}

function complexityClass(complexity: CardsComplexity): 'nodeIdentityComplexitySimple' | 'nodeIdentityComplexityModerate' | 'nodeIdentityComplexityComplex' {
    if (complexity === 'simple') return 'nodeIdentityComplexitySimple'
    if (complexity === 'complex') return 'nodeIdentityComplexityComplex'
    return 'nodeIdentityComplexityModerate'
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
