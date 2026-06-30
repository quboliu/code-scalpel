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
    /** Delay before rendering non-static diagrams. Use 0 for read-only markdown surfaces. */
    debounceMs?: number
    /**
     * Contain-fit mode: scale the whole diagram to fit the (definite-size) container
     * — like a cover image's object-contain — regardless of the source engine's SVG
     * sizing quirks (mermaid uses width="100%"+max-width; plantuml/d2 emit explicit
     * width/height). Forces the inline SVG to width:100%/height:100% so its viewBox
     * `preserveAspectRatio=xMidYMid meet` letterboxes it into the box. The caller must
     * give the renderer a definite size (e.g. an `aspect-video` wrapper + h-full w-full).
     * Default (false) keeps the legacy width-only fit (`max-w-full`, height auto).
     */
    fit?: boolean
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
    debounceMs = 300,
    fit = false,
}: GraphRendererProps) {
    const [svg, setSvg] = useState<string>('')
    const [error, setError] = useState<string>('')
    const [loading, setLoading] = useState(false)
    const containerRef = useRef<HTMLDivElement>(null)
    const renderIdRef = useRef(0)
    const isStaticPreview = interactionMode === 'static'
    const hasSource = source.trim().length > 0

    const render = useCallback(async (src: string, eng: GraphEngine, renderId: number) => {
        try {
            let result = ''
            switch (eng) {
                case 'mermaid':
                    result = await renderMermaid(src)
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
        const renderId = ++renderIdRef.current
        const trimmedSource = source.trim()

        if (!trimmedSource) {
            setSvg('')
            setError('')
            setLoading(false)
            return
        }

        setError('')
        setLoading(true)

        // Static card previews render immediately; editable/interactive surfaces may
        // debounce high-frequency source changes. Read-only markdown passes 0.
        const delay = isStaticPreview ? 0 : Math.max(0, debounceMs)
        if (delay === 0) {
            void render(source, engine, renderId)
            return
        }

        const timer = setTimeout(() => render(source, engine, renderId), delay)
        return () => clearTimeout(timer)
    }, [source, engine, render, isStaticPreview, debounceMs])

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
            {loading && svg && !error && (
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
                    className={
                        fit
                            ? // Contain-fit: fill the definite-size container and force the SVG
                              // to 100%×100% so its viewBox meet-scaling letterboxes it. `!`
                              // overrides engine-specific inline width/max-width (mermaid).
                              'flex h-full w-full items-center justify-center p-2 [&>svg]:!h-full [&>svg]:!w-full [&>svg]:!max-h-full [&>svg]:!max-w-full'
                            : 'flex items-center justify-center p-4 [&>svg]:max-w-full [&>svg]:h-auto'
                    }
                    dangerouslySetInnerHTML={{ __html: svg }}
                />
            )}
            {loading && !svg && !error && (
                <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">
                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted border-t-primary" />
                </div>
            )}
            {!hasSource && !svg && !error && !loading && (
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

// Module-global monotonic id: the mermaid DOM id MUST be unique across the whole
// document. Two GraphRenderer instances rendering the same source (e.g. a card cover
// + its detail-drawer preview) each used a per-instance renderId starting at 1 →
// both got `mermaid-1` → duplicate svg id → mermaid's embedded `<style>#mermaid-1`
// and `url(#mermaid-1-…)` marker refs collided → one svg rendered blank. A global
// sequence guarantees每次渲染唯一 id，跨实例不碰撞。
let mermaidIdSeq = 0

async function renderMermaid(source: string): Promise<string> {
    const mermaid = await getMermaid()
    await mermaid.default.parse(source)
    const { svg } = await mermaid.default.render(`mermaid-${++mermaidIdSeq}`, source)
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
