'use client'

import { useRef, useState, useEffect } from 'react'
import { Pencil, RefreshCcw } from 'lucide-react'
import { ENGINE_REGISTRY, type RegisteredEngineId } from '../../lib/engines/registry'
import type { DiagramSetRow } from '../../hooks/useDiagramSets'
import { cn } from '@/lib/utils'
import { fetchApiBlob, resolveApiBase } from '@/lib/api'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'

/**
 * 缩略图字段（task 202605210841）是服务端 DTO 给出的相对 API 路径
 * `/diagrams/<id>/thumbnail?v=<ts>`，需拼上 API base 才能被 <img> 加载。
 * 对历史上可能存在的绝对 URL 做兼容直返。
 */
function resolveThumbnailUrl(thumbnail: string): string {
    if (/^https?:\/\//i.test(thumbnail)) return thumbnail
    return `${resolveApiBase()}${thumbnail}`
}

function resolveThumbnailApiEndpoint(thumbnail: string): string | null {
    if (!/^https?:\/\//i.test(thumbnail)) return thumbnail

    try {
        const apiBase = new URL(resolveApiBase())
        const url = new URL(thumbnail)
        const basePath = apiBase.pathname.replace(/\/+$/, '')

        if (url.origin !== apiBase.origin || !url.pathname.startsWith(`${basePath}/`)) {
            return null
        }

        return `${url.pathname.slice(basePath.length)}${url.search}`
    } catch {
        return null
    }
}

// GraphRenderer 当前只支持 4 个 DSL 引擎；excalidraw / drawio 是 JSON 文件，
// 它们没有 server-side / client-side 渲染管线，继续走彩色 tint 占位。
const RENDERABLE_ENGINES: ReadonlySet<string> = new Set(['mermaid', 'graphviz', 'd2', 'plantuml'])

type Props = {
    diagram: DiagramSetRow
    /** Insert source into the current Draw V3 editor (left rail use). */
    onInsert?: (engine: string, source: string) => void
    /** Trigger a re-index (management page use). */
    onReindex?: (id: string) => void
    /** Open detail / edit drawer (management page use). */
    onEdit?: (id: string) => void
    /** When true, action buttons render compactly without text labels (left-rail row mode). */
    compact?: boolean
}

/** 引擎 ID → 顶部 thumbnail 渐变 tint。与 DiagramLibrary 一致，方便瞬间识别。 */
const ENGINE_TINT: Record<string, string> = {
    mermaid: 'from-rose-100 to-rose-50',
    plantuml: 'from-sky-100 to-sky-50',
    graphviz: 'from-violet-100 to-violet-50',
    d2: 'from-emerald-100 to-emerald-50',
    markmap: 'from-fuchsia-100 to-fuchsia-50',
    excalidraw: 'from-neutral-100 to-neutral-50',
    drawio: 'from-slate-200 to-slate-50',
}

/** DiagramCard —— /diagram-sets 管理页 (grid 模式) + DiagramLibrary modal (compact 行模式)。
 *
 * 视觉对齐 ai-draw-nexus 风格：
 *  · grid 模式：rounded-xl 卡，顶部 thumbnail 区（有 thumbnail 用 img；无则引擎彩色 tint + icon），
 *    下方 name + engine chip + description + tag chips；hover 轻浮 + 软阴影
 *  · compact 模式：保留原本横排紧凑行（左栏要塞很多条），但配色统一到 design token */
export function DiagramCard({ diagram, onInsert, onReindex, onEdit, compact }: Props) {
    const userTags = diagram.tags.filter((t) => t.namespace === 'user').slice(0, 4)
    const autoTags = diagram.tags.filter((t) => t.namespace === 'auto').slice(0, 3)
    const adapter = ENGINE_REGISTRY[diagram.engine as RegisteredEngineId]
    const Icon = adapter?.icon
    const tint = ENGINE_TINT[diagram.engine] ?? 'from-muted to-background'

    const buttonRef = useRef<HTMLButtonElement>(null)
    const [hasBeenSeen, setHasBeenSeen] = useState(false)
    const [authedThumbUrl, setAuthedThumbUrl] = useState<string | null>(null)
    // 缩略图加载失败后落到既有客户端渲染 / 占位兜底分支。
    const [thumbFailed, setThumbFailed] = useState(false)
    const shouldLoadAuthedThumb = !!diagram.thumbnail && diagram.source_kind !== 'builtin' && !thumbFailed && hasBeenSeen

    // diagram.thumbnail 变化时重置失败标记，避免列表虚拟化复用卡片时残留旧状态。
    useEffect(() => {
        setThumbFailed(false)
        setAuthedThumbUrl(null)
    }, [diagram.id, diagram.thumbnail, diagram.source_kind])

    // Lazy render observer must sit before any early return so React's hook
    // call order stays identical across compact / grid paths (Rules of Hooks).
    // The observer is a no-op when buttonRef is null (compact path doesn't
    // assign the ref), so the early disconnect in cleanup is harmless.
    useEffect(() => {
        const el = buttonRef.current
        if (!el) return
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setHasBeenSeen(true)
                    observer.disconnect()
                }
            },
            // rootMargin 预热：在卡片进入视口前 400px 就开始渲染，滚动时
            // 缩略图已就绪，消除「滑到才开渲」的空白。仅作用于客户端渲染
            // 兜底路径（task 202605210841）。
            { threshold: 0, rootMargin: '400px' },
        )
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    useEffect(() => {
        let cancelled = false
        let objectUrl: string | null = null

        setAuthedThumbUrl(null)

        if (!shouldLoadAuthedThumb || !diagram.thumbnail) {
            return () => undefined
        }

        const endpoint = resolveThumbnailApiEndpoint(diagram.thumbnail)
        if (!endpoint) {
            setThumbFailed(true)
            return () => undefined
        }

        fetchApiBlob(endpoint)
            .then(({ blob }) => {
                if (cancelled) return
                objectUrl = URL.createObjectURL(blob)
                setAuthedThumbUrl(objectUrl)
            })
            .catch(() => {
                if (!cancelled) {
                    setThumbFailed(true)
                }
            })

        return () => {
            cancelled = true
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl)
            }
        }
    }, [diagram.id, diagram.thumbnail, diagram.source_kind, shouldLoadAuthedThumb])

    if (compact) {
        // 紧凑行模式（用于左栏 panel） —— 不带 thumbnail，单行更密集
        return (
            <div className="group rounded-xl border border-black/[0.07] bg-white p-2.5 transition-colors hover:border-black/15 hover:bg-neutral-50">
                <div className="flex items-start gap-2">
                    <button
                        type="button"
                        onClick={() => onInsert?.(diagram.engine, diagram.source)}
                        disabled={!onInsert}
                        className="min-w-0 flex-1 text-left disabled:cursor-default"
                    >
                        <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium">{diagram.name}</span>
                            <span className="flex-shrink-0 rounded-full border border-black/[0.06] bg-neutral-50 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-neutral-500">
                                {diagram.engine}
                            </span>
                            {diagram.source_kind === 'builtin' ? (
                                <span className="flex-shrink-0 rounded-full border border-black/[0.06] bg-neutral-50 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-neutral-600">
                                    builtin
                                </span>
                            ) : null}
                        </div>
                        {diagram.description ? (
                            <div className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                                {diagram.description}
                            </div>
                        ) : null}
                    </button>
                    {(onEdit || onReindex) ? (
                        <div className="flex flex-shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                            {onReindex ? (
                                <button
                                    type="button"
                                    onClick={() => onReindex(diagram.id)}
                                    title="重新索引"
                                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                    <RefreshCcw size={12} />
                                </button>
                            ) : null}
                            {onEdit ? (
                                <button
                                    type="button"
                                    onClick={() => onEdit(diagram.id)}
                                    title="编辑 / 详情"
                                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                    <Pencil size={12} />
                                </button>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            </div>
        )
    }

    // Grid 模式（用于 /diagram-sets 管理页）
    // Thumbnail 优先级（task 202605190252 B）：
    //   1. diagram.thumbnail (URL) — seed/上传时显式产出，最快
    //   2. 客户端按需渲染：engine ∈ {mermaid,graphviz,d2,plantuml} → GraphRenderer
    //      static 模式 + scale-0.55，照搬 graph-templates TemplateList 的方案
    //   3. 引擎彩色 tint + icon 占位（excalidraw/drawio 或空 source）
    // builtin 继续用普通 <img> 走 public proxy；owner/ai_generated 图用 authed fetch
    // 取 blob objectURL，再交给 <img>，失败时回到 GraphRenderer fit 兜底。
    const showBuiltinThumb = !!diagram.thumbnail && diagram.source_kind === 'builtin' && !thumbFailed
    const showAuthedThumb = !!authedThumbUrl && !thumbFailed
    const showThumb = showBuiltinThumb || showAuthedThumb
    const thumbSrc = showAuthedThumb && authedThumbUrl ? authedThumbUrl : resolveThumbnailUrl(diagram.thumbnail ?? '')
    const isAuthedThumbPending = shouldLoadAuthedThumb && !authedThumbUrl && !thumbFailed
    const canRender = !showThumb && !isAuthedThumbPending && RENDERABLE_ENGINES.has(diagram.engine) && diagram.source.length > 0
    const placeholder = (
        <div className={cn('flex h-full w-full items-center justify-center bg-gradient-to-br', tint)}>
            {Icon ? (
                <Icon className="h-9 w-9 text-foreground/60" />
            ) : (
                <span className="text-xs font-medium uppercase tracking-wide text-foreground/60">
                    {diagram.engine}
                </span>
            )}
        </div>
    )

    return (
        <div className="group flex flex-col overflow-hidden rounded-xl border border-black/[0.07] bg-white transition-colors hover:border-black/15 hover:bg-neutral-50">
            <button
                ref={buttonRef}
                type="button"
                onClick={() => (onInsert ? onInsert(diagram.engine, diagram.source) : onEdit?.(diagram.id))}
                className="block aspect-[16/9] w-full overflow-hidden border-b border-border/60"
            >
                {showThumb ? (
                    /* 服务端预渲染缩略图（task 202605210841）：浏览器原生懒加载，
                       HTTP 缓存接管，二次打开秒出，无「空白→渲染」过程。owner/ai
                       图用 authed blob objectURL；onError 作对象缺失时的兜底。 */
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                        src={thumbSrc}
                        alt={diagram.name}
                        loading="lazy"
                        decoding="async"
                        onError={() => {
                            setAuthedThumbUrl(null)
                            setThumbFailed(true)
                        }}
                        className="h-full w-full bg-gray-50/70 object-contain transition dark:bg-zinc-900/60"
                    />
                ) : canRender ? (
                    hasBeenSeen ? (
                        <div className="pointer-events-none h-full w-full overflow-hidden bg-gray-50/70 dark:bg-zinc-900/60">
                            <GraphRenderer
                                engine={diagram.engine as GraphEngine}
                                source={diagram.source}
                                interactionMode="static"
                                fit
                                className="h-full w-full border-0 rounded-none bg-transparent"
                            />
                        </div>
                    ) : (
                        placeholder
                    )
                ) : (
                    placeholder
                )}
            </button>

            {/* Body */}
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 px-3 py-3">
                <div className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium" title={diagram.name}>
                        {diagram.name}
                    </span>
                    <span className="flex-shrink-0 rounded-full border border-black/[0.06] bg-neutral-50 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-neutral-500">
                        {diagram.engine}
                    </span>
                </div>
                {diagram.description ? (
                    <p className="line-clamp-2 text-[11px] text-muted-foreground">{diagram.description}</p>
                ) : (
                    <p className="line-clamp-2 text-[11px] italic text-muted-foreground/50">no description</p>
                )}
                {(userTags.length > 0 || autoTags.length > 0) ? (
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                        {userTags.map((t) => (
                            <span
                                key={`u:${t.tag}`}
                                className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary"
                                title="user tag"
                            >
                                {t.tag}
                                {t.locked ? ' 🔒' : ''}
                            </span>
                        ))}
                        {autoTags.map((t) => (
                            <span
                                key={`a:${t.tag}`}
                                className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                                title="auto namespace"
                            >
                                {t.tag}
                            </span>
                        ))}
                    </div>
                ) : null}
                {diagram.source_kind === 'builtin' ? (
                    <span className="mt-1 inline-flex w-fit items-center rounded-full border border-black/[0.06] bg-neutral-50 px-1.5 py-0.5 text-[10px] font-medium text-neutral-600">
                        builtin
                    </span>
                ) : null}
            </div>

            {/* 卡片底部 action row（仅 grid 模式 + onEdit/onReindex 有挂时显示） */}
            {(onEdit || onReindex) ? (
                <div className="flex items-center justify-end gap-1 border-t border-border/60 bg-surface-lowest/40 px-2 py-1.5">
                    {onReindex ? (
                        <button
                            type="button"
                            onClick={() => onReindex(diagram.id)}
                            title="重新索引"
                            className="rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                        >
                            <RefreshCcw size={13} />
                        </button>
                    ) : null}
                    {onEdit ? (
                        <button
                            type="button"
                            onClick={() => onEdit(diagram.id)}
                            title="编辑 / 详情"
                            className="rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                        >
                            <Pencil size={13} />
                        </button>
                    ) : null}
                </div>
            ) : null}
        </div>
    )
}
