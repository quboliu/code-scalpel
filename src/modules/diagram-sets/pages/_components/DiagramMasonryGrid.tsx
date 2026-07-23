'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCcw } from 'lucide-react'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'
import type { DiagramSetRow } from '@/components/draw/hooks/useDiagramSets'
import {
    RENDERABLE_ENGINES,
    TAG_NOISE,
    colsFor,
    diagramThumbUrl,
    engineDot,
    engineLabel,
    sourceLabel,
    tagColorForDiagram,
} from './diagram-sets-model'

export function DiagramSkeletonMasonry({ count = 9 }: { count?: number }) {
    const items = Array.from({ length: count }, (_, index) => ({
        id: `skel-${index}`,
        height: 140 + ((index * 53) % 180),
    }))
    return (
        <div className="flex items-start gap-4">
            {[0, 1, 2].map((column) => (
                <div key={column} className="flex min-w-0 flex-1 flex-col gap-4">
                    {items.filter((_, index) => index % 3 === column).map((item) => (
                        <div key={item.id} className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900" style={{ height: item.height }}>
                            <div className="h-full w-full animate-pulse bg-gray-100 dark:bg-gray-900" />
                        </div>
                    ))}
                </div>
            ))}
        </div>
    )
}

export function DiagramMasonry({
    items,
    onOpen,
    onReindex,
    selectedIds,
    onToggleSelect,
}: {
    items: DiagramSetRow[]
    onOpen: (diagram: DiagramSetRow) => void
    onReindex: (diagram: DiagramSetRow) => void
    selectedIds?: Set<string>
    onToggleSelect?: (diagram: DiagramSetRow) => void
}) {
    const ref = useRef<HTMLDivElement>(null)
    const [cols, setCols] = useState(3)

    useEffect(() => {
        const el = ref.current
        if (!el) return
        const measure = () => {
            const width = el.clientWidth
            if (width) setCols(colsFor(width))
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    const columns: DiagramSetRow[][] = Array.from({ length: cols }, () => [])
    items.forEach((diagram, index) => columns[index % cols].push(diagram))

    return (
        <div ref={ref} className="flex items-start gap-4">
            {columns.map((column, index) => (
                <div key={index} className="flex min-w-0 flex-1 flex-col gap-4">
                    {column.map((diagram) => (
                        <DiagramTile
                            key={diagram.id}
                            diagram={diagram}
                            onOpen={() => onOpen(diagram)}
                            onReindex={() => onReindex(diagram)}
                            selected={selectedIds?.has(diagram.id) ?? false}
                            onToggleSelect={onToggleSelect ? () => onToggleSelect(diagram) : undefined}
                        />
                    ))}
                </div>
            ))}
        </div>
    )
}

/**
 * DiagramListView — 瀑布流的 a11y 替代视图（T8-F）。
 * 单列、DOM 顺序 = 视觉顺序，role=list/listitem；卡片为原生 button（可聚焦，
 * Enter/Space 显式打开既有抽屉）。只做轻量行展示（引擎点/名称/来源/描述），
 * 不复制瀑布流卡片的缩略图/渲染/reindex 业务逻辑。
 */
export function DiagramListView({
    items,
    listLabel,
    onOpen,
    selectedIds,
    onToggleSelect,
}: {
    items: DiagramSetRow[]
    listLabel: string
    onOpen: (diagram: DiagramSetRow) => void
    selectedIds?: Set<string>
    onToggleSelect?: (diagram: DiagramSetRow) => void
}) {
    return (
        <div role="list" aria-label={listLabel} className="flex flex-col gap-2">
            {items.map((diagram) => (
                <div role="listitem" key={diagram.id} className="flex items-stretch gap-2">
                    {onToggleSelect ? (
                        <input
                            type="checkbox"
                            aria-label={diagram.name}
                            checked={selectedIds?.has(diagram.id) ?? false}
                            onChange={() => onToggleSelect(diagram)}
                            className="mt-4 h-4 w-4 flex-none accent-[var(--cs-accent)]"
                        />
                    ) : null}
                    <button
                        type="button"
                        onClick={() => onOpen(diagram)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                // 阻止原生激活/滚动，统一由这里触发一次打开。
                                event.preventDefault()
                                onOpen(diagram)
                            }
                        }}
                        className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-left shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cs-accent)] dark:border-gray-800 dark:bg-gray-900 ${
                            selectedIds?.has(diagram.id) ? 'ring-2 ring-[var(--cs-accent)] ring-offset-2' : ''
                        }`}
                    >
                        <span
                            aria-hidden="true"
                            className="h-2 w-2 flex-none rounded-full"
                            style={{ backgroundColor: engineDot(diagram.engine) }}
                        />
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium text-gray-900 dark:text-gray-100">
                                {diagram.name}
                            </span>
                            {diagram.description ? (
                                <span className="mt-0.5 block truncate text-xs text-gray-500">{diagram.description}</span>
                            ) : null}
                        </span>
                        <span className="flex-none text-[11px] text-gray-400">
                            {engineLabel(diagram.engine)}
                            <span className="mx-1 text-gray-300">·</span>
                            {sourceLabel(diagram.source_kind)}
                        </span>
                    </button>
                </div>
            ))}
        </div>
    )
}

function DiagramTile({ diagram, onOpen, onReindex, selected, onToggleSelect }: { diagram: DiagramSetRow; onOpen: () => void; onReindex: () => void; selected: boolean; onToggleSelect?: () => void }) {
    const thumbnail = diagramThumbUrl(diagram)
    const renderable = RENDERABLE_ENGINES.has((diagram.engine || '').toLowerCase())
    const [mode, setMode] = useState<'img' | 'render' | 'placeholder'>(thumbnail ? 'img' : renderable ? 'render' : 'placeholder')
    const [thumbnailSrc, setThumbnailSrc] = useState<string | null>(null)
    const visual = mode === 'img' || mode === 'render'

    useEffect(() => {
        if (!thumbnail) {
            setThumbnailSrc(null)
            setMode(renderable ? 'render' : 'placeholder')
            return
        }

        let active = true
        let objectUrl: string | null = null
        setMode('img')
        setThumbnailSrc(null)

        fetch(thumbnail, { credentials: 'same-origin' })
            .then((response) => {
                if (!response.ok) throw new Error(`thumbnail ${response.status}`)
                return response.blob()
            })
            .then((blob) => {
                if (!active) return
                objectUrl = URL.createObjectURL(blob)
                setThumbnailSrc(objectUrl)
            })
            .catch(() => {
                if (active) setMode(renderable ? 'render' : 'placeholder')
            })

        return () => {
            active = false
            if (objectUrl) URL.revokeObjectURL(objectUrl)
        }
    }, [renderable, thumbnail])

    return (
        <div className={`group relative w-full overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-sm transition hover:shadow-md dark:border-gray-800 dark:bg-gray-900 ${selected ? 'ring-2 ring-[var(--cs-accent)] ring-offset-2' : ''}`}>
            {onToggleSelect ? <label className="absolute left-2 top-2 z-20 flex cursor-pointer items-center gap-1 rounded bg-white/90 px-2 py-1 text-xs shadow-sm dark:bg-gray-950/90"><input type="checkbox" checked={selected} onChange={onToggleSelect} />Select</label> : null}
            <button type="button" onClick={onOpen} className="block w-full text-left">
            <div className="relative max-h-[460px] overflow-hidden">
                {mode === 'img' && thumbnailSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumbnailSrc} alt={diagram.name} loading="lazy" onError={() => setMode(renderable ? 'render' : 'placeholder')} className="block w-full bg-white" />
                ) : null}
                {mode === 'render' ? (
                    <GraphRenderer
                        engine={diagram.engine as GraphEngine}
                        source={diagram.source}
                        interactionMode="static"
                        errorMode="summary"
                        className="cdg block w-full rounded-none border-0 bg-white p-1.5"
                    />
                ) : null}
                {mode === 'placeholder' ? <DiagramPlaceholder diagram={diagram} /> : null}

                {visual ? <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent transition-opacity group-hover:opacity-0 dark:from-gray-900" /> : null}
                <span
                    onClick={(event) => {
                        event.stopPropagation()
                        onReindex()
                    }}
                    className="absolute right-2 top-2 z-10 rounded-md bg-white/85 p-1.5 text-gray-400 opacity-0 shadow-sm backdrop-blur transition hover:bg-white hover:text-gray-900 group-hover:opacity-100 dark:bg-gray-950/80 dark:hover:bg-gray-900 dark:hover:text-gray-100"
                    aria-label="Re-index"
                    title="Re-index"
                >
                    <RefreshCcw className="h-3.5 w-3.5" />
                </span>
            </div>
            {/* 常驻 meta 底条：此前藏在 hover 黑渐变里，静息态卡片没有任何标题/引擎信息，
                与 placeholder 卡形态割裂 —— 改为与卡面同语言的常驻 footer。 */}
            {visual ? (
                <div className="border-t border-gray-100 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-900">
                    <div className="truncate text-[13px] font-medium text-gray-900 dark:text-gray-100">{diagram.name}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-gray-400">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: engineDot(diagram.engine) }} />
                        {engineLabel(diagram.engine)}
                        <span className="text-gray-300">·</span>
                        {sourceLabel(diagram.source_kind)}
                    </div>
                </div>
            ) : null}
            </button>
        </div>
    )
}

function DiagramPlaceholder({ diagram }: { diagram: DiagramSetRow }) {
    const tags = diagram.tags.map((tag) => tag.tag).filter((tag) => !TAG_NOISE.has(tag.toLowerCase())).slice(0, 4)
    return (
        <div className="flex min-h-[150px] flex-col gap-2 bg-gradient-to-b from-gray-50 to-white p-4 dark:from-gray-900 dark:to-gray-950">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: engineDot(diagram.engine) }} />
                {engineLabel(diagram.engine)}
            </div>
            <div className="line-clamp-3 text-[15px] font-semibold text-gray-800 dark:text-gray-100">{diagram.name}</div>
            {diagram.description ? <p className="line-clamp-2 text-xs text-gray-500">{diagram.description}</p> : null}
            {tags.length > 0 ? (
                <div className="mt-auto flex flex-wrap gap-1">
                    {tags.map((tag) => {
                        const color = tagColorForDiagram(tag)
                        return (
                            <span key={tag} className="rounded px-1.5 py-0.5 text-[10px] font-medium" style={{ background: color.bg, color: color.fg }}>
                                {tag}
                            </span>
                        )
                    })}
                </div>
            ) : null}
        </div>
    )
}
