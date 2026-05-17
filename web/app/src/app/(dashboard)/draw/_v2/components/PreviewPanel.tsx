'use client'

import { useEffect, useState } from 'react'
import type { EngineAdapter } from '../lib/engines/types'

/** 代码型引擎的 SVG 预览栏。300ms debounce 后调用 adapter.renderClient。*/
export function PreviewPanel({ adapter, source }: { adapter: EngineAdapter; source: string }) {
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
                    // 服务端渲染走 /api/draw/render 代理
                    const res = await fetch('/api/draw/render', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ engine: adapter.id, source, format: 'svg' }),
                    })
                    if (!res.ok) {
                        const errBody = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
                        throw new Error((errBody as { error?: string; hint?: string }).error || `HTTP ${res.status}`)
                    }
                    result = await res.text()
                }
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
