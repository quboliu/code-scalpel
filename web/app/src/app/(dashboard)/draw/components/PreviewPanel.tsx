'use client'

import { useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import type { EngineAdapter } from '../lib/engines/types'

type Props = {
    adapter: EngineAdapter
    source: string
    /** 0-400 整数百分比；默认 100。仅对 SVG 类引擎生效；Canvas 类用画布内自带缩放。 */
    zoom?: number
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

/** 代码型引擎的 SVG 预览栏。
 *
 *  布局策略（避免之前 D2 不渲染 / 撑爆容器两种错误）：
 *  - 外层 overflow-auto，让大图可滚
 *  - 内层 inline-block 跟着 SVG intrinsic size；transform: scale 在它上面做缩放
 *  - 用 inline style 给 SVG 写死 max-width/height: 100%（zoom=100 时 fit 容器），
 *    避免 D2 类引擎默认输出 width=800 这种属性把容器撑出 viewport
 */
export function PreviewPanel({ adapter, source, zoom = 100 }: Props) {
    const [svg, setSvg] = useState<string>('')
    const [error, setError] = useState<string | null>(null)
    const [rendering, setRendering] = useState(false)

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
                    const res = await fetch('/api/draw/render', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ engine: adapter.id, source, format: 'svg' }),
                    })
                    if (!res.ok) {
                        const errBody = await res
                            .json()
                            .catch(() => ({ error: `HTTP ${res.status}` }))
                        throw new Error(
                            (errBody as { error?: string }).error || `HTTP ${res.status}`,
                        )
                    }
                    result = await res.text()
                }
                if (cancelled) return
                setSvg(normalizeSvg(result))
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

    const z = Math.max(10, Math.min(400, zoom)) / 100

    return (
        <div className="relative h-full w-full overflow-auto bg-background">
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
                // SVG 强制 100% × 100% fit-to-container；带 preserveAspectRatio=xMidYMid meet
                // 默认行为做等比 letterbox 不会拉伸。zoom 通过把这层容器的 width/height
                // 放大 N 倍，再让 SVG 100% 撑满它，最后外层 overflow-auto 允许滚动大图。
                // ! 前缀强制 !important 覆盖 mermaid/d2 自带的 width="800" 等 HTML 属性。
                <div
                    style={{
                        width: `${z * 100}%`,
                        height: `${z * 100}%`,
                        minHeight: '100%',
                        minWidth: '100%',
                    }}
                    className="p-4 [&>svg]:!h-full [&>svg]:!max-h-full [&>svg]:!max-w-full [&>svg]:!w-full"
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
