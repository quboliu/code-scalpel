import { resolveApiBase } from '@/lib/api'
import type { DiagramSetRow } from '@/app/(dashboard)/workbench/draw/hooks/useDiagramSets'

export type DiagramSort = 'recent' | 'created' | 'name'

export const ENGINE_COLOR: Record<string, string> = {
    mermaid: '#ff3670',
    graphviz: '#2e7dd1',
    d2: '#6a5cff',
    plantuml: '#d6a32f',
    excalidraw: '#6965db',
    drawio: '#f0833a',
    markmap: '#3aab74',
}
export const ENGINE_LABEL: Record<string, string> = { plantuml: 'PlantUML', drawio: 'Draw.io', d2: 'D2' }
export const SOURCE_LABEL: Record<string, string> = { builtin: 'Built-in', user: 'User', ai_generated: 'AI-generated' }
export const VIS_LABEL: Record<string, string> = { public: 'Public', private: 'Private' }
export const TAG_NOISE = new Set(
    ['mermaid', 'graphviz', 'd2', 'plantuml', 'excalidraw', 'drawio', 'markmap', 'sample', 'basic'].map((tag) => tag.toLowerCase()),
)

export const RENDERABLE_ENGINES: ReadonlySet<string> = new Set(['mermaid', 'graphviz', 'd2', 'plantuml'])

export function colsFor(width: number) {
    return width < 520 ? 1 : width < 900 ? 2 : 3
}

export function engineDot(engine: string) {
    return ENGINE_COLOR[(engine || '').toLowerCase()] || '#9ca3af'
}

export function engineLabel(engine: string) {
    const normalized = (engine || '').toLowerCase()
    if (!normalized) return 'diagram'
    return ENGINE_LABEL[normalized] || normalized.charAt(0).toUpperCase() + normalized.slice(1)
}

export function sourceLabel(sourceKind: DiagramSetRow['source_kind']) {
    return SOURCE_LABEL[sourceKind] || 'User'
}

export function sourceKindLabel(value: string) {
    return SOURCE_LABEL[value] || value
}

export function tagColorForDiagram(tag: string) {
    let hash = 0
    for (let index = 0; index < tag.length; index += 1) hash = (hash * 31 + tag.charCodeAt(index)) % 360
    return { bg: `hsl(${hash} 85% 95%)`, fg: `hsl(${hash} 70% 28%)` }
}

export function diagramThumbUrl(diagram: DiagramSetRow): string | null {
    const thumbnailStatus = (diagram as DiagramSetRow & { thumbnail_status?: string }).thumbnail_status
    if (!diagram.thumbnail || thumbnailStatus === 'failed') return null
    if (/^https?:\/\//.test(diagram.thumbnail)) return diagram.thumbnail
    const normalizedPath = diagram.thumbnail.startsWith('/') ? diagram.thumbnail : `/${diagram.thumbnail}`
    return `${resolveApiBase()}${normalizedPath}`
}
