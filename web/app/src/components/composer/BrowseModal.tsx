'use client'

import { useEffect, useMemo, useState } from 'react'
import { AtSign, Loader2, X } from 'lucide-react'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'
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
            setActiveKind((prev) => prev ?? referenceKinds[0]?.kind)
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

    const focused = useMemo(
        () => candidates.find((c) => keyOf(c) === focusKey) ?? null,
        [candidates, focusKey],
    )

    if (!open) return null

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onMouseDown={onClose}
        >
            <div
                className="flex h-[70vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-border bg-background shadow-xl"
                onMouseDown={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                        <AtSign className="h-4 w-4" />
                        {title}
                    </span>
                    <button
                        type="button"
                        aria-label="关闭"
                        onClick={onClose}
                        className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* kind 切换 */}
                {referenceKinds.length > 1 ? (
                    <div className="flex flex-wrap gap-1 border-b border-border px-4 py-2">
                        {referenceKinds.map((cfg) => (
                            <button
                                key={cfg.kind}
                                type="button"
                                onClick={() => {
                                    setActiveKind(cfg.kind)
                                    setFocusKey(null)
                                }}
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
                                    cfg.kind === activeKind
                                        ? 'border-foreground/30 bg-foreground/10 text-foreground'
                                        : 'border-border text-muted-foreground hover:bg-muted'
                                }`}
                            >
                                {cfg.icon}
                                {cfg.label}
                            </button>
                        ))}
                    </div>
                ) : null}

                <div className="border-b border-border px-4 py-2">
                    <input
                        autoFocus
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={searchPlaceholder}
                        className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                    />
                </div>

                {/* 左列表 + 右预览 */}
                <div className="flex min-h-0 flex-1">
                    <div className="min-h-0 w-1/2 overflow-auto border-r border-border py-1">
                        {loading && candidates.length === 0 ? (
                            <div className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground">
                                <Loader2 className="h-4 w-4 animate-spin" /> {loadingLabel}
                            </div>
                        ) : candidates.length === 0 ? (
                            <div className="px-4 py-4 text-sm text-muted-foreground">{emptyLabel}</div>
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
                                            onPick({ kind: c.kind, id: c.item.id, label: c.item.name })
                                            onClose()
                                        }}
                                        className={`flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-muted ${
                                            active ? 'bg-muted' : ''
                                        }`}
                                    >
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate">{c.item.name}</span>
                                            {sub ? (
                                                <span className="block truncate text-[11px] text-muted-foreground">
                                                    {sub}
                                                </span>
                                            ) : null}
                                        </span>
                                    </button>
                                )
                            })
                        )}
                    </div>

                    {/* 右预览栏 */}
                    <div className="min-h-0 w-1/2 overflow-auto">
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
                            <div className="flex h-full items-center justify-center px-4 text-sm text-muted-foreground">
                                {previewEmptyLabel}
                            </div>
                        )}
                    </div>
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
            <div className="min-h-0 flex-1 overflow-auto px-4 py-3">
                <div className="mb-1 flex items-center gap-2">
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                        {kindLabel}
                    </span>
                    {meta.engine ? (
                        <span className="text-[11px] text-muted-foreground">{meta.engine}</span>
                    ) : null}
                </div>
                <div className="mb-2 break-words text-sm font-medium">{item.name}</div>

                {meta.sub && meta.sub !== meta.engine ? (
                    <div className="mb-2 text-xs text-muted-foreground">{meta.sub}</div>
                ) : null}

                {/* 图集源码即时渲染：避免把缺失/过期 thumbnail URL 渲成破图。 */}
                {canRenderDiagram ? (
                    <div className="mb-3 h-44 w-full overflow-hidden rounded-md border border-border bg-muted/20">
                        <GraphRenderer
                            engine={renderableEngine}
                            source={bodyText}
                            interactionMode="static"
                            errorMode="summary"
                            fit
                            className="h-full w-full rounded-none border-0 bg-transparent"
                        />
                    </div>
                ) : null}

                {/* 非图集或不可即时渲染资源才使用 thumbnail 图片。 */}
                {shouldRenderImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={String(thumb)}
                        alt={item.name}
                        className="mb-3 max-h-44 w-full rounded-md border border-border object-contain"
                    />
                ) : null}

                {desc ? <p className="mb-2 whitespace-pre-wrap text-xs text-foreground/80">{desc}</p> : null}

                {meta.count != null ? (
                    <div className="mb-2 text-[11px] text-muted-foreground">
                        {meta.count} {wordsLabel}
                    </div>
                ) : null}

                {/* markdown / body / 源码片段 */}
                {body ? (
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-muted/40 p-2 text-[11px] leading-relaxed text-foreground/80">
                        {truncate(body, kind === 'diagram_set' ? 1200 : 800)}
                    </pre>
                ) : null}

                {!hasPreview ? (
                    <div className="text-xs text-muted-foreground">{noPreviewLabel}</div>
                ) : null}
            </div>

            <div className="border-t border-border px-4 py-2">
                <button
                    type="button"
                    onClick={onInsert}
                    className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-xs font-medium text-background hover:opacity-90"
                >
                    <AtSign className="h-3.5 w-3.5" />
                    {insertLabel}
                </button>
            </div>
        </div>
    )
}
