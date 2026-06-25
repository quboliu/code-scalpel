'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * MarkmapDiagram —— 把 ```markmap fenced block 的源码渲染成思维导图。
 *
 * 设计要点：
 *  - markmap-lib / markmap-view 依赖 d3 + 真实 DOM，只能在浏览器执行，
 *    因此用动态 import 放在 useEffect 里，保证 SSR 兼容（不会进首屏 bundle）。
 *  - 每次 source 变更销毁旧 Markmap 实例并清空 <svg>，避免 d3 监听器泄漏。
 *  - transform / create 任一步失败 → 降级为错误提示 + 原始源码，绝不抛到上层崩页。
 */
export function MarkmapDiagram({ source }: { source: string }) {
    const svgRef = useRef<SVGSVGElement>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        let cancelled = false
        // markmap 实例引用，cleanup 时销毁
        let instance: { destroy?: () => void } | null = null

        const svg = svgRef.current
        if (!svg || !source.trim()) return

        ;(async () => {
            try {
                const [{ Transformer }, { Markmap }] = await Promise.all([
                    import('markmap-lib'),
                    import('markmap-view'),
                ])
                if (cancelled) return

                const { root } = new Transformer().transform(source)
                // 清空可能残留的旧渲染
                svg.innerHTML = ''
                const mm = Markmap.create(svg, undefined, root)
                instance = mm as unknown as { destroy?: () => void }
                // 等一帧让布局尺寸稳定后再 fit，避免初次 fit 拿到 0 宽高
                requestAnimationFrame(() => {
                    if (!cancelled) mm.fit().catch(() => {})
                })
                setError(null)
            } catch (err: unknown) {
                if (cancelled) return
                setError(err instanceof Error ? err.message : String(err))
            }
        })()

        return () => {
            cancelled = true
            try {
                instance?.destroy?.()
            } catch {
                /* 忽略销毁异常 */
            }
        }
    }, [source])

    if (error) {
        return (
            <div className="my-4 overflow-hidden rounded-lg border border-destructive/30 bg-destructive/5">
                <div className="border-b border-destructive/20 px-3 py-1.5 text-xs font-medium text-destructive">
                    思维导图渲染失败：{error}
                </div>
                <pre className="overflow-auto p-3 text-xs text-muted-foreground">
                    <code>{source}</code>
                </pre>
            </div>
        )
    }

    return (
        <div className="my-4 overflow-hidden rounded-lg border border-border/50 bg-white">
            <svg ref={svgRef} className="h-80 w-full" />
        </div>
    )
}
