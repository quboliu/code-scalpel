import { Box, Braces, FileCode2, GitCompare, Sparkles } from 'lucide-react'

import styles from '../../cards.module.css'
import type { CardsFile, CardsGraphModel, CardsLayer, CardsSelection } from '../../lib/cardsModel'
import type { CardsDiffOverlay } from '../../lib/cardsDiffOverlay'
import type { CardsLocale } from '../../lib/locales'
import type { CardsTourStep } from '../../lib/cardsTour'
import { cardsComplexityForSelection, selectionLabel } from '../../lib/cardsVisibleGraph'
import type { CardsComplexity } from '../../lib/cardsViewTypes'
import { normalizeSourcePath } from '../../lib/cardsViewUtils'
import {
    CARDS_FILE_CATEGORY_COLORS,
    CARDS_NODE_TYPE_COLORS,
    type CardsFileCategoryKey,
} from '../../lib/cardsNodeColors'
import { MetricGrid, SectionTitle } from './CardsPanelPrimitives'

const EXTENSION_LANGUAGE_LABELS: Record<string, string> = {
    c: 'C',
    cc: 'C++',
    cpp: 'C++',
    cs: 'C#',
    css: 'CSS',
    dart: 'Dart',
    dockerfile: 'Dockerfile',
    go: 'Go',
    graphql: 'GraphQL',
    h: 'C/C++',
    html: 'HTML',
    java: 'Java',
    js: 'JavaScript',
    json: 'JSON',
    jsx: 'React JSX',
    kt: 'Kotlin',
    lua: 'Lua',
    md: 'Markdown',
    mdx: 'MDX',
    php: 'PHP',
    proto: 'Protocol Buffers',
    py: 'Python',
    rb: 'Ruby',
    rs: 'Rust',
    sh: 'Shell',
    sql: 'SQL',
    swift: 'Swift',
    toml: 'TOML',
    ts: 'TypeScript',
    tsx: 'React TSX',
    vue: 'Vue',
    xml: 'XML',
    yaml: 'YAML',
    yml: 'YAML',
}

const FILE_CATEGORY_ORDER: CardsFileCategoryKey[] = ['code', 'config', 'docs', 'infra', 'data', 'domain']

export function ProjectOverviewPanel({
    model,
    locale,
    diffOverlay,
    activeLayerId,
    tourActive,
    tourIndex,
    tourSteps,
    onStartTour,
    onTourStep,
    onReveal,
}: {
    model: CardsGraphModel
    locale: CardsLocale
    diffOverlay?: CardsDiffOverlay
    activeLayerId: string | null
    tourActive: boolean
    tourIndex: number
    tourSteps: CardsTourStep[]
    onStartTour: () => void
    onTourStep: (index: number) => void
    onReveal: (nodeId: string) => void
}) {
    const totalNodes = model.stats.packages + model.stats.files + model.stats.renderedSymbols
    const avgConnections = totalNodes > 0 ? ((model.stats.renderedRelations * 2) / totalNodes).toFixed(1) : '0'
    const projectTitle = model.project?.name ?? locale.common.appName
    const projectDescription = model.project?.description ?? `${model.stats.packages} ${locale.common.packages}${locale.common.listSeparator}${model.stats.files} ${locale.common.files}${locale.common.listSeparator}${model.stats.symbols} ${locale.common.symbols}${locale.common.sentenceEnd}`
    const analyzedAt = formatAnalyzedAt(model.project?.analyzedAt)
    const typeRows = [
        { key: 'package', label: locale.nodeKinds.package, count: model.stats.packages, color: CARDS_NODE_TYPE_COLORS.package, icon: Box },
        { key: 'file', label: locale.nodeKinds.file, count: model.stats.files, color: CARDS_NODE_TYPE_COLORS.file, icon: FileCode2 },
        { key: 'symbol', label: locale.nodeKinds.symbol, count: model.stats.renderedSymbols, color: CARDS_NODE_TYPE_COLORS.symbol, icon: Braces },
    ]
    const fileCategoryRows = buildFileCategoryRows(model.files, locale)
    const languageRows: Array<{ label: string; count?: number }> = model.project?.languages.length
        ? model.project.languages.map((label) => ({ label }))
        : buildLanguageRows(model.files)
    const frameworkRows = model.project?.frameworks ?? []
    const complexityRows = buildComplexityRows(model, locale)
    const activeDiffOverlay = diffOverlay && diffOverlay.changedNodeIds.size > 0 ? diffOverlay : null
    const diffSummary = activeDiffOverlay
        ? buildDiffSummaryRows(model, activeDiffOverlay)
        : null
    const topConnected = Array.from(model.neighborsByNode.entries())
        .sort((a, b) => b[1].size - a[1].size)
        .slice(0, 5)
        .map(([nodeId, neighbors]) => ({ nodeId, count: neighbors.size, selection: model.nodeToSelection.get(nodeId) }))
        .filter((item): item is { nodeId: string; count: number; selection: CardsSelection } => !!item.selection)

    return (
        <div className={styles.projectOverview}>
            <h2>{projectTitle}</h2>
            <p>{projectDescription}</p>
            <MetricGrid
                items={[
                    [locale.common.nodes, totalNodes],
                    [locale.common.edges, model.stats.renderedRelations],
                    [locale.common.layers, model.layers.length],
                    [locale.common.types, 3],
                ]}
            />
            {analyzedAt ? (
                <div className={styles.avgCard} data-testid="ua-cards-project-analyzed-at">
                    <span>{locale.common.analyzed}</span>
                    <strong>{analyzedAt}</strong>
                </div>
            ) : null}

            {diffSummary ? (
                <div className={styles.overviewCard} data-testid="ua-cards-diff-summary">
                    <div className={styles.overviewCardHeader}>
                        <GitCompare />
                        <span>{locale.common.diff}</span>
                    </div>
                    <MetricGrid
                        items={[
                            [locale.diffAnalysis.changedNodes, diffSummary.changedCount],
                            [locale.diffAnalysis.affectedNodes, diffSummary.affectedCount],
                            [locale.diffAnalysis.impactedRelations, diffSummary.impactedRelationCount],
                            [locale.diffAnalysis.unmappedFiles, diffSummary.unmappedCount],
                        ]}
                    />
                    <SectionTitle>{locale.diffAnalysis.changedFiles}</SectionTitle>
                    <div className={styles.list}>
                        {diffSummary.changedFiles.map((file) => (
                            <div key={file} className={styles.listItem}>
                                <span className={styles.listMain}>{file}</span>
                            </div>
                        ))}
                    </div>
                    {diffSummary.layers.length > 0 ? (
                        <>
                            <SectionTitle>{locale.diffAnalysis.affectedLayers}</SectionTitle>
                            <div className={styles.chipList}>
                                {diffSummary.layers.map((layer) => (
                                    <span key={layer.id} className={styles.insightChip}>
                                        {layer.title}
                                        <strong>{layer.fileCount}</strong>
                                    </span>
                                ))}
                            </div>
                        </>
                    ) : null}
                    {diffSummary.unmappedCount > 0 ? (
                        <p>{locale.diffAnalysis.riskUnmapped.replace('{count}', String(diffSummary.unmappedCount))}</p>
                    ) : null}
                </div>
            ) : null}

            <div className={styles.overviewCard}>
                <div className={styles.overviewCardHeader}>
                    <Sparkles />
                    <span>{locale.common.projectTour}</span>
                </div>
                <p>{tourSteps.length} {locale.common.stepsGuidedWalkthrough}</p>
                <button type="button" className={styles.tourButton} onClick={onStartTour}>
                    {locale.common.startGuidedTour}
                </button>
                <div className={styles.tourList}>
                    {tourSteps.map((step, index) => (
                        <button
                            key={`${step.order}:${step.title}`}
                            type="button"
                            className={(tourActive && tourIndex === index) || activeLayerId === model.layers[index]?.id ? styles.tourStepActive : styles.tourStep}
                            onClick={() => onTourStep(index)}
                        >
                            <span>{index + 1}</span>
                            <strong>{step.title}</strong>
                            <em>{step.metricLabel ?? `${step.fileCount} ${locale.common.files}`}</em>
                        </button>
                    ))}
                </div>
            </div>

            {fileCategoryRows.length > 0 ? (
                <>
                    <SectionTitle>{locale.common.fileTypes}</SectionTitle>
                    <div className={styles.insightBreakdown} data-testid="ua-cards-file-category-breakdown">
                        {fileCategoryRows.map((row) => (
                            <div key={row.key} className={styles.insightRow}>
                                <span
                                    className={styles.typeDot}
                                    data-testid={`ua-cards-file-category-dot-${row.key}`}
                                    style={{ background: row.color }}
                                />
                                <span>{row.label}</span>
                                <strong>{row.count}</strong>
                            </div>
                        ))}
                    </div>
                </>
            ) : null}

            {languageRows.length > 0 ? (
                <>
                    <SectionTitle>{locale.common.languages}</SectionTitle>
                    <div className={styles.chipList}>
                        {languageRows.map((row) => (
                            <span key={row.label} className={styles.insightChip}>
                                {row.label}
                                {row.count !== undefined ? <strong>{row.count}</strong> : null}
                            </span>
                        ))}
                    </div>
                </>
            ) : null}

            {frameworkRows.length > 0 ? (
                <>
                    <SectionTitle>{locale.common.frameworks}</SectionTitle>
                    <div className={styles.chipList}>
                        {frameworkRows.map((framework) => (
                            <span key={framework} className={styles.insightChip}>
                                {framework}
                            </span>
                        ))}
                    </div>
                </>
            ) : null}

            <SectionTitle>{locale.common.nodeTypeDistribution}</SectionTitle>
            <div className={styles.typeBreakdown}>
                {typeRows.map((row) => {
                    const Icon = row.icon
                    return (
                        <div key={row.label} className={styles.typeRow}>
                            <Icon />
                            <span
                                className={styles.typeDot}
                                data-testid={`ua-cards-type-dot-${row.key}`}
                                style={{ background: row.color }}
                            />
                            <span>{row.label}</span>
                            <strong>{row.count}</strong>
                            <div className={styles.progressTrack}>
                                <div
                                    data-testid={`ua-cards-type-progress-${row.key}`}
                                    style={{ width: `${totalNodes > 0 ? Math.max(2, (row.count / totalNodes) * 100) : 0}%`, background: row.color }}
                                />
                            </div>
                        </div>
                    )
                })}
            </div>

            <SectionTitle>{locale.common.complexityDistribution}</SectionTitle>
            <div className={styles.complexityGrid}>
                {complexityRows.map((row) => (
                    <div key={row.key} className={`${styles.complexityCard} ${styles[row.className]}`}>
                        <strong>{row.count}</strong>
                        <span>{row.label}</span>
                    </div>
                ))}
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

function buildDiffSummaryRows(model: CardsGraphModel, overlay: CardsDiffOverlay): {
    changedFiles: string[]
    layers: CardsLayer[]
    changedCount: number
    affectedCount: number
    impactedRelationCount: number
    unmappedCount: number
} {
    const changedFiles = overlay.changedFiles
        .slice(0, 5)
        .map((file) => normalizeSourcePath(file))
    const layersById = new Map<string, CardsLayer>()
    for (const nodeId of [...Array.from(overlay.changedNodeIds), ...Array.from(overlay.affectedNodeIds)]) {
        const selection = model.nodeToSelection.get(nodeId)
        const layer = selection ? layerForSelection(model, selection) : null
        if (layer) layersById.set(layer.id, layer)
    }
    return {
        changedFiles,
        layers: Array.from(layersById.values()).sort((a, b) => a.title.localeCompare(b.title)).slice(0, 5),
        changedCount: overlay.changedNodeIds.size,
        affectedCount: overlay.affectedNodeIds.size,
        impactedRelationCount: overlay.impactedRelationIds.size,
        unmappedCount: overlay.unmappedFiles.length,
    }
}

function layerForSelection(model: CardsGraphModel, selection: CardsSelection): CardsLayer | null {
    if (selection.kind === 'layer') return selection.layer
    if (selection.kind === 'package') return model.layerByPackage.get(selection.pkg.id) ?? null
    if (selection.kind === 'file') return model.layerByPackage.get(selection.file.packageId) ?? null
    if (selection.kind === 'symbol') {
        const packageId = selection.file?.packageId ?? selection.pkg?.id
        return packageId ? model.layerByPackage.get(packageId) ?? null : null
    }
    return null
}

function buildComplexityRows(model: CardsGraphModel, locale: CardsLocale): Array<{
    key: CardsComplexity
    label: string
    count: number
    className: 'complexitySimple' | 'complexityModerate' | 'complexityComplex'
}> {
    const counts: Record<CardsComplexity, number> = { simple: 0, moderate: 0, complex: 0 }
    model.nodeToSelection.forEach((selection, nodeId) => {
        if (selection.kind === 'layer') return
        counts[cardsComplexityForSelection(selection, nodeId)] += 1
    })
    return [
        { key: 'simple', label: locale.common.simple, count: counts.simple, className: 'complexitySimple' },
        { key: 'moderate', label: locale.common.moderate, count: counts.moderate, className: 'complexityModerate' },
        { key: 'complex', label: locale.common.complex, count: counts.complex, className: 'complexityComplex' },
    ]
}

function buildLanguageRows(files: CardsFile[]): Array<{ label: string; count: number }> {
    const counts = new Map<string, number>()
    for (const file of files) {
        const extension = fileExtension(file)
        const label = extension ? EXTENSION_LANGUAGE_LABELS[extension] ?? extension.toUpperCase() : fallbackLanguageLabel(file)
        if (!label) continue
        counts.set(label, (counts.get(label) ?? 0) + 1)
    }
    return Array.from(counts.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
        .slice(0, 8)
}

function formatAnalyzedAt(value: string | undefined): string | null {
    if (!value) return null
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10)
    return value
}

function buildFileCategoryRows(files: CardsFile[], locale: CardsLocale): Array<{
    key: CardsFileCategoryKey
    label: string
    color: string
    count: number
}> {
    const counts: Record<CardsFileCategoryKey, number> = {
        code: 0,
        config: 0,
        docs: 0,
        infra: 0,
        data: 0,
        domain: 0,
    }
    for (const file of files) counts[fileCategory(file)] += 1
    const hasNonCodeCategory = FILE_CATEGORY_ORDER.some((key) => key !== 'code' && counts[key] > 0)
    if (!hasNonCodeCategory) return []
    const labels: Record<CardsFileCategoryKey, string> = {
        code: locale.common.code,
        config: locale.common.config,
        docs: locale.common.docs,
        infra: locale.common.infra,
        data: locale.common.data,
        domain: locale.common.domain,
    }
    return FILE_CATEGORY_ORDER
        .map((key) => ({ key, label: labels[key], color: CARDS_FILE_CATEGORY_COLORS[key], count: counts[key] }))
        .filter((row) => row.count > 0)
}

function fileCategory(file: CardsFile): CardsFileCategoryKey {
    const source = fileSource(file)
    const extension = fileExtension(file)
    const base = baseFileName(source)
    if (source.includes('/docs/') || source.startsWith('docs/') || ['md', 'mdx', 'rst', 'txt', 'adoc'].includes(extension)) {
        return 'docs'
    }
    if (
        source.includes('/deployments/')
        || source.startsWith('deployments/')
        || source.includes('/docker/')
        || source.startsWith('docker/')
        || base === 'dockerfile'
        || base.includes('compose')
        || ['tf', 'hcl'].includes(extension)
    ) {
        return 'infra'
    }
    if (
        source.includes('/migrations/')
        || source.includes('/fixtures/')
        || source.includes('/testdata/')
        || ['sql', 'csv', 'tsv', 'jsonl', 'parquet'].includes(extension)
    ) {
        return 'data'
    }
    if (['proto', 'graphql', 'gql', 'schema'].includes(extension) || base.includes('openapi')) {
        return 'domain'
    }
    if (
        ['json', 'yaml', 'yml', 'toml', 'ini', 'env', 'lock', 'mod', 'sum'].includes(extension)
        || base.startsWith('.env')
        || base.includes('config')
        || base.startsWith('.')
        || base.endsWith('rc')
    ) {
        return 'config'
    }
    return 'code'
}

function fileExtension(file: CardsFile): string {
    const source = fileSource(file)
    const base = baseFileName(source)
    if (base === 'dockerfile') return 'dockerfile'
    const match = /\.([a-z0-9]+)$/i.exec(base)
    return match?.[1]?.toLowerCase() ?? ''
}

function fallbackLanguageLabel(file: CardsFile): string | null {
    const base = baseFileName(fileSource(file))
    if (base === 'makefile') return 'Makefile'
    if (base === 'dockerfile') return 'Dockerfile'
    return null
}

function fileSource(file: CardsFile): string {
    return (file.id || file.name).toLowerCase()
}

function baseFileName(path: string): string {
    return path.split('/').filter(Boolean).pop() ?? path
}
