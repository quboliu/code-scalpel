'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AlertTriangle, FileCode2, FolderOpen, GitBranch, Loader2, RefreshCw, X } from 'lucide-react'

import { api, type FileContentResponse, type FileGraphResponse, type GraphMapInsightResponse } from '@/lib/api'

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
    const insightContext = useMemo(
        () => buildInsightContext(entity, contentForInsight, fileGraphForInsight),
        [contentForInsight, entity, fileGraphForInsight],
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
            className="absolute bottom-3 left-3 top-3 z-20 flex w-[430px] max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white/96 shadow-2xl backdrop-blur-sm"
        >
            <header className="flex min-h-[56px] items-center gap-3 border-b border-slate-200 px-4">
                <EntityIcon kind={entity.kind} />
                <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-900">{entity.title}</div>
                    <div className="truncate text-xs text-slate-500">{entity.key}</div>
                </div>
                <button
                    type="button"
                    onClick={refreshInsight}
                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                    title="重新生成说明"
                >
                    <RefreshCw className="h-4 w-4" />
                </button>
                <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                    title="关闭"
                >
                    <X className="h-4 w-4" />
                </button>
            </header>
            <div className="min-h-0 flex-1 overflow-auto px-4 py-3 text-sm text-slate-700">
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
    const files = pkg.files.slice(0, 120)
    const cohesion = packageCohesion(pkg.spread)
    return (
        <section className="space-y-3">
            <MetricGrid
                items={[
                    ['内聚性', `${cohesion.score}%`],
                    ['文件', pkg.fileCount || pkg.files.length],
                    ['岛屿', pkg.islandCount],
                    ['分散度', cohesion.spreadPct + '%'],
                    ['符号', pkg.files.reduce((sum, f) => sum + f.symbolCount, 0)],
                ]}
            />
            <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="flex items-center justify-between gap-3">
                    <div>
                        <div className="text-xs font-semibold" style={{ color: cohesion.color }}>
                            {cohesion.verdict}
                        </div>
                        <div className="mt-1 text-xs leading-5 text-slate-500">
                            分散度越高代表文件越分散，内聚性越低；这个指标来自该包文件在地图布局中的跨度。
                        </div>
                    </div>
                    <div className="shrink-0 text-right">
                        <div className="text-lg font-semibold" style={{ color: cohesion.color }}>
                            {cohesion.score}%
                        </div>
                        <div className="text-[10px] text-slate-400">内聚性</div>
                    </div>
                </div>
            </div>
            <div>
                <SectionTitle>文件结构</SectionTitle>
                <div className="mt-2 max-h-72 overflow-auto rounded border border-slate-200">
                    {files.map((file) => (
                        <div key={file.id} className="flex items-center gap-2 border-b border-slate-100 px-2 py-1.5 last:border-b-0">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: file.color || pkg.color || '#94a3b8' }} />
                            <span className="min-w-0 flex-1 truncate text-xs text-slate-700" title={file.id}>{file.id}</span>
                            <span className="shrink-0 text-[11px] text-slate-400">{file.symbolCount}</span>
                        </div>
                    ))}
                    {pkg.files.length > files.length && <div className="px-2 py-1.5 text-xs text-slate-400">还有 {pkg.files.length - files.length} 个文件未展开</div>}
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
    return (
        <section className="space-y-3">
            <MetricGrid
                items={[
                    ['符号', file.symbolCount],
                    ['LOC', file.loc],
                    ['内部点', fileGraph.status === 'ready' ? fileGraph.data.internal_count : '-'],
                    ['外部点', fileGraph.status === 'ready' ? fileGraph.data.external_count : '-'],
                ]}
            />
            <SymbolList symbols={file.symbols.slice(0, 80)} onPickSymbol={onPickSymbol} />
            <div>
                <SectionTitle>完整内容</SectionTitle>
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
    const relations = [...symbol.outgoing, ...symbol.incoming]
    return (
        <section className="space-y-3">
            <MetricGrid
                items={[
                    ['类型', symbol.kind || '-'],
                    ['LOC', symbol.loc || '-'],
                    ['入边', symbol.incoming.length],
                    ['出边', symbol.outgoing.length],
                ]}
            />
            <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <div className="truncate">文件：{file?.id || symbol.fileId}</div>
                {(symbol.startLine || symbol.endLine) && <div>行号：{symbol.startLine || '-'} - {symbol.endLine || '-'}</div>}
                {symbol.isContainer && <div>成员：{symbol.memberCount || 0}</div>}
            </div>
            <div>
                <SectionTitle>关系路径</SectionTitle>
                <div className="mt-2 space-y-2">
                    {relations.length === 0 && <EmptyLine>当前地图上下文没有一跳关系。</EmptyLine>}
                    {relations.slice(0, 80).map((rel) => (
                        <button
                            key={rel.id}
                            type="button"
                            onClick={() => onPickSymbol(rel.otherId)}
                            className="block w-full rounded border border-slate-200 px-3 py-2 text-left hover:border-slate-300 hover:bg-slate-50"
                        >
                            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                                <span className={`rounded px-1.5 py-0.5 text-[10px] ${rel.direction === 'out' ? 'bg-orange-50 text-orange-700' : 'bg-blue-50 text-blue-700'}`}>
                                    {rel.direction === 'out' ? '出' : '入'}
                                </span>
                                <span>{rel.type}</span>
                            </div>
                            <div className="mt-1 truncate text-xs text-slate-600">{`${rel.from} -> ${rel.to}`}</div>
                            {typeof rel.pathSegmentCount === 'number' && (
                                <div className="mt-1 text-xs text-slate-500">道路段：{rel.pathSegmentCount}</div>
                            )}
                            <div className="mt-1 text-xs text-slate-500">{rel.explanation}</div>
                        </button>
                    ))}
                </div>
            </div>
            <div>
                <SectionTitle>源码片段</SectionTitle>
                <SymbolSourceSnippet content={content} symbol={symbol} />
            </div>
        </section>
    )
}

function SymbolList({ symbols, onPickSymbol }: { symbols: GraphInfoSymbol[]; onPickSymbol: (id: string) => void }) {
    return (
        <div>
            <SectionTitle>文件符号</SectionTitle>
            <div className="mt-2 max-h-56 overflow-auto rounded border border-slate-200">
                {symbols.length === 0 && <EmptyLine>暂无符号。</EmptyLine>}
                {symbols.map((sym) => (
                    <button
                        key={sym.id}
                        type="button"
                        onClick={() => onPickSymbol(sym.id)}
                        className="flex w-full items-center gap-2 border-b border-slate-100 px-2 py-1.5 text-left last:border-b-0 hover:bg-slate-50"
                    >
                        <KindBadge kind={sym.kind} />
                        <span className="min-w-0 flex-1 truncate text-xs text-slate-700">{sym.name}</span>
                        <span className="shrink-0 text-[11px] text-slate-400">{sym.loc || 0} LOC</span>
                    </button>
                ))}
            </div>
        </div>
    )
}

function InsightBlock({ state, onRefresh }: { state: LoadState<GraphMapInsightResponse>; onRefresh: () => void }) {
    return (
        <section className="mt-4 border-t border-slate-200 pt-3">
            <div className="mb-2 flex items-center justify-between">
                <SectionTitle>说明</SectionTitle>
                {state.status === 'ready' && (
                    <span className="text-[11px] text-slate-400">
                        {state.data.cached ? '缓存' : '新生成'} · {state.data.source}
                    </span>
                )}
            </div>
            {(state.status === 'loading' || state.status === 'idle') && (
                <div className="flex items-center gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-3 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    正在加载说明
                </div>
            )}
            {state.status === 'error' && (
                <button type="button" onClick={onRefresh} className="flex w-full items-center gap-2 rounded border border-rose-200 bg-rose-50 px-3 py-3 text-left text-xs text-rose-700">
                    <AlertTriangle className="h-4 w-4" />
                    {state.error}
                </button>
            )}
            {state.status === 'ready' && (
                <div className="whitespace-pre-wrap rounded border border-slate-200 bg-white px-3 py-2 text-xs leading-5 text-slate-700">
                    {state.data.answer}
                </div>
            )}
        </section>
    )
}

function FileContentBlock({ content }: { content: LoadState<FileContentResponse> }) {
    if (content.status === 'loading' || content.status === 'idle') {
        return <LoadingLine>正在加载文件内容</LoadingLine>
    }
    if (content.status === 'error') {
        return <ErrorLine>{content.error}</ErrorLine>
    }
    const data = content.data!
    if (data.is_binary) {
        return <EmptyLine>二进制文件，无法直接预览文本。</EmptyLine>
    }
    return (
        <pre className="mt-2 max-h-80 overflow-auto rounded border border-slate-200 bg-slate-950 p-3 text-[11px] leading-4 text-slate-100">
            {data.content}
        </pre>
    )
}

function SymbolSourceSnippet({ content, symbol }: { content: LoadState<FileContentResponse>; symbol: GraphInfoSymbol }) {
    if (content.status === 'loading' || content.status === 'idle') return <LoadingLine>正在加载源码片段</LoadingLine>
    if (content.status === 'error') return <ErrorLine>{content.error}</ErrorLine>
    const data = content.data!
    if (data.is_binary) return <EmptyLine>二进制文件，无法显示源码片段。</EmptyLine>
    const lines = data.content.split('\n')
    const start = Math.max(1, symbol.startLine || 1)
    const end = Math.min(lines.length, Math.max(start, symbol.endLine || start))
    const from = Math.max(1, start - 2)
    const to = Math.min(lines.length, end + 2)
    const snippet = lines.slice(from - 1, to).map((line, i) => `${String(from + i).padStart(4, ' ')}  ${line}`).join('\n')
    return <pre className="mt-2 max-h-56 overflow-auto rounded border border-slate-200 bg-slate-950 p-3 text-[11px] leading-4 text-slate-100">{snippet}</pre>
}

function MetricGrid({ items }: { items: Array<[string, string | number]> }) {
    const cols = items.length >= 5 ? 'grid-cols-5' : 'grid-cols-4'
    return (
        <div className={`grid ${cols} gap-2`}>
            {items.map(([label, value]) => (
                <div key={label} className="rounded border border-slate-200 bg-slate-50 px-2 py-2">
                    <div className="truncate text-[10px] text-slate-400">{label}</div>
                    <div className="mt-0.5 truncate text-xs font-semibold text-slate-800">{value}</div>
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
    return <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded bg-slate-100 px-1 text-[10px] font-semibold text-slate-600">{kind.slice(0, 1) || '?'}</span>
}

function SectionTitle({ children }: { children: ReactNode }) {
    return <div className="text-xs font-semibold uppercase text-slate-500">{children}</div>
}

function LoadingLine({ children }: { children: ReactNode }) {
    return <div className="mt-2 flex items-center gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />{children}</div>
}

function ErrorLine({ children }: { children: ReactNode }) {
    return <div className="mt-2 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{children}</div>
}

function EmptyLine({ children }: { children: ReactNode }) {
    return <div className="px-3 py-2 text-xs text-slate-400">{children}</div>
}

function buildInsightContext(entity: GraphInfoEntity, content?: FileContentResponse, fileGraph?: FileGraphResponse) {
    if (entity.kind === 'package') {
        const cohesion = packageCohesion(entity.pkg.spread)
        const files = entity.pkg.files.slice(0, 80).map((file) => ({
            path: file.id,
            symbols: file.symbolCount,
            loc: file.loc,
        }))
        return {
            summary: `包 ${entity.pkg.id} 包含 ${entity.pkg.fileCount || entity.pkg.files.length} 个文件，分布在 ${entity.pkg.islandCount} 个色块岛屿中。`,
            facts: [
                `文件数：${entity.pkg.fileCount || entity.pkg.files.length}`,
                `岛屿数：${entity.pkg.islandCount}`,
                `内聚性：${cohesion.score}%（${cohesion.verdict}）`,
                `分散度：${cohesion.spreadPct}%`,
                `符号数：${entity.pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)}`,
            ],
            files,
        }
    }
    if (entity.kind === 'file') {
        return {
            summary: `文件 ${entity.file.id} 属于 ${entity.file.packageId || '未知包'}，当前地图上下文中有 ${entity.file.symbolCount} 个符号。`,
            facts: [
                `包：${entity.file.packageId || '-'}`,
                `符号数：${entity.file.symbolCount}`,
                `LOC：${entity.file.loc}`,
                `文件行数：${content?.line_count ?? '-'}`,
                `文件图内部点：${fileGraph?.internal_count ?? '-'}`,
                `文件图外部点：${fileGraph?.external_count ?? '-'}`,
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
        summary: `符号 ${entity.symbol.name} 是 ${entity.symbol.kind || '未知类型'}，位于 ${entity.symbol.fileId}。`,
        facts: [
            `类型：${entity.symbol.kind || '-'}`,
            `文件：${entity.symbol.fileId}`,
            `行号：${entity.symbol.startLine || '-'}-${entity.symbol.endLine || '-'}`,
            `入边：${entity.symbol.incoming.length}`,
            `出边：${entity.symbol.outgoing.length}`,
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

function packageCohesion(spread: number): { score: number; spreadPct: number; verdict: string; color: string } {
    const normalized = Number.isFinite(spread) ? Math.max(0, Math.min(1, spread)) : 0
    const spreadPct = Math.round(normalized * 100)
    const score = Math.max(0, Math.min(100, 100 - spreadPct))
    if (normalized >= 0.45) {
        return { score, spreadPct, verdict: '功能分散 · 内聚低', color: '#dc2626' }
    }
    if (normalized >= 0.18) {
        return { score, spreadPct, verdict: '中等内聚', color: '#d97706' }
    }
    return { score, spreadPct, verdict: '内聚好 · 文件抱团', color: '#16a34a' }
}
