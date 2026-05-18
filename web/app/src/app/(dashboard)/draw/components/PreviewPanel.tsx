'use client'

import { useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import type { EngineAdapter } from '../lib/engines/types'

type Props = {
    adapter: EngineAdapter
    source: string
    /** 0-400 整数百分比；默认 100。仅对 SVG 类引擎（mermaid/plantuml/graphviz/d2）生效；
     *  Canvas 类（excalidraw/drawio）有自带的画布内缩放，本 prop 不影响它们。 */
    zoom?: number
}

/** 代码型引擎的 SVG 预览栏。300ms debounce 后调用 adapter.renderClient / renderServer。
 *
 *  失败模式：
 *    - 服务端渲染依赖 (PlantUML) 不可达 → 显示「服务未配置」友好提示，非 destructive 错误框
 *    - 渲染中：底部细 spinner
 *    - 空源：什么都不渲染 */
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
                setSvg(result)
                setError(null)
            } catch (err: unknown) {
                if (cancelled) return
                setSvg('')
                const raw = err instanceof Error ? err.message : String(err)
                // PlantUML 服务不可达 / Fetch failed 一律归类为「未配置」，避免吓人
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
        <div className="relative flex h-full flex-col bg-background">
            <div className="min-h-0 flex-1 overflow-auto">
                {error ? (
                    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                        <AlertCircle className="h-8 w-8 text-muted-foreground/60" />
                        <p className="max-w-md text-sm text-muted-foreground">{error}</p>
                    </div>
                ) : !source.trim() ? (
                    <div className="flex h-full items-center justify-center">
                        <div className="text-center">
                            <p className="text-sm font-medium text-muted-foreground">No diagram yet</p>
                            <p className="mt-1 text-xs text-muted-foreground/70">Use AI to generate one</p>
                        </div>
                    </div>
                ) : (
                    <div className="flex h-full w-full items-center justify-center p-4">
                        <div
                            className="origin-center [&_svg]:block [&_svg]:max-h-full [&_svg]:max-w-full [&_svg]:object-contain"
                            style={{ transform: `scale(${z})` }}
                            // eslint-disable-next-line react/no-danger
                            dangerouslySetInnerHTML={{ __html: svg }}
                        />
                    </div>
                )}
            </div>
            {rendering ? (
                <div className="pointer-events-none absolute right-3 top-3 rounded-full bg-background/80 px-2 py-0.5 text-[10px] text-muted-foreground shadow-soft backdrop-blur">
                    渲染中…
                </div>
            ) : null}
        </div>
    )
}
