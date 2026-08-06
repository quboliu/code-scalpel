'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import type { EngineAdapter } from '@/components/draw/engines/types'
import { attachCsrfHeader } from '@/lib/api'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import { sanitizeSvg } from '@/lib/studio/sanitizeSvg'

export type PreviewViewport = {
    scale: number
    x: number
    y: number
}

type Props = {
    adapter: EngineAdapter
    source: string
    viewport: PreviewViewport
    onViewportChange: (next: PreviewViewport | ((prev: PreviewViewport) => PreviewViewport)) => void
    fitRequest: number
    resetRequest: number
}

/** Normalize 渲染出来的 SVG，让外层 CSS 100%×100% fit 不会被某些引擎的属性破坏比例：
 *
 *  - PlantUML 默认输出 `preserveAspectRatio="none"`，叠加 CSS `!w-full !h-full`
 *    会把图按容器尺寸非等比拉伸（横向把文字撑宽）。
 *  - D2 / mermaid 自带 `width="800"` / `height="600"` 这种像素属性，
 *    会和 CSS `!w-full` 打架（CSS 已经用 `!important` 赢了，但删干净更稳）。
 *
 *  策略：拿到 viewBox 后，删 width/height/preserveAspectRatio，再补一份
 *  `preserveAspectRatio="xMidYMid meet"`。此时 viewBox 决定原始比例，CSS 决定容器
 *  覆盖，meet 做等比 letterbox。对已经合规的 SVG 是幂等的。 */
function normalizeSvg(raw: string): string {
    return raw.replace(/<svg\b([^>]*)>/i, (_match, attrs: string) => {
        let next = attrs
            .replace(/\s+width="[^"]*"/i, '')
            .replace(/\s+height="[^"]*"/i, '')
            .replace(/\s+preserveAspectRatio="[^"]*"/i, '')
        next += ' preserveAspectRatio="xMidYMid meet"'
        return `<svg${next}>`
    })
}

function svgViewport(raw: string): { width: number; height: number } {
    const vbMatch = raw.match(/viewBox="([^"]+)"/i)
    if (vbMatch) {
        const parts = vbMatch[1].trim().split(/[\s,]+/).map(Number)
        if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
            return { width: parts[2], height: parts[3] }
        }
    }
    const wMatch = raw.match(/<svg[^>]*\swidth="(\d+(?:\.\d+)?)(?:px)?"/i)
    const hMatch = raw.match(/<svg[^>]*\sheight="(\d+(?:\.\d+)?)(?:px)?"/i)
    if (wMatch && hMatch) {
        const width = Number(wMatch[1])
        const height = Number(hMatch[1])
        if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
            return { width, height }
        }
    }
    return { width: 1200, height: 800 }
}

function clampScale(scale: number): number {
    return Math.max(0.1, Math.min(6, scale))
}

/** 代码型引擎的 SVG 预览栏。
 *
 *  布局策略：
 *  - 外层 overflow-hidden，承载一个轻量无限画布式 viewport
 *  - SVG 按 viewBox/width/height 推断 intrinsic size
 *  - transform: translate(x,y) scale(s) 实现缩放和平移
 *  - Ctrl/Meta + Wheel 围绕鼠标缩放；普通 Wheel 与拖拽都平移画布
 */
export function PreviewPanel(props: Props) {
    return (
        <ErrorBoundary testId="draw-preview-error-boundary" resetKeys={[props.adapter.id, props.source]}>
            <PreviewPanelInner {...props} />
        </ErrorBoundary>
    )
}

function PreviewPanelInner({
    adapter,
    source,
    viewport,
    onViewportChange,
    fitRequest,
    resetRequest,
}: Props) {
    const [svg, setSvg] = useState<string>('')
    const [error, setError] = useState<string | null>(null)
    const [rendering, setRendering] = useState(false)
    const containerRef = useRef<HTMLDivElement | null>(null)
    const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null)
    const [dragging, setDragging] = useState(false)

    useEffect(() => {
        const hasClient = !!adapter.renderClient
        const hasServer = !!adapter.renderServer
        if (!hasClient && !hasServer) {
            setError(`${adapter.name} 没声明 renderClient 也没声明 renderServer`)
            return
        }
        let cancelled = false
        const handle = setTimeout(async () => {
            setRendering(true)
            try {
                let result: string
                if (hasClient) {
                    result = await adapter.renderClient!(source)
                } else {
                    const headers = new Headers({ 'Content-Type': 'application/json' })
                    attachCsrfHeader(headers, 'POST')
                    const res = await fetch('/api/draw/render', {
                        method: 'POST',
                        headers,
                        body: JSON.stringify({ engine: adapter.id, source, format: 'svg' }),
                        credentials: 'same-origin',
                    })
                    if (!res.ok) {
                        const errBody = await res
                            .json()
                            .catch(() => ({ error: `HTTP ${res.status}` }))
                        throw new Error(
                            (errBody as { error?: string; message?: string }).error ||
                                (errBody as { message?: string }).message ||
                                `HTTP ${res.status}`,
                        )
                    }
                    result = await res.text()
                }
                if (cancelled) return
                const normalized = normalizeSvg(result)
                setSvg(adapter.id === 'mermaid' ? normalized : sanitizeSvg(normalized))
                setError(null)
            } catch (err: unknown) {
                if (cancelled) return
                setSvg('')
                const raw = err instanceof Error ? err.message : String(err)
                if (/fetch failed|TypeError|ECONNREFUSED|EAI_AGAIN|503|502|504/i.test(raw)) {
                    setError(
                        `${adapter.name} 需要服务端渲染依赖。当前部署未配置该服务，预览暂不可用——切到 mermaid / graphviz / d2 / excalidraw / drawio 等可在客户端渲染的引擎。`,
                    )
                } else {
                    setError(raw)
                }
            } finally {
                if (!cancelled) setRendering(false)
            }
        }, 300)
        return () => {
            cancelled = true
            clearTimeout(handle)
        }
    }, [adapter, source])

    const size = useMemo(() => (svg ? svgViewport(svg) : { width: 1200, height: 800 }), [svg])

    const fitView = useCallback(() => {
        const el = containerRef.current
        if (!el || !svg) return
        const rect = el.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return
        const pad = 64
        const scale = clampScale(
            Math.min(
                (rect.width - pad) / Math.max(size.width, 1),
                (rect.height - pad) / Math.max(size.height, 1),
            ),
        )
        onViewportChange({
            scale,
            x: (rect.width - size.width * scale) / 2,
            y: (rect.height - size.height * scale) / 2,
        })
    }, [onViewportChange, size.height, size.width, svg])

    useEffect(() => {
        fitView()
    }, [fitView, fitRequest, svg])

    useEffect(() => {
        onViewportChange({ scale: 1, x: 0, y: 0 })
    }, [onViewportChange, resetRequest])

    const zoomAt = useCallback(
        (clientX: number, clientY: number, nextScale: number) => {
            const el = containerRef.current
            if (!el) return
            const rect = el.getBoundingClientRect()
            const px = clientX - rect.left
            const py = clientY - rect.top
            onViewportChange((prev) => {
                const scale = clampScale(nextScale)
                const worldX = (px - prev.x) / prev.scale
                const worldY = (py - prev.y) / prev.scale
                return {
                    scale,
                    x: px - worldX * scale,
                    y: py - worldY * scale,
                }
            })
        },
        [onViewportChange],
    )

    return (
        <div
            ref={containerRef}
            className={`relative h-full w-full touch-none overflow-hidden bg-background ${
                dragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{
                backgroundImage:
                    'linear-gradient(to right, hsl(var(--border) / 0.28) 1px, transparent 1px), linear-gradient(to bottom, hsl(var(--border) / 0.28) 1px, transparent 1px)',
                backgroundSize: '32px 32px',
            }}
            onWheel={(e) => {
                if (!svg || error) return
                e.preventDefault()
                if (e.ctrlKey || e.metaKey) {
                    const factor = Math.exp(-e.deltaY * 0.001)
                    zoomAt(e.clientX, e.clientY, viewport.scale * factor)
                    return
                }
                onViewportChange((prev) => ({
                    ...prev,
                    x: prev.x - e.deltaX,
                    y: prev.y - e.deltaY,
                }))
            }}
            onPointerDown={(e) => {
                if (!svg || error || e.button !== 0) return
                dragRef.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY }
                e.currentTarget.setPointerCapture(e.pointerId)
                setDragging(true)
            }}
            onPointerMove={(e) => {
                const drag = dragRef.current
                if (!drag || drag.pointerId !== e.pointerId) return
                const dx = e.clientX - drag.x
                const dy = e.clientY - drag.y
                dragRef.current = { ...drag, x: e.clientX, y: e.clientY }
                onViewportChange((prev) => ({ ...prev, x: prev.x + dx, y: prev.y + dy }))
            }}
            onPointerUp={(e) => {
                if (dragRef.current?.pointerId === e.pointerId) {
                    dragRef.current = null
                    setDragging(false)
                    e.currentTarget.releasePointerCapture(e.pointerId)
                }
            }}
            onPointerCancel={(e) => {
                if (dragRef.current?.pointerId === e.pointerId) {
                    dragRef.current = null
                    setDragging(false)
                }
            }}
            onDoubleClick={fitView}
        >
            {error ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                    <AlertCircle className="h-8 w-8 text-muted-foreground/60" />
                    <p className="max-w-md text-sm text-muted-foreground">{error}</p>
                </div>
            ) : !source.trim() || !svg ? (
                <div className="flex h-full items-center justify-center">
                    <div className="text-center">
                        <p className="text-sm font-medium text-muted-foreground">
                            {rendering ? '渲染中…' : 'No diagram yet'}
                        </p>
                        {!rendering ? (
                            <p className="mt-1 text-xs text-muted-foreground/70">
                                Use AI to generate one
                            </p>
                        ) : null}
                    </div>
                </div>
            ) : (
                <div
                    style={{
                        width: size.width,
                        height: size.height,
                        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})`,
                        transformOrigin: '0 0',
                    }}
                    className="absolute left-0 top-0 rounded-sm bg-background shadow-soft [&>svg]:!h-full [&>svg]:!max-h-none [&>svg]:!max-w-none [&>svg]:!w-full"
                    // eslint-disable-next-line react/no-danger
                    dangerouslySetInnerHTML={{ __html: svg }}
                />
            )}
            {rendering && svg ? (
                <div className="pointer-events-none absolute right-3 top-3 rounded-full bg-background/80 px-2 py-0.5 text-[10px] text-muted-foreground shadow-soft backdrop-blur">
                    刷新中…
                </div>
            ) : null}
        </div>
    )
}
