'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { resolveApiBase } from '@/lib/api'

export type GraphEngine = 'mermaid' | 'graphviz' | 'd2' | 'plantuml'

interface GraphRendererProps {
    engine: GraphEngine
    source: string
    className?: string
    interactionMode?: 'interactive' | 'static'
    errorMode?: 'details' | 'summary'
}

/**
 * Unified graph renderer component.
 * - mermaid: client-side rendering via mermaid.js
 * - graphviz: client-side WASM rendering via @viz-js/viz
 * - d2: server-side rendering via d2-renderer container
 * - plantuml: server-side rendering via plantuml-server container
 */
export function GraphRenderer({
    engine,
    source,
    className = '',
    interactionMode = 'interactive',
    errorMode = 'details',
}: GraphRendererProps) {
    const [svg, setSvg] = useState<string>('')
    const [error, setError] = useState<string>('')
    const [loading, setLoading] = useState(false)
    const containerRef = useRef<HTMLDivElement>(null)
    const renderIdRef = useRef(0)
    const isStaticPreview = interactionMode === 'static'

    const render = useCallback(async (src: string, eng: GraphEngine) => {
        if (!src.trim()) {
            setSvg('')
            setError('')
            return
        }

        const renderId = ++renderIdRef.current
        setLoading(true)
        setError('')

        try {
            let result = ''
            switch (eng) {
                case 'mermaid':
                    result = await renderMermaid(src, renderId)
                    break
                case 'graphviz':
                    result = await renderGraphviz(src)
                    break
                case 'd2':
                    result = await renderD2(src)
                    break
                case 'plantuml':
                    result = await renderPlantUML(src)
                    break
            }
            if (renderId === renderIdRef.current) {
                setSvg(result)
                setError('')
            }
        } catch (err) {
            if (renderId === renderIdRef.current) {
                setError(err instanceof Error ? err.message : String(err))
                setSvg('')
            }
        } finally {
            if (renderId === renderIdRef.current) {
                setLoading(false)
            }
        }
    }, [])

    useEffect(() => {
        // 静态预览（卡片缩略图兜底路径）的 source 不会逐字变化，无需防抖——
        // 立即渲染，去掉每次必然产生的 300ms 空白。交互式编辑器仍保留 300ms
        // 防抖以合并打字过程中的高频重渲染。（task 202605210841）
        if (isStaticPreview) {
            render(source, engine)
            return
        }
        const timer = setTimeout(() => render(source, engine), 300)
        return () => clearTimeout(timer)
    }, [source, engine, render, isStaticPreview])

    return (
        <div
            ref={containerRef}
            className={`relative rounded-lg border border-border/50 bg-white ${
                // Static previews are used in template cards, where inner scroll/pointer
                // handling must not steal the dashboard page scroll.
                isStaticPreview
                    ? 'overflow-hidden pointer-events-none select-none [&_*]:pointer-events-none'
                    : 'overflow-auto'
            } ${className}`}
        >
            {loading && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/80">
                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted border-t-primary" />
                </div>
            )}
            {error && (
                errorMode === 'summary' ? (
                    <div className="p-4 text-xs text-muted-foreground">
                        Diagram preview unavailable.
                    </div>
                ) : (
                    <div className="p-4 text-xs text-destructive font-mono whitespace-pre-wrap">
                        {error}
                    </div>
                )
            )}
            {svg && !error && (
                <div
                    className="flex items-center justify-center p-4 [&>svg]:max-w-full [&>svg]:h-auto"
                    dangerouslySetInnerHTML={{ __html: svg }}
                />
            )}
            {!svg && !error && !loading && (
                <div className="flex items-center justify-center p-8 text-sm text-muted-foreground/40">
                    No preview
                </div>
            )}
        </div>
    )
}

// ─── Mermaid (client-side) ───

let mermaidReady: Promise<typeof import('mermaid')> | null = null

function getMermaid() {
    if (!mermaidReady) {
        mermaidReady = import('mermaid').then((mod) => {
            mod.default.initialize({
                startOnLoad: false,
                theme: 'neutral',
                securityLevel: 'loose',
                fontFamily: 'Inter, system-ui, sans-serif',
            })
            return mod
        })
    }
    return mermaidReady
}

async function renderMermaid(source: string, id: number): Promise<string> {
    const mermaid = await getMermaid()
    await mermaid.default.parse(source)
    const { svg } = await mermaid.default.render(`mermaid-${id}`, source)
    if (svg.includes('Syntax error in text') || svg.includes('mermaid version')) {
        throw new Error('Mermaid render failed')
    }
    return svg
}

// ─── Graphviz (client-side WASM) ───

let vizReady: Promise<import('@viz-js/viz').Viz> | null = null

function getViz() {
    if (!vizReady) {
        vizReady = import('@viz-js/viz').then((mod) => mod.instance())
    }
    return vizReady
}

async function renderGraphviz(source: string): Promise<string> {
    const viz = await getViz()
    return viz.renderString(source, { format: 'svg', engine: 'dot' })
}

// ─── D2 (server-side) ───

function getAuthHeaders(): Record<string, string> {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null
    const headers: Record<string, string> = { 'Content-Type': 'text/plain' }
    if (token) headers['Authorization'] = `Bearer ${token}`
    return headers
}

async function renderD2(source: string): Promise<string> {
    const res = await fetch(`${resolveApiBase()}/render/d2`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: source,
    })
    if (!res.ok) {
        const text = await res.text()
        throw new Error(`D2 render failed: ${text}`)
    }
    return res.text()
}

// ─── PlantUML (server-side) ───

async function renderPlantUML(source: string): Promise<string> {
    const res = await fetch(`${resolveApiBase()}/render/plantuml`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: source,
    })
    if (!res.ok) {
        const text = await res.text()
        throw new Error(`PlantUML render failed: ${text}`)
    }
    return res.text()
}

// ─── Engine metadata ───

export interface EngineMeta {
    label: string
    color: string
    gradient: string
    icon: string
    pillBg: string
    pillText: string
}

export const ENGINE_META: Record<GraphEngine, EngineMeta> = {
    mermaid:  { label: 'Mermaid',  color: 'bg-purple-500', gradient: 'from-purple-500 via-pink-500 to-red-400',     icon: '🧜', pillBg: 'bg-purple-50 border-purple-200', pillText: 'text-purple-700' },
    graphviz: { label: 'Graphviz', color: 'bg-emerald-500', gradient: 'from-emerald-400 via-teal-500 to-cyan-500', icon: '🔵', pillBg: 'bg-emerald-50 border-emerald-200', pillText: 'text-emerald-700' },
    d2:       { label: 'D2',       color: 'bg-sky-500',    gradient: 'from-sky-400 via-blue-500 to-indigo-500',    icon: '🔷', pillBg: 'bg-sky-50 border-sky-200', pillText: 'text-sky-700' },
    plantuml: { label: 'PlantUML', color: 'bg-amber-500',  gradient: 'from-amber-400 via-orange-500 to-red-500',   icon: '🌱', pillBg: 'bg-amber-50 border-amber-200', pillText: 'text-amber-700' },
}

export const ALL_ENGINES: GraphEngine[] = ['mermaid', 'graphviz', 'd2', 'plantuml']
