'use client'

import { Zap } from 'lucide-react'

/** 支持的图引擎（ADR 0014 §一：engine-bound） */
export const ENGINES = ['mermaid', 'plantuml', 'graphviz', 'd2', 'excalidraw', 'drawio'] as const

const ENGINE_COLORS: Record<string, { bg: string; text: string }> = {
    mermaid: { bg: '#e8f5e9', text: '#2e7d32' },
    plantuml: { bg: '#e3f2fd', text: '#1565c0' },
    graphviz: { bg: '#fce4ec', text: '#b71c1c' },
    d2: { bg: '#ede7f6', text: '#4527a0' },
    excalidraw: { bg: '#fff8e1', text: '#f57f17' },
    drawio: { bg: '#e0f7fa', text: '#006064' },
}

export function EngineBadge({ engine }: { engine: string }) {
    const c = ENGINE_COLORS[engine] ?? { bg: '#f3f4f6', text: '#374151' }
    return (
        <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
            style={{ backgroundColor: c.bg, color: c.text }}
        >
            <Zap className="h-3 w-3" />
            {engine}
        </span>
    )
}
