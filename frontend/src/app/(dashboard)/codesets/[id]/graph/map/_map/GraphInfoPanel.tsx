'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, FileCode2, FolderOpen, GitBranch, Loader2, RefreshCw, X } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { api, type FileContentResponse, type FileGraphResponse, type GraphMapInsightResponse } from '@/lib/api'
import { MAP_Z_INDEX, type MapTranslator } from './MapLibreView'

export type GraphInfoRelation = {
    id: string
    type: string
    direction: 'in' | 'out'
    from: string
    to: string
    fromId: string
    toId: string
    otherId: string
    otherName: string
    otherKind: string
    scope?: string
    pathSegmentCount?: number
    explanation: string
}

export type GraphInfoSymbol = {
    id: string
    name: string
    kind: string
    fileId: string
    loc: number
    startLine?: number
    endLine?: number
    isContainer?: boolean
    memberCount?: number
    incoming: GraphInfoRelation[]
    outgoing: GraphInfoRelation[]
}

export type GraphInfoFile = {
    id: string
    name: string
    packageId: string
    color?: string
    symbolCount: number
    loc: number
    symbols: GraphInfoSymbol[]
}

export type GraphInfoPackage = {
    id: string
    title: string
    islandId?: string
    islandCount: number
    fileCount: number
    spread: number
    color?: string
    files: GraphInfoFile[]
}

export type GraphInfoEntity =
    | { kind: 'package'; key: string; title: string; pkg: GraphInfoPackage }
    | { kind: 'file'; key: string; title: string; file: GraphInfoFile }
    | { kind: 'symbol'; key: string; title: string; symbol: GraphInfoSymbol; file?: GraphInfoFile }

type LoadState<T> =
    | { status: 'idle' | 'loading'; data?: T; error?: string }
    | { status: 'ready'; data: T; error?: string }
    | { status: 'error'; data?: T; error: string }

export function GraphInfoPanel({
    projectId,
    entity,
    onClose,
    onPickSymbol,
}: {
    projectId: string
    entity: GraphInfoEntity
    onClose: () => void
    onPickSymbol: (id: string) => void
}) {
    const t = useTranslations('map')
    const [content, setContent] = useState<LoadState<FileContentResponse>>({ status: 'idle' })
    const [fileGraph, setFileGraph] = useState<LoadState<FileGraphResponse>>({ status: 'idle' })
    const [insight, setInsight] = useState<LoadState<GraphMapInsightResponse>>({ status: 'idle' })

    const filePath = entity.kind === 'file' ? entity.file.id : entity.kind === 'symbol' ? entity.symbol.fileId : ''

    useEffect(() => {
        let cancelled = false
        setContent({ status: 'idle' })
        setFileGraph({ status: 'idle' })
        if (!filePath) return
        setContent({ status: 'loading' })
        setFileGraph({ status: 'loading' })
        api.files.content(projectId, sourceArchivePath(filePath))
            .then((data) => {
                if (!cancelled) setContent({ status: 'ready', data })
            })
            .catch((err) => {
                if (!cancelled) setContent({ status: 'error', error: err instanceof Error ? err.message : String(err) })
            })
        api.graph.fileGraph(projectId, filePath)
            .then((data) => {
                if (!cancelled) setFileGraph({ status: 'ready', data })
            })
            .catch((err) => {
                if (!cancelled) setFileGraph({ status: 'error', error: err instanceof Error ? err.message : String(err) })
            })
        return () => {
            cancelled = true
        }
    }, [entity.key, filePath, projectId])

    const contentForInsight = entity.kind === 'file' && content.status === 'ready' ? content.data : undefined
    const fileGraphForInsight = entity.kind === 'file' && fileGraph.status === 'ready' ? fileGraph.data : undefined
    // insight 上下文是发给后端的请求载荷，但其语言会影响生成说明的语言，故同样走 map namespace。
    const insightContext = useMemo(
        () => buildInsightContext(entity, t, contentForInsight, fileGraphForInsight),
        [contentForInsight, entity, fileGraphForInsight, t],
    )
    const fileContentSettled = content.status === 'ready' || content.status === 'error'
    const fileGraphSettled = fileGraph.status === 'ready' || fileGraph.status === 'error'
    const insightReady = entity.kind !== 'file' || (fileContentSettled && fileGraphSettled)

    useEffect(() => {
        if (!insightReady) return
        let cancelled = false
        setInsight({ status: 'loading' })
        api.graph.mapInsight(projectId, {
            kind: entity.kind,
            key: entity.key,
            title: entity.title,
            context: insightContext,
        })
            .then((data) => {
                if (!cancelled) setInsight({ status: 'ready', data })
            })
            .catch((err) => {
                if (!cancelled) setInsight({ status: 'error', error: err instanceof Error ? err.message : String(err) })
            })
        return () => {
            cancelled = true
        }
    }, [entity.key, entity.kind, entity.title, insightContext, insightReady, projectId])

    const refreshInsight = () => {
        setInsight({ status: 'loading' })
        api.graph.mapInsight(projectId, {
            kind: entity.kind,
            key: entity.key,
            title: entity.title,
            context: insightContext,
            refresh: true,
        })
            .then((data) => setInsight({ status: 'ready', data }))
            .catch((err) => setInsight({ status: 'error', error: err instanceof Error ? err.message : String(err) }))
    }

    return (
        <aside
            data-testid="graph-info-panel"
            data-kind={entity.kind}
            className="absolute bottom-3 left-3 top-3 flex w-[430px] max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-lg border border-gray-200 bg-white/96 shadow-2xl backdrop-blur-sm"
            style={{ zIndex: MAP_Z_INDEX.infoPanel }}
        >
            <header className="flex min-h-[56px] items-center gap-3 border-b border-gray-200 px-4">
                <EntityIcon kind={entity.kind} />
                <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-gray-900">{entity.title}</div>
                    <div className="truncate text-xs text-gray-500">{entity.key}</div>
                </div>
                <button
                    type="button"
                    onClick={refreshInsight}
                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-gray-200 text-gray-500 hover:bg-gray-50 hover:text-gray-800"
                    title={t('info.regenerate')}
                    aria-label={t('info.regenerate')}
                >
                    <RefreshCw className="h-4 w-4" />
                </button>
                <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-gray-200 text-gray-500 hover:bg-gray-50 hover:text-gray-800"
                    title={t('info.close')}
                    aria-label={t('info.close')}
                >
                    <X className="h-4 w-4" />
                </button>
            </header>
            <div className="min-h-0 flex-1 overflow-auto px-4 py-3 text-sm text-gray-700">
                {entity.kind === 'package' && <PackageDetail pkg={entity.pkg} />}
                {entity.kind === 'file' && (
                    <FileDetail file={entity.file} content={content} fileGraph={fileGraph} onPickSymbol={onPickSymbol} />
                )}
                {entity.kind === 'symbol' && (
                    <SymbolDetail symbol={entity.symbol} file={entity.file} content={content} onPickSymbol={onPickSymbol} />
                )}
                <InsightBlock state={insight} onRefresh={refreshInsight} />
            </div>
        </aside>
    )
}

function PackageDetail({ pkg }: { pkg: GraphInfoPackage }) {
    const t = useTranslations('map')
    const files = pkg.files.slice(0, 120)
    const cohesion = packageCohesion(pkg.spread)
    const verdict = cohesionVerdict(t, cohesion.level)
    return (
        <section className="space-y-3">
            <MetricGrid
                items={[
                    [t('info.metricCohesion'), `${cohesion.score}%`],
                    [t('info.metricFiles'), pkg.fileCount || pkg.files.length],
                    [t('info.metricIslands'), pkg.islandCount],
                    [t('info.metricSpread'), cohesion.spreadPct + '%'],
                    [t('info.metricSymbols'), pkg.files.reduce((sum, f) => sum + f.symbolCount, 0)],
                ]}
            />
            <div className="rounded border border-gray-200 bg-gray-50 px-3 py-2">
                <div className="flex items-center justify-between gap-3">
                    <div>
                        <div className="text-xs font-semibold" style={{ color: cohesion.color }}>
                            {verdict}
                        </div>
                        <div className="mt-1 text-xs leading-5 text-gray-500">
                            {t('info.cohesionHint')}
                        </div>
                    </div>
                    <div className="shrink-0 text-right">
                        <div className="text-lg font-semibold" style={{ color: cohesion.color }}>
                            {cohesion.score}%
                        </div>
                        <div className="text-[10px] text-gray-400">{t('info.metricCohesion')}</div>
                    </div>
                </div>
            </div>
            <div>
                <SectionTitle>{t('info.fileStructure')}</SectionTitle>
                <div className="mt-2 max-h-72 overflow-auto rounded border border-gray-200">
                    {files.map((file) => (
                        <div key={file.id} className="flex items-center gap-2 border-b border-gray-100 px-2 py-1.5 last:border-b-0">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: file.color || pkg.color || '#9ca3af' }} />
                            <span className="min-w-0 flex-1 truncate text-xs text-gray-700" title={file.id}>{file.id}</span>
                            <span className="shrink-0 text-[11px] text-gray-400">{file.symbolCount}</span>
                        </div>
                    ))}
                    {pkg.files.length > files.length && <div className="px-2 py-1.5 text-xs text-gray-400">{t('info.moreFiles', { count: pkg.files.length - files.length })}</div>}
                </div>
            </div>
        </section>
    )
}

function FileDetail({
    file,
    content,
    fileGraph,
    onPickSymbol,
}: {
    file: GraphInfoFile
    content: LoadState<FileContentResponse>
    fileGraph: LoadState<FileGraphResponse>
    onPickSymbol: (id: string) => void
}) {
    const t = useTranslations('map')
    return (
        <section className="space-y-3">
            <MetricGrid
                items={[
                    [t('info.metricSymbols'), file.symbolCount],
                    ['LOC', file.loc],
                    [t('info.metricInternal'), fileGraph.status === 'ready' ? fileGraph.data.internal_count : '-'],
                    [t('info.metricExternal'), fileGraph.status === 'ready' ? fileGraph.data.external_count : '-'],
                ]}
            />
            <SymbolList symbols={file.symbols.slice(0, 80)} onPickSymbol={onPickSymbol} />
            <div>
                <SectionTitle>{t('info.fullContent')}</SectionTitle>
                <FileContentBlock content={content} />
            </div>
        </section>
    )
}

function SymbolDetail({
    symbol,
    file,
    content,
    onPickSymbol,
}: {
    symbol: GraphInfoSymbol
    file?: GraphInfoFile
    content: LoadState<FileContentResponse>
    onPickSymbol: (id: string) => void
}) {
    const t = useTranslations('map')
    const relations = [...symbol.outgoing, ...symbol.incoming]
    return (
        <section className="space-y-3">
            <MetricGrid
                items={[
                    [t('info.metricType'), symbol.kind || '-'],
                    ['LOC', symbol.loc || '-'],
                    [t('info.metricInEdges'), symbol.incoming.length],
                    [t('info.metricOutEdges'), symbol.outgoing.length],
                ]}
            />
            <div className="rounded border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600">
                <div className="truncate">{t('info.fileLabel')} {file?.id || symbol.fileId}</div>
                {(symbol.startLine || symbol.endLine) && <div>{t('info.lineLabel')} {symbol.startLine || '-'} - {symbol.endLine || '-'}</div>}
                {symbol.isContainer && <div>{t('info.memberLabel')} {symbol.memberCount || 0}</div>}
            </div>
            <div>
                <SectionTitle>{t('info.relations')}</SectionTitle>
                <div className="mt-2 space-y-2">
                    {relations.length === 0 && <EmptyLine>{t('info.noRelations')}</EmptyLine>}
                    {relations.slice(0, 80).map((rel) => (
                        <button
                            key={rel.id}
                            type="button"
                            onClick={() => onPickSymbol(rel.otherId)}
                            className="block w-full rounded border border-gray-200 px-3 py-2 text-left hover:border-gray-300 hover:bg-gray-50"
                        >
                            <div className="flex items-center gap-2 text-xs font-semibold text-gray-800">
                                <span className={`rounded px-1.5 py-0.5 text-[10px] ${rel.direction === 'out' ? 'bg-orange-50 text-orange-700' : 'bg-blue-50 text-blue-700'}`}>
                                    {rel.direction === 'out' ? t('info.dirOut') : t('info.dirIn')}
                                </span>
                                <span>{rel.type}</span>
                            </div>
                            <div className="mt-1 truncate text-xs text-gray-600">{`${rel.from} -> ${rel.to}`}</div>
                            {typeof rel.pathSegmentCount === 'number' && (
                                <div className="mt-1 text-xs text-gray-500">{t('info.roadSegmentsLabel')} {rel.pathSegmentCount}</div>
                            )}
                            <div className="mt-1 text-xs text-gray-500">{rel.explanation}</div>
                        </button>
                    ))}
                </div>
            </div>
            <div>
                <SectionTitle>{t('info.sourceSnippet')}</SectionTitle>
                <SymbolSourceSnippet content={content} symbol={symbol} />
            </div>
        </section>
    )
}

function SymbolList({ symbols, onPickSymbol }: { symbols: GraphInfoSymbol[]; onPickSymbol: (id: string) => void }) {
    const t = useTranslations('map')
    return (
        <div>
            <SectionTitle>{t('info.fileSymbols')}</SectionTitle>
            <div className="mt-2 max-h-56 overflow-auto rounded border border-gray-200">
                {symbols.length === 0 && <EmptyLine>{t('info.noSymbols')}</EmptyLine>}
                {symbols.map((sym) => (
                    <button
                        key={sym.id}
                        type="button"
                        onClick={() => onPickSymbol(sym.id)}
                        className="flex w-full items-center gap-2 border-b border-gray-100 px-2 py-1.5 text-left last:border-b-0 hover:bg-gray-50"
                    >
                        <KindBadge kind={sym.kind} />
                        <span className="min-w-0 flex-1 truncate text-xs text-gray-700">{sym.name}</span>
                        <span className="shrink-0 text-[11px] text-gray-400">{sym.loc || 0} LOC</span>
                    </button>
                ))}
            </div>
        </div>
    )
}

function InsightBlock({ state, onRefresh }: { state: LoadState<GraphMapInsightResponse>; onRefresh: () => void }) {
    const t = useTranslations('map')
    return (
        <section className="mt-4 border-t border-gray-200 pt-3">
            <div className="mb-2 flex items-center justify-between">
                <SectionTitle>{t('info.insight')}</SectionTitle>
                {state.status === 'ready' && (
                    <span className="text-[11px] text-gray-400">
                        {state.data.cached ? t('info.cached') : t('info.fresh')} · {state.data.source}
                    </span>
                )}
            </div>
            {(state.status === 'loading' || state.status === 'idle') && (
                <div className="flex items-center gap-2 rounded border border-gray-200 bg-gray-50 px-3 py-3 text-xs text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t('info.insightLoading')}
                </div>
            )}
            {state.status === 'error' && (
                <button type="button" onClick={onRefresh} className="flex w-full items-center gap-2 rounded border border-rose-200 bg-rose-50 px-3 py-3 text-left text-xs text-rose-700">
                    <AlertTriangle className="h-4 w-4" />
                    {state.error}
                </button>
            )}
            {state.status === 'ready' && (
                <div className="whitespace-pre-wrap rounded border border-gray-200 bg-white px-3 py-2 text-xs leading-5 text-gray-700">
                    {state.data.answer}
                </div>
            )}
        </section>
    )
}

function FileContentBlock({ content }: { content: LoadState<FileContentResponse> }) {
    const t = useTranslations('map')
    if (content.status === 'loading' || content.status === 'idle') {
        return <LoadingLine>{t('info.contentLoading')}</LoadingLine>
    }
    if (content.status === 'error') {
        return <ErrorLine>{content.error}</ErrorLine>
    }
    const data = content.data!
    if (data.is_binary) {
        return <EmptyLine>{t('info.binaryContent')}</EmptyLine>
    }
    return (
        <pre className="mt-2 max-h-80 overflow-auto rounded border border-gray-200 bg-gray-950 p-3 text-[11px] leading-4 text-gray-100">
            {data.content}
        </pre>
    )
}

function SymbolSourceSnippet({ content, symbol }: { content: LoadState<FileContentResponse>; symbol: GraphInfoSymbol }) {
    const t = useTranslations('map')
    if (content.status === 'loading' || content.status === 'idle') return <LoadingLine>{t('info.snippetLoading')}</LoadingLine>
    if (content.status === 'error') return <ErrorLine>{content.error}</ErrorLine>
    const data = content.data!
    if (data.is_binary) return <EmptyLine>{t('info.binarySnippet')}</EmptyLine>
    const lines = data.content.split('\n')
    const start = Math.max(1, symbol.startLine || 1)
    const end = Math.min(lines.length, Math.max(start, symbol.endLine || start))
    const from = Math.max(1, start - 2)
    const to = Math.min(lines.length, end + 2)
    const snippet = lines.slice(from - 1, to).map((line, i) => `${String(from + i).padStart(4, ' ')}  ${line}`).join('\n')
    return <pre className="mt-2 max-h-56 overflow-auto rounded border border-gray-200 bg-gray-950 p-3 text-[11px] leading-4 text-gray-100">{snippet}</pre>
}

function MetricGrid({ items }: { items: Array<[string, string | number]> }) {
    const cols = items.length >= 5 ? 'grid-cols-5' : 'grid-cols-4'
    return (
        <div className={`grid ${cols} gap-2`}>
            {items.map(([label, value]) => (
                <div key={label} className="rounded border border-gray-200 bg-gray-50 px-2 py-2">
                    <div className="truncate text-[10px] text-gray-400">{label}</div>
                    <div className="mt-0.5 truncate text-xs font-semibold text-gray-800">{value}</div>
                </div>
            ))}
        </div>
    )
}

function EntityIcon({ kind }: { kind: GraphInfoEntity['kind'] }) {
    const cls = 'h-5 w-5'
    if (kind === 'package') return <FolderOpen className={cls + ' text-sky-600'} />
    if (kind === 'file') return <FileCode2 className={cls + ' text-emerald-600'} />
    return <GitBranch className={cls + ' text-orange-600'} />
}

function KindBadge({ kind }: { kind: string }) {
    return <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded bg-gray-100 px-1 text-[10px] font-semibold text-gray-600">{kind.slice(0, 1) || '?'}</span>
}

function SectionTitle({ children }: { children: ReactNode }) {
    return <div className="text-xs font-semibold uppercase text-gray-500">{children}</div>
}

function LoadingLine({ children }: { children: ReactNode }) {
    return <div className="mt-2 flex items-center gap-2 rounded border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />{children}</div>
}

function ErrorLine({ children }: { children: ReactNode }) {
    return <div className="mt-2 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{children}</div>
}

function EmptyLine({ children }: { children: ReactNode }) {
    return <div className="px-3 py-2 text-xs text-gray-400">{children}</div>
}

function buildInsightContext(entity: GraphInfoEntity, t: MapTranslator, content?: FileContentResponse, fileGraph?: FileGraphResponse) {
    if (entity.kind === 'package') {
        const cohesion = packageCohesion(entity.pkg.spread)
        const files = entity.pkg.files.slice(0, 80).map((file) => ({
            path: file.id,
            symbols: file.symbolCount,
            loc: file.loc,
        }))
        return {
            summary: t('info.ctx.pkgSummary', {
                id: entity.pkg.id,
                fileCount: entity.pkg.fileCount || entity.pkg.files.length,
                islandCount: entity.pkg.islandCount,
            }),
            facts: [
                t('info.ctx.fileCount', { value: entity.pkg.fileCount || entity.pkg.files.length }),
                t('info.ctx.islandCount', { value: entity.pkg.islandCount }),
                t('info.ctx.cohesion', { value: cohesion.score, verdict: cohesionVerdict(t, cohesion.level) }),
                t('info.ctx.spread', { value: cohesion.spreadPct }),
                t('info.ctx.symbolCount', { value: entity.pkg.files.reduce((sum, file) => sum + file.symbolCount, 0) }),
            ],
            files,
        }
    }
    if (entity.kind === 'file') {
        return {
            summary: t('info.ctx.fileSummary', {
                id: entity.file.id,
                pkg: entity.file.packageId || t('info.unknownPackage'),
                symbolCount: entity.file.symbolCount,
            }),
            facts: [
                t('info.ctx.packageLabel', { value: entity.file.packageId || '-' }),
                t('info.ctx.symbolCount', { value: entity.file.symbolCount }),
                t('info.ctx.loc', { value: entity.file.loc }),
                t('info.ctx.lineCount', { value: content?.line_count ?? '-' }),
                t('info.ctx.internalCount', { value: fileGraph?.internal_count ?? '-' }),
                t('info.ctx.externalCount', { value: fileGraph?.external_count ?? '-' }),
            ],
            symbols: entity.file.symbols.slice(0, 80).map((sym) => ({
                id: sym.id,
                name: sym.name,
                kind: sym.kind,
                startLine: sym.startLine,
                endLine: sym.endLine,
                incoming: sym.incoming.length,
                outgoing: sym.outgoing.length,
            })),
            sourcePreview: content && !content.is_binary ? content.content.slice(0, 8000) : '',
        }
    }
    const relations = [...entity.symbol.outgoing, ...entity.symbol.incoming].slice(0, 80).map((rel) => ({
        type: rel.type,
        direction: rel.direction,
        from: rel.from,
        to: rel.to,
        other: rel.otherName,
        otherKind: rel.otherKind,
        roadSegments: rel.pathSegmentCount ?? 0,
        explanation: rel.explanation,
    }))
    return {
        summary: t('info.ctx.symbolSummary', {
            name: entity.symbol.name,
            kind: entity.symbol.kind || t('info.unknownKind'),
            fileId: entity.symbol.fileId,
        }),
        facts: [
            t('info.ctx.typeLabel', { value: entity.symbol.kind || '-' }),
            t('info.ctx.fileRefLabel', { value: entity.symbol.fileId }),
            t('info.ctx.lineRange', { value: `${entity.symbol.startLine || '-'}-${entity.symbol.endLine || '-'}` }),
            t('info.ctx.inEdges', { value: entity.symbol.incoming.length }),
            t('info.ctx.outEdges', { value: entity.symbol.outgoing.length }),
        ],
        relations,
    }
}

function sourceArchivePath(filePath: string): string {
    const normalized = filePath.replace(/\\/g, '/')
    const marker = '/source/'
    const idx = normalized.indexOf(marker)
    if (idx >= 0) return normalized.slice(idx + marker.length)
    return normalized.replace(/^\/+/, '')
}

// packageCohesion：纯计算（分数/颜色），文案 verdict 由调用方按 level 取 messages。
function packageCohesion(spread: number): { score: number; spreadPct: number; level: 'low' | 'medium' | 'high'; color: string } {
    const normalized = Number.isFinite(spread) ? Math.max(0, Math.min(1, spread)) : 0
    const spreadPct = Math.round(normalized * 100)
    const score = Math.max(0, Math.min(100, 100 - spreadPct))
    if (normalized >= 0.45) {
        return { score, spreadPct, level: 'low', color: '#dc2626' }
    }
    if (normalized >= 0.18) {
        return { score, spreadPct, level: 'medium', color: '#d97706' }
    }
    return { score, spreadPct, level: 'high', color: '#16a34a' }
}

function cohesionVerdict(t: MapTranslator, level: 'low' | 'medium' | 'high'): string {
    if (level === 'low') return t('info.cohesionLow')
    if (level === 'medium') return t('info.cohesionMedium')
    return t('info.cohesionHigh')
}

// relationExplanation：GraphInfoRelation.explanation 的本地化文案（buildInfoRelation 在 MapLibreView 侧调用）。
export function relationExplanation(t: MapTranslator, rel: string, dir: 'in' | 'out'): string {
    if (rel === 'CALLS') return dir === 'out' ? t('info.relExplain.callsOut') : t('info.relExplain.callsIn')
    if (rel === 'RETURNS') return t('info.relExplain.returns')
    if (rel === 'IMPLEMENTS') return t('info.relExplain.implements')
    if (rel === 'EMBEDS') return t('info.relExplain.embeds')
    return t('info.relExplain.generic')
}
