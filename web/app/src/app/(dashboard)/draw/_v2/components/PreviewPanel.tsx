'use client'

import { useEffect, useState } from 'react'
import type { EngineAdapter } from '../lib/engines/types'

/** 代码型引擎的 SVG 预览栏。300ms debounce 后调用 adapter.renderClient。*/
export function PreviewPanel({ adapter, source }: { adapter: EngineAdapter; source: string }) {
    const [svg, setSvg] = useState<string>('')
    const [error, setError] = useState<string | null>(null)
    const [rendering, setRendering] = useState(false)

    useEffect(() => {
        if (!adapter.renderClient) {
            setError(`${adapter.name} 不支持客户端渲染（Phase 1 暂不支持服务端 Kroki）`)
            return
        }
        let cancelled = false
        const handle = setTimeout(async () => {
            setRendering(true)
            try {
                const result = await adapter.renderClient!(source)
                if (cancelled) return
                setSvg(result)
                setError(null)
            } catch (err: unknown) {
                if (cancelled) return
                setSvg('')
                setError(err instanceof Error ? err.message : String(err))
            } finally {
                if (!cancelled) setRendering(false)
            }
        }, 300)
        return () => {
            cancelled = true
            clearTimeout(handle)
        }
    }, [adapter, source])

    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-border px-3 py-1.5 text-xs text-muted-foreground">
                <span>预览</span>
                {rendering && <span className="text-[10px]">渲染中…</span>}
            </div>
            <div className="flex-1 min-h-0 overflow-auto p-4">
                {error ? (
                    <pre className="whitespace-pre-wrap rounded border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
                        {error}
                    </pre>
                ) : (
                    <div
                        className="h-full w-full [&_svg]:max-w-full [&_svg]:h-auto"
                        // eslint-disable-next-line react/no-danger
                        dangerouslySetInnerHTML={{ __html: svg }}
                    />
                )}
            </div>
        </div>
    )
}
