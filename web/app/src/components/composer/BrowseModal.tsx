'use client'

import { useEffect, useMemo, useState } from 'react'
import {
    ArrowRight,
    AtSign,
    BookOpen,
    CheckCircle2,
    Code2,
    FileText,
    GitBranch,
    Image as ImageIcon,
    Layers3,
    Loader2,
    PenTool,
    Search,
    Sparkles,
    X,
} from 'lucide-react'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'
import { cn } from '@/lib/utils'
import { useCandidates, type GroupedCandidate } from './useCandidates'
import type { ComposerReference, ReferenceKindConfig } from './types'

/**
 * BrowseModal — the "浏览全部…" escape hatch (ADR 0015 §九, second level).
 *
 * 切片 5 升级：由「kind 切换 + 平列表」改为**左列表 + 右全预览**，对齐 doc 既有
 * 「选源模态」观感。预览栏按焦点项 kind 渲染——图集→缩略图/源码、文档→markdown
 * 摘要、范式→body 一段、codeset→meta。预览数据**全部来自候选 fetcher 已内联进
 * `item.meta` 的字段**，零额外 detail API（见各 *Registry 的 fetcher）。
 */

type Props = {
    open: boolean
    onClose: () => void
    referenceKinds: ReferenceKindConfig[]
    engine?: string
    /** Confirm a reference; Composer dedups + appends to the tray. */
    onPick: (ref: ComposerReference) => void
    title: string
    searchPlaceholder: string
    emptyLabel: string
    loadingLabel: string
    previewEmptyLabel: string
    noPreviewLabel: string
    insertLabel: string
    wordsLabel: string
}

export function BrowseModal({
    open,
    onClose,
    referenceKinds,
    engine,
    onPick,
    title,
    searchPlaceholder,
    emptyLabel,
    loadingLabel,
    previewEmptyLabel,
    noPreviewLabel,
    insertLabel,
    wordsLabel,
}: Props) {
    const [activeKind, setActiveKind] = useState(referenceKinds[0]?.kind)
    const [query, setQuery] = useState('')
    const [focusKey, setFocusKey] = useState<string | null>(null)

    // Reset kind when the registry changes / modal re-opens with a different set.
    useEffect(() => {
        if (open) {
            setActiveKind((prev) =>
                prev && referenceKinds.some((cfg) => cfg.kind === prev)
                    ? prev
                    : referenceKinds[0]?.kind,
            )
        }
    }, [open, referenceKinds])

    // Scope candidate fetch to the single active kind for browse-all clarity.
    const activeConfig = useMemo(
        () => referenceKinds.filter((c) => c.kind === activeKind),
        [referenceKinds, activeKind],
    )
    const { candidates, loading } = useCandidates(activeConfig, query, { engine, pageSize: 30 })

    const keyOf = (c: GroupedCandidate) => `${c.kind}:${c.item.id}`

    // Keep a valid focus as the list changes; default to the first row.
    useEffect(() => {
        if (candidates.length === 0) {
            setFocusKey(null)
            return
        }
        setFocusKey((prev) =>
            prev && candidates.some((c) => keyOf(c) === prev) ? prev : keyOf(candidates[0]),
        )
    }, [candidates])

    const kindLabel = (k: ReferenceKindConfig['kind']) =>
        referenceKinds.find((c) => c.kind === k)?.label ?? k
    const activeKindLabel = activeKind ? kindLabel(activeKind) : title

    const focused = useMemo(
        () => candidates.find((c) => keyOf(c) === focusKey) ?? null,
        [candidates, focusKey],
    )

    if (!open) return null

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 p-3 backdrop-blur-sm sm:p-4"
            onMouseDown={onClose}
        >
            <div
                className="flex h-[min(780px,88vh)] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-950 shadow-2xl shadow-slate-900/20"
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-5">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-950">
                            <span className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700">
                                <AtSign className="h-4 w-4" />
                            </span>
                            <span className="truncate">{title}</span>
                        </div>
                    </div>
                    <button
                        type="button"
                        aria-label="关闭"
                        onClick={onClose}
                        className="rounded-md border border-slate-200 p-1.5 text-slate-500 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
                    <aside className="flex max-h-28 shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50/80 p-3 lg:max-h-none lg:w-56 lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r">
                        <div className="hidden px-2 pb-1 text-[11px] font-medium text-slate-500 lg:block">
                            Resource type
                        </div>
                        {referenceKinds.map((cfg) => {
                            const active = cfg.kind === activeKind
                            return (
                                <button
                                    key={cfg.kind}
                                    type="button"
                                    onClick={() => {
                                        setActiveKind(cfg.kind)
                                        setFocusKey(null)
                                    }}
                                    className={cn(
                                        'group flex min-w-40 items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm transition lg:min-w-0',
                                        active
                                            ? 'border-emerald-200 bg-emerald-50 text-slate-950 shadow-sm shadow-emerald-100/70'
                                            : 'border-transparent text-slate-600 hover:border-slate-200 hover:bg-white hover:text-slate-950',
                                    )}
                                >
                                    <span
                                        className={cn(
                                            'flex h-7 w-7 shrink-0 items-center justify-center rounded-md border',
                                            active
                                                ? 'border-emerald-200 bg-white text-emerald-700'
                                                : 'border-slate-200 bg-white text-slate-500 group-hover:text-slate-800',
                                        )}
                                    >
                                        {cfg.icon ?? kindFallbackIcon(cfg.kind)}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[13px] font-medium">
                                            {cfg.label}
                                        </span>
                                        <span className="block truncate text-[11px] text-slate-500">
                                            {kindDescription(cfg.kind)}
                                        </span>
                                    </span>
                                    {active ? (
                                        <span className="rounded border border-emerald-200 bg-white px-1.5 py-0.5 text-[11px] text-emerald-700">
                                            {loading ? '...' : candidates.length}
                                        </span>
                                    ) : null}
                                </button>
                            )
                        })}
                    </aside>

                    <section className="flex min-h-0 flex-1 flex-col border-b border-slate-200 bg-white lg:w-[36%] lg:max-w-md lg:border-b-0 lg:border-r">
                        <div className="border-b border-slate-200 p-3">
                            <label className="relative block">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <input
                                    autoFocus
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder={searchPlaceholder}
                                    className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                                />
                            </label>
                            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                <span className="truncate">
                                    {activeKindLabel} · {loading ? loadingLabel : `${candidates.length} results`}
                                </span>
                                {loading && candidates.length > 0 ? (
                                    <span className="inline-flex items-center gap-1 text-emerald-700">
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                        Syncing
                                    </span>
                                ) : null}
                            </div>
                        </div>

                        <div className="min-h-0 flex-1 overflow-auto p-2">
                            {loading && candidates.length === 0 ? (
                                <div className="space-y-2 p-1" aria-label={loadingLabel}>
                                    {[0, 1, 2, 3, 4].map((i) => (
                                        <div
                                            key={i}
                                            className="h-[52px] animate-pulse rounded-md border border-slate-200 bg-slate-100"
                                        />
                                    ))}
                                </div>
                            ) : candidates.length === 0 ? (
                                <div className="flex min-h-48 flex-col items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
                                    <Search className="mb-3 h-5 w-5 text-slate-400" />
                                    <div className="text-sm font-medium text-slate-700">
                                        {emptyLabel}
                                    </div>
                                    {query ? (
                                        <button
                                            type="button"
                                            onClick={() => setQuery('')}
                                            className="mt-3 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                                        >
                                            Clear search
                                        </button>
                                    ) : null}
                                </div>
                            ) : (
                                candidates.map((c) => {
                                    const k = keyOf(c)
                                    const sub = c.item.meta?.sub ?? c.item.meta?.engine
                                    const active = k === focusKey
                                    return (
                                        <button
                                            key={k}
                                            type="button"
                                            onClick={() => setFocusKey(k)}
                                            onDoubleClick={() => {
                                                onPick({
                                                    kind: c.kind,
                                                    id: c.item.id,
                                                    label: c.item.name,
                                                })
                                                onClose()
                                            }}
                                            className={cn(
                                            'mb-1 flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left text-sm transition',
                                            active
                                                    ? 'border-emerald-200 bg-emerald-50 text-slate-950'
                                                    : 'border-transparent text-slate-700 hover:border-slate-200 hover:bg-slate-50',
                                            )}
                                        >
                                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-500">
                                                {kindFallbackIcon(c.kind)}
                                            </span>
                                            <span className="min-w-0 flex-1 py-0.5">
                                                <span className="block truncate text-[13px] font-medium">
                                                    {c.item.name}
                                                </span>
                                                {sub ? (
                                                    <span className="block truncate text-[11px] text-slate-500">
                                                        {String(sub)}
                                                    </span>
                                                ) : null}
                                            </span>
                                            {active ? (
                                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                            ) : (
                                                <ArrowRight className="h-4 w-4 shrink-0 text-slate-300" />
                                            )}
                                        </button>
                                    )
                                })
                            )}
                        </div>
                    </section>

                    <section className="min-h-0 flex-1 overflow-hidden bg-slate-50/70">
                        {focused ? (
                            <Preview
                                candidate={focused}
                                kindLabel={kindLabel(focused.kind)}
                                noPreviewLabel={noPreviewLabel}
                                insertLabel={insertLabel}
                                wordsLabel={wordsLabel}
                                onInsert={() => {
                                    onPick({
                                        kind: focused.kind,
                                        id: focused.item.id,
                                        label: focused.item.name,
                                    })
                                    onClose()
                                }}
                            />
                        ) : (
                            <div className="flex h-full min-h-64 flex-col items-center justify-center px-4 text-center text-sm text-slate-500">
                                <Layers3 className="mb-3 h-6 w-6 text-slate-300" />
                                <div>{previewEmptyLabel}</div>
                            </div>
                        )}
                    </section>
                </div>
            </div>
        </div>
    )
}

function truncate(s: string | undefined, n: number): string | undefined {
    if (!s) return undefined
    const t = s.trim()
    return t.length > n ? `${t.slice(0, n)}…` : t
}

function kindFallbackIcon(kind: ReferenceKindConfig['kind']) {
    switch (kind) {
        case 'codeset':
            return <Code2 className="h-4 w-4" />
        case 'diagram_set':
            return <GitBranch className="h-4 w-4" />
        case 'document':
            return <BookOpen className="h-4 w-4" />
        case 'writing_paradigm':
            return <PenTool className="h-4 w-4" />
        case 'diagram_paradigm':
            return <Sparkles className="h-4 w-4" />
        case 'file':
            return <FileText className="h-4 w-4" />
        case 'symbol':
            return <Layers3 className="h-4 w-4" />
        default:
            return <AtSign className="h-4 w-4" />
    }
}

function kindDescription(kind: ReferenceKindConfig['kind']) {
    switch (kind) {
        case 'codeset':
            return 'Project context'
        case 'diagram_set':
            return 'Rendered diagram'
        case 'document':
            return 'Markdown source'
        case 'writing_paradigm':
            return 'Writing pattern'
        case 'diagram_paradigm':
            return 'Diagram pattern'
        case 'file':
            return 'Repository file'
        case 'symbol':
            return 'Code symbol'
        default:
            return 'Reference'
    }
}

const RENDERABLE_DIAGRAM_ENGINES = new Set(['mermaid', 'graphviz', 'd2', 'plantuml'])

export function isRenderableDiagramEngine(engine: unknown): engine is GraphEngine {
    return typeof engine === 'string' && RENDERABLE_DIAGRAM_ENGINES.has(engine)
}

function Preview({
    candidate,
    kindLabel,
    noPreviewLabel,
    insertLabel,
    wordsLabel,
    onInsert,
}: {
    candidate: GroupedCandidate
    kindLabel: string
    noPreviewLabel: string
    insertLabel: string
    wordsLabel: string
    onInsert: () => void
}) {
    const { kind, item } = candidate
    const meta = item.meta ?? {}
    // 缩略图：图集端点把 base64/url 内联到 meta.thumbnail。
    const thumb = meta.thumbnail
    // 预览正文：document.markdown / writing_paradigm.body_markdown / diagram_set.source。
    const body = meta.preview ?? meta.source
    const bodyText = typeof body === 'string' ? body : ''
    const desc = meta.description
    const renderableEngine = isRenderableDiagramEngine(meta.engine) ? meta.engine : null
    const canRenderDiagram =
        kind === 'diagram_set' &&
        bodyText.trim().length > 0 &&
        renderableEngine != null
    const shouldRenderImage = Boolean(thumb) && !canRenderDiagram

    const hasPreview = Boolean(canRenderDiagram || shouldRenderImage || body || desc || meta.engine || meta.sub || meta.count != null)

    return (
        <div className="flex h-full flex-col">
            <div className="border-b border-slate-200 bg-white px-4 py-3">
                <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-emerald-700">
                        {kindFallbackIcon(kind)}
                    </span>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-emerald-700">
                                {kindLabel}
                            </span>
                            {meta.engine ? (
                                <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-500">
                                    {String(meta.engine)}
                                </span>
                            ) : null}
                        </div>
                        <div className="mt-2 break-words text-base font-semibold leading-snug text-slate-950">
                            {item.name}
                        </div>
                        {meta.sub && meta.sub !== meta.engine ? (
                            <div className="mt-1 break-words text-xs text-slate-500">{String(meta.sub)}</div>
                        ) : null}
                    </div>
                </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto px-4 py-3">
                {desc ? (
                    <p className="mb-3 whitespace-pre-wrap rounded-md border border-slate-200 bg-white p-3 text-sm leading-relaxed text-slate-700">
                        {String(desc)}
                    </p>
                ) : null}

                {/* 图集源码即时渲染：避免把缺失/过期 thumbnail URL 渲成破图。 */}
                {canRenderDiagram ? (
                    <div className="mb-3 h-64 w-full overflow-hidden rounded-md border border-slate-200 bg-white">
                        <GraphRenderer
                            engine={renderableEngine}
                            source={bodyText}
                            interactionMode="static"
                            errorMode="summary"
                            fit
                            className="h-full w-full rounded-none border-0 bg-white"
                        />
                    </div>
                ) : null}

                {/* 非图集或不可即时渲染资源才使用 thumbnail 图片。 */}
                {shouldRenderImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={String(thumb)}
                        alt={item.name}
                        className="mb-3 max-h-64 w-full rounded-md border border-slate-200 bg-white object-contain"
                    />
                ) : null}

                {meta.count != null ? (
                    <div className="mb-3 inline-flex rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500">
                        {meta.count} {wordsLabel}
                    </div>
                ) : null}

                {/* markdown / body / 源码片段 */}
                {body ? (
                    <pre className="max-h-[360px] overflow-auto whitespace-pre-wrap break-words rounded-md border border-slate-200 bg-white p-3 font-mono text-[11px] leading-relaxed text-slate-700">
                        {truncate(bodyText, kind === 'diagram_set' ? 1200 : 900)}
                    </pre>
                ) : null}

                {!hasPreview ? (
                    <div className="flex min-h-48 flex-col items-center justify-center rounded-md border border-dashed border-slate-200 bg-white px-4 text-center text-sm text-slate-500">
                        <ImageIcon className="mb-3 h-5 w-5 text-slate-300" />
                        {noPreviewLabel}
                    </div>
                ) : null}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3">
                <div className="min-w-0 text-[11px] text-slate-500">
                    {kindLabel}
                </div>
                <button
                    type="button"
                    onClick={onInsert}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                    <AtSign className="h-3.5 w-3.5" />
                    {insertLabel}
                </button>
            </div>
        </div>
    )
}
